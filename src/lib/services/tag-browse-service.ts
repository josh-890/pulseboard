import { prisma } from "@/lib/db";
import type { GalleryItem } from "@/lib/types";
import { resolveTerm, type ResolvedTagQuery, type TagSourceFilter } from "@/lib/tag-query";
import type { TaggableEntity } from "@/lib/tag-domains";
import { getCoverPhotosForSets, getMediaGalleryItemsByIds } from "./media-service";
import { findTagMatchIds, loadTagCatalog } from "./tag-filter-service";
import { getTagUsageBreakdown, type TagDefinitionWithGroup } from "./tag-service";
import { Prisma } from "@/generated/prisma/client";
import { photoSql } from "@/lib/media-role";
import { buildPhotoUrls } from "@/lib/media-url";
import { parsePhotoVariants } from "@/lib/types";
import type { Crop } from "@/lib/tag-example";
import { getTitleExamples } from "./tag-example-service";

// The tag browser (ADR-0033, S7): /tags (catalogue tree + workflow To-do) and
// /tags/[id] (what carries a tag — own and inherited, sub-tags included).

// ─── Catalogue tree ──────────────────────────────────────────────────────────

export type TagCounts = { person: number; session: number; set: number; media: number; project: number; archive: number };

export type TagTreeTag = Omit<TagDefinitionWithGroup, "aliases"> & {
  counts: TagCounts;
  aliases?: { id: string; name: string }[];
  /** further parents beside `parentId` (a combination implies its parts, 2026-12-31 shown on /tags) */
  extraParentIds: string[];
};

export type TagTreeGroup = {
  id: string;
  name: string;
  slug: string;
  color: string;
  isExclusive: boolean;
  domain: TagDefinitionWithGroup["group"]["domain"];
  typicalLevel: TagDefinitionWithGroup["group"]["typicalLevel"];
  kind: TagDefinitionWithGroup["group"]["kind"];
  tags: TagTreeTag[];
};

const ZERO: TagCounts = { person: 0, session: 0, set: 0, media: 0, project: 0, archive: 0 };

export async function getTagTree(): Promise<TagTreeGroup[]> {
  const [groups, usage] = await Promise.all([
    prisma.tagGroup.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        tags: {
          orderBy: { sortOrder: "asc" },
          include: {
            aliases: { select: { id: true, name: true } },
            extraParents: { orderBy: { sortOrder: "asc" }, select: { parentId: true } },
          },
        },
      },
    }),
    getTagUsageBreakdown(),
  ]);
  const counts = new Map(usage.map((u) => [u.id, { person: u.person, session: u.session, set: u.set, media: u.media, project: u.project, archive: u.archive }]));
  return groups.map((g) => {
    const group = {
      id: g.id,
      name: g.name,
      slug: g.slug,
      color: g.color,
      isExclusive: g.isExclusive,
      domain: g.domain,
      typicalLevel: g.typicalLevel,
      kind: g.kind,
    };
    return {
      ...group,
      tags: g.tags.map((t) => ({
        id: t.id,
        name: t.name,
        slug: t.slug,
        description: t.description,
        parentId: t.parentId,
        typicalLevel: t.typicalLevel,
        detailsSize: t.detailsSize,
        sortOrder: t.sortOrder,
        group,
        aliases: t.aliases,
        extraParentIds: t.extraParents.map((e) => e.parentId),
        counts: counts.get(t.id) ?? ZERO,
      })),
    };
  });
}

// ─── Tag covers (2026-12-31) ─────────────────────────────────────────────────

/** A tag's picture on the Tags page: a crop of its title example, else a photo (focal point) */
export type TagCover = { url: string; crop?: Crop; focalX?: number | null; focalY?: number | null };

/**
 * tag id → its cover for the Tags page tiles: the Composer's title example, else the newest photo carrying the tag
 * (own tag), else the cover of the newest set carrying it. Tags on nothing get none.
 */
export async function getTagCovers(tagIds: string[]): Promise<Record<string, TagCover>> {
  if (tagIds.length === 0) return {};
  const out: Record<string, TagCover> = {};
  for (const [id, ex] of Object.entries(await getTitleExamples(tagIds))) out[id] = { url: ex.url, crop: ex.crop };
  let open = tagIds.filter((id) => !out[id]);
  if (open.length) {
    const rows = await prisma.$queryRaw<{ id: string; variants: unknown; fileRef: string | null; focalX: number | null; focalY: number | null }[]>(Prisma.sql`
      SELECT DISTINCT ON (mt."tagDefinitionId") mt."tagDefinitionId" AS id, mi.variants, mi."fileRef", mi."focalX", mi."focalY"
      FROM media_item_tag mt JOIN "MediaItem" mi ON mi.id = mt."mediaItemId"
      WHERE mt."tagDefinitionId" IN (${Prisma.join(open)}) AND ${photoSql("mi")}
      ORDER BY mt."tagDefinitionId", mt."createdAt" DESC`);
    for (const r of rows) {
      const u = buildPhotoUrls(parsePhotoVariants(r.variants) ?? {}, r.fileRef);
      const url = u.gallery_512 ?? u.view_1200 ?? (u.original || null);
      if (url) out[r.id] = { url, focalX: r.focalX, focalY: r.focalY };
    }
    open = open.filter((id) => !out[id]);
  }
  if (open.length) {
    const sets = await prisma.$queryRaw<{ id: string; setId: string }[]>(Prisma.sql`
      SELECT DISTINCT ON (st."tagDefinitionId") st."tagDefinitionId" AS id, st."setId"
      FROM set_tag st WHERE st."tagDefinitionId" IN (${Prisma.join(open)})
      ORDER BY st."tagDefinitionId", st."createdAt" DESC`);
    const covers = await getCoverPhotosForSets([...new Set(sets.map((s) => s.setId))]);
    for (const s of sets) {
      const c = covers.get(s.setId);
      if (c) out[s.id] = { url: c.url, focalX: c.focalX, focalY: c.focalY };
    }
  }
  return out;
}

// ─── Tag detail ──────────────────────────────────────────────────────────────

export async function getTagDetail(id: string) {
  return prisma.tagDefinition.findUnique({
    where: { id },
    include: {
      group: true,
      parent: { select: { id: true, name: true } },
      children: { select: { id: true, name: true }, orderBy: { sortOrder: "asc" } },
      aliases: { select: { id: true, name: true } },
    },
  });
}

/** "This tag and its sub-tags" as a filter query, at one level */
async function carriersQuery(tagId: string, source: TagSourceFilter): Promise<ResolvedTagQuery | null> {
  const catalog = await loadTagCatalog();
  const tag = catalog.find((t) => t.id === tagId);
  if (!tag) return null;
  const term = resolveTerm({ group: tag.groupSlug, tag: tag.slug, exact: false, source }, catalog);
  return { all: [{ any: [term] }], none: [], unknown: [] };
}

/** Ids of the entities carrying the tag or a sub-tag — at `source` ("all" = own + inherited; "any" = the same, but own on images) */
export async function getTagMatchIdsFor(tagId: string, entity: TaggableEntity, source: TagSourceFilter): Promise<string[]> {
  const q = await carriersQuery(tagId, source);
  return q ? findTagMatchIds(entity, q) : [];
}

const LIST_CAP = 200;
const IMAGE_CAP = 500;

export type CarrierRow = { id: string; label: string; sublabel: string | null; href: string; own: boolean };


/** People carrying the tag (or a sub-tag), plus how many people / sessions / sets carry it (own + inherited) */
export async function getTagCarriers(tagId: string): Promise<{
  people: CarrierRow[];
  totals: { people: number; sessions: number; sets: number };
}> {
  const any = await carriersQuery(tagId, "any");
  if (!any) return { people: [], totals: { people: 0, sessions: 0, sets: 0 } };
  const [personIds, sessionIds, setIds] = await Promise.all([
    findTagMatchIds("PERSON", any),
    findTagMatchIds("SESSION", any),
    findTagMatchIds("SET", any),
  ]);
  const persons = await prisma.person.findMany({
    where: { id: { in: personIds.slice(0, LIST_CAP) } },
    select: { id: true, icgId: true, aliases: { where: { isCommon: true }, take: 1, select: { name: true } } },
  });
  return {
    people: persons
      .map((p) => ({
        id: p.id,
        // Always name a person with their ICG-ID
        label: `${p.aliases[0]?.name ?? p.icgId} (${p.icgId})`,
        sublabel: null,
        href: `/people/${p.id}`,
        own: true,
      }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    totals: { people: personIds.length, sessions: sessionIds.length, sets: setIds.length },
  };
}

/** Images carrying the tag — effective (own + inherited) or own only — newest first, capped */
export async function getTagImages(tagId: string, ownOnly: boolean): Promise<{ items: GalleryItem[]; total: number }> {
  const q = await carriersQuery(tagId, ownOnly ? "image" : "all");
  if (!q) return { items: [], total: 0 };
  const ids = await findTagMatchIds("MEDIA_ITEM", q);
  if (ids.length === 0) return { items: [], total: 0 };
  const newest = await prisma.mediaItem.findMany({
    where: { id: { in: ids } },
    select: { id: true },
    orderBy: { createdAt: "desc" },
    take: IMAGE_CAP,
  });
  return { items: await getMediaGalleryItemsByIds(newest.map((m) => m.id)), total: ids.length };
}

// ─── Workflow To-do ──────────────────────────────────────────────────────────

export type TodoEntry = {
  entityType: TaggableEntity;
  entityId: string;
  label: string;
  href: string;
  thumbnail: string | null;
};

export type TodoTag = { id: string; name: string; groupName: string; color: string; entries: TodoEntry[]; total: number };

const TODO_CAP = 60;

/** Open to-dos: every own assignment of a workflow tag (they never inherit) */
export async function getWorkflowTodo(): Promise<TodoTag[]> {
  const tags = await prisma.tagDefinition.findMany({
    where: { group: { kind: "WORKFLOW" } },
    orderBy: [{ group: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    select: { id: true, name: true, group: { select: { name: true, color: true } } },
  });

  return Promise.all(
    tags.map(async (t) => {
      const where = { tagDefinitionId: t.id };
      const [persons, sessions, sets, media, projects, folders, channels, labels, artists] = await Promise.all([
        prisma.personTag.findMany({
          where,
          take: TODO_CAP,
          orderBy: { createdAt: "asc" },
          select: { person: { select: { id: true, icgId: true, aliases: { where: { isCommon: true }, take: 1, select: { name: true } } } } },
        }),
        prisma.sessionTag.findMany({ where, take: TODO_CAP, orderBy: { createdAt: "asc" }, select: { session: { select: { id: true, name: true } } } }),
        prisma.setTag.findMany({ where, take: TODO_CAP, orderBy: { createdAt: "asc" }, select: { set: { select: { id: true, title: true } } } }),
        prisma.mediaItemTag.findMany({ where, take: TODO_CAP, orderBy: { createdAt: "asc" }, select: { mediaItemId: true } }),
        prisma.projectTag.findMany({ where, take: TODO_CAP, orderBy: { createdAt: "asc" }, select: { project: { select: { id: true, name: true } } } }),
        // Archive folders not yet promoted (ADR-0034); a promoted folder's to-do is on its Set
        prisma.archiveFolderTag.findMany({
          where,
          take: TODO_CAP,
          orderBy: { createdAt: "asc" },
          select: { archiveFolder: { select: { id: true, folderName: true } } },
        }),
        prisma.channelTag.findMany({ where, take: TODO_CAP, orderBy: { createdAt: "asc" }, select: { channel: { select: { id: true, name: true } } } }),
        prisma.labelTag.findMany({ where, take: TODO_CAP, orderBy: { createdAt: "asc" }, select: { label: { select: { id: true, name: true } } } }),
        prisma.artistTag.findMany({ where, take: TODO_CAP, orderBy: { createdAt: "asc" }, select: { artist: { select: { id: true, name: true } } } }),
      ]);
      const gallery = await getMediaGalleryItemsByIds(media.map((m) => m.mediaItemId));
      const counts = await Promise.all([
        prisma.personTag.count({ where }),
        prisma.sessionTag.count({ where }),
        prisma.setTag.count({ where }),
        prisma.mediaItemTag.count({ where }),
        prisma.projectTag.count({ where }),
        prisma.archiveFolderTag.count({ where }),
        prisma.channelTag.count({ where }),
        prisma.labelTag.count({ where }),
        prisma.artistTag.count({ where }),
      ]);
      const entries: TodoEntry[] = [
        ...persons.map(({ person: p }) => ({
          entityType: "PERSON" as const,
          entityId: p.id,
          label: `${p.aliases[0]?.name ?? p.icgId} (${p.icgId})`,
          href: `/people/${p.id}`,
          thumbnail: null,
        })),
        ...sessions.map(({ session: s }) => ({ entityType: "SESSION" as const, entityId: s.id, label: s.name, href: `/sessions/${s.id}`, thumbnail: null })),
        ...sets.map(({ set: s }) => ({ entityType: "SET" as const, entityId: s.id, label: s.title, href: `/sets/${s.id}`, thumbnail: null })),
        ...gallery.map((g) => ({
          entityType: "MEDIA_ITEM" as const,
          entityId: g.id,
          label: g.filename,
          href: g.sessionId ? `/sessions/${g.sessionId}` : "#",
          thumbnail: g.urls.gallery_512 ?? g.urls.original ?? null,
        })),
        ...projects.map(({ project: p }) => ({ entityType: "PROJECT" as const, entityId: p.id, label: p.name, href: `/projects/${p.id}`, thumbnail: null })),
        ...folders.map(({ archiveFolder: f }) => ({
          entityType: "ARCHIVE_FOLDER" as const,
          entityId: f.id,
          label: f.folderName,
          href: `/archive/workbench?folder=${f.id}&back=${encodeURIComponent("/tags?view=todo")}`,
          thumbnail: null,
        })),
        ...channels.map(({ channel: c }) => ({ entityType: "CHANNEL" as const, entityId: c.id, label: c.name, href: `/channels/${c.id}`, thumbnail: null })),
        ...labels.map(({ label: l }) => ({ entityType: "LABEL" as const, entityId: l.id, label: l.name, href: `/labels/${l.id}`, thumbnail: null })),
        ...artists.map(({ artist: a }) => ({ entityType: "ARTIST" as const, entityId: a.id, label: a.name, href: `/artists/${a.id}`, thumbnail: null })),
      ];
      return {
        id: t.id,
        name: t.name,
        groupName: t.group.name,
        color: t.group.color,
        entries,
        total: counts.reduce((a, b) => a + b, 0),
      };
    }),
  );
}

export async function countOpenTodos(): Promise<number> {
  const rows = await prisma.$queryRaw<Array<{ n: bigint }>>`
    SELECT (
      (SELECT count(*) FROM person_tag x JOIN tag_definition d ON d.id = x."tagDefinitionId" JOIN tag_group g ON g.id = d."groupId" WHERE g.kind = 'WORKFLOW') +
      (SELECT count(*) FROM session_tag x JOIN tag_definition d ON d.id = x."tagDefinitionId" JOIN tag_group g ON g.id = d."groupId" WHERE g.kind = 'WORKFLOW') +
      (SELECT count(*) FROM set_tag x JOIN tag_definition d ON d.id = x."tagDefinitionId" JOIN tag_group g ON g.id = d."groupId" WHERE g.kind = 'WORKFLOW') +
      (SELECT count(*) FROM media_item_tag x JOIN tag_definition d ON d.id = x."tagDefinitionId" JOIN tag_group g ON g.id = d."groupId" WHERE g.kind = 'WORKFLOW') +
      (SELECT count(*) FROM project_tag x JOIN tag_definition d ON d.id = x."tagDefinitionId" JOIN tag_group g ON g.id = d."groupId" WHERE g.kind = 'WORKFLOW') +
      (SELECT count(*) FROM archive_folder_tag x JOIN tag_definition d ON d.id = x."tagDefinitionId" JOIN tag_group g ON g.id = d."groupId" WHERE g.kind = 'WORKFLOW') +
      (SELECT count(*) FROM channel_tag x JOIN tag_definition d ON d.id = x."tagDefinitionId" JOIN tag_group g ON g.id = d."groupId" WHERE g.kind = 'WORKFLOW') +
      (SELECT count(*) FROM label_tag x JOIN tag_definition d ON d.id = x."tagDefinitionId" JOIN tag_group g ON g.id = d."groupId" WHERE g.kind = 'WORKFLOW') +
      (SELECT count(*) FROM artist_tag x JOIN tag_definition d ON d.id = x."tagDefinitionId" JOIN tag_group g ON g.id = d."groupId" WHERE g.kind = 'WORKFLOW')
    )::bigint AS n
  `;
  return Number(rows[0]?.n ?? 0);
}
