import { prisma } from "@/lib/db";
import { movePoseSketchLinks } from "@/lib/services/pose-sketch-service";
import { PROTECTED_TAG_SLUGS } from "@/lib/protected-tags";
import { Prisma } from "@/generated/prisma/client";
import type { TagDomain, TagGroupKind, TagLevel } from "@/generated/prisma/client";
import { domainsForEntity, getRecentTagIds, type TaggableEntity } from "./entity-tag-service";
import { toTagName, type TagNameClash } from "@/lib/tag-names";

/** Slugs follow the tag-name rule (kebab-case, umlauts transliterated) */
const slugify = toTagName;

function requireTagName(input: string): string {
  const name = toTagName(input);
  if (!name) throw new Error(`“${input}” has no letters or digits to make a tag name from`);
  return name;
}

function normalize(name: string): string {
  return name.toLowerCase().trim();
}

// ─── Types ──────────────────────────────────────────────────────────────────

export type TagGroupWithDefinitions = Awaited<
  ReturnType<typeof getAllTagGroups>
>[number];

export type TagDefinitionWithGroup = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
  typicalLevel: TagLevel | null;
  /** A framing tag's intensity Details size (0 XXS … 6 XXL), where the list carries it */
  detailsSize?: number | null;
  sortOrder: number;
  group: {
    id: string;
    name: string;
    slug: string;
    color: string;
    isExclusive: boolean;
    domain: TagDomain;
    typicalLevel: TagLevel | null;
    kind: TagGroupKind;
  };
  aliases?: { name: string }[];
};

export type TagUsageBreakdown = {
  id: string;
  name: string;
  groupName: string;
  groupColor: string;
  person: number;
  session: number;
  media: number;
  set: number;
  project: number;
  /** Archive folders carrying it before promotion (ADR-0034) */
  archive: number;
  total: number;
};

export type NearDuplicatePair = {
  tagA: { id: string; name: string; groupName: string };
  tagB: { id: string; name: string; groupName: string };
  similarity: number;
};

// ─── Group Includes ─────────────────────────────────────────────────────────

const GROUP_SELECT = {
  id: true,
  name: true,
  slug: true,
  color: true,
  isExclusive: true,
  domain: true,
  typicalLevel: true,
  kind: true,
} as const;

/** The level a tag is typically applied at: its own override, else its group's. */
export function effectiveTypicalLevel(tag: Pick<TagDefinitionWithGroup, "typicalLevel" | "group">): TagLevel | null {
  return tag.typicalLevel ?? tag.group.typicalLevel;
}

/**
 * Picker ranking for an entity type: inside the content chain, tags whose
 * typical level is this entity come first (a soft hint — nothing is hidden).
 * Stable otherwise, so group/tag sort order survives.
 */
export function rankForEntity<T extends Pick<TagDefinitionWithGroup, "typicalLevel" | "group">>(
  tags: T[],
  entityType: TaggableEntity,
): T[] {
  if (entityType === "PERSON" || entityType === "PROJECT") return tags;
  const fits = (t: T) => (effectiveTypicalLevel(t) === entityType ? 0 : 1);
  return tags
    .map((t, i) => ({ t, i }))
    .sort((a, b) => fits(a.t) - fits(b.t) || a.i - b.i)
    .map(({ t }) => t);
}

/**
 * Reject a parent assignment that would make the implication graph cyclic. The
 * graph has two kinds of edge — `parentId` and the further parents
 * (tag_extra_parent, ADR-0042) — and a cycle through any mix of them is refused.
 */
async function assertNoCycle(tagId: string, parentId: string | null): Promise<void> {
  if (!parentId) return;
  if (parentId === tagId) throw new Error("A tag cannot be its own parent");
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    WITH RECURSIVE edges AS (
      SELECT id AS child, "parentId" AS parent FROM tag_definition WHERE "parentId" IS NOT NULL
      UNION ALL
      SELECT "tagId", "parentId" FROM tag_extra_parent
    ), ancestors AS (
      SELECT ${parentId}::text AS id
      UNION
      SELECT e.parent FROM edges e JOIN ancestors a ON e.child = a.id
    )
    SELECT id FROM ancestors WHERE id = ${tagId}
  `;
  if (rows.length > 0) throw new Error("That parent would create a cycle");
}

/**
 * The further parents of a tag (ADR-0042): torn-pantyhose implies pantyhose
 * (its `parentId`) and torn-clothes (here). Replaces the whole list; the
 * `parentId` is never repeated here. Each parent is checked for cycles.
 */
export async function setExtraParents(tagId: string, parentIds: string[]): Promise<void> {
  const tag = await prisma.tagDefinition.findUniqueOrThrow({ where: { id: tagId }, select: { parentId: true } });
  const wanted = [...new Set(parentIds)].filter((p) => p !== tag.parentId);
  for (const p of wanted) await assertNoCycle(tagId, p);
  await prisma.$transaction([
    prisma.tagExtraParent.deleteMany({ where: { tagId } }),
    prisma.tagExtraParent.createMany({ data: wanted.map((parentId, sortOrder) => ({ tagId, parentId, sortOrder })) }),
  ]);
}

// ─── Group CRUD ─────────────────────────────────────────────────────────────

export async function getAllTagGroups() {
  return prisma.tagGroup.findMany({
    include: {
      tags: {
        orderBy: { sortOrder: "asc" },
        include: { aliases: { select: { id: true, name: true } } },
      },
    },
    orderBy: { sortOrder: "asc" },
  });
}

type TagGroupFields = {
  domain?: TagDomain;
  typicalLevel?: TagLevel | null;
  kind?: TagGroupKind;
};

export async function createTagGroup(data: {
  name: string;
  color?: string;
  description?: string;
  isExclusive?: boolean;
} & TagGroupFields) {
  const maxOrder = await prisma.tagGroup.aggregate({
    _max: { sortOrder: true },
  });
  return prisma.tagGroup.create({
    data: {
      name: data.name,
      slug: slugify(data.name),
      color: data.color ?? "#6b7280",
      description: data.description ?? null,
      isExclusive: data.isExclusive ?? false,
      domain: data.domain ?? "ANY",
      typicalLevel: data.typicalLevel ?? null,
      kind: data.kind ?? "DESCRIPTIVE",
      sortOrder: (maxOrder._max.sortOrder ?? 0) + 1,
    },
  });
}

export async function updateTagGroup(
  id: string,
  data: { name?: string; color?: string; description?: string | null; isExclusive?: boolean } & TagGroupFields,
) {
  const updateData: Record<string, unknown> = {};
  if (data.name !== undefined) {
    updateData.name = data.name;
    // The slug is what queries (`mood-light:`), saved filters and `#group=…` files
    // use. A spelling-only change ("Mood & Light" → "Mood & light") keeps it — the
    // slug rule changed over time (`&` became "and"), so recomputing it would
    // silently break all of them.
    const before = await prisma.tagGroup.findUniqueOrThrow({ where: { id }, select: { name: true } });
    if (slugify(before.name) !== slugify(data.name)) updateData.slug = slugify(data.name);
  }
  if (data.color !== undefined) updateData.color = data.color;
  if (data.description !== undefined) updateData.description = data.description;
  if (data.isExclusive !== undefined) updateData.isExclusive = data.isExclusive;
  if (data.domain !== undefined) updateData.domain = data.domain;
  if (data.typicalLevel !== undefined) updateData.typicalLevel = data.typicalLevel;
  if (data.kind !== undefined) updateData.kind = data.kind;

  return prisma.tagGroup.update({
    where: { id },
    data: updateData,
  });
}

export async function deleteTagGroup(id: string) {
  const tagCount = await prisma.tagDefinition.count({
    where: { groupId: id },
  });
  if (tagCount > 0) {
    throw new Error("Cannot delete group that contains tags. Remove or move all tags first.");
  }
  // Relevance rows for the group as a facet (ADR-0043) have no FK on targetId
  const [, group] = await prisma.$transaction([
    prisma.tagRelevance.deleteMany({ where: { targetKind: "GROUP", targetId: id } }),
    prisma.tagGroup.delete({ where: { id } }),
  ]);
  return group;
}

export async function reorderTagGroups(orderedIds: string[]) {
  return prisma.$transaction(
    orderedIds.map((id, i) =>
      prisma.tagGroup.update({ where: { id }, data: { sortOrder: i } }),
    ),
  );
}

// ─── Definition CRUD ────────────────────────────────────────────────────────

export async function createTagDefinition(data: {
  groupId: string;
  name: string;
  description?: string;
  parentId?: string | null;
  typicalLevel?: TagLevel | null;
}) {
  // One spelling for every tag, whichever path creates it (palette, settings, disk)
  const name = requireTagName(data.name);
  const maxOrder = await prisma.tagDefinition.aggregate({
    where: { groupId: data.groupId },
    _max: { sortOrder: true },
  });
  return prisma.tagDefinition.create({
    data: {
      groupId: data.groupId,
      name,
      slug: name,
      nameNorm: name,
      description: data.description ?? null,
      parentId: data.parentId ?? null,
      typicalLevel: data.typicalLevel ?? null,
      sortOrder: (maxOrder._max.sortOrder ?? 0) + 1,
    },
  });
}

/**
 * Other tags a name would collide with — same name or slug in another group, or
 * an alias that already means something else. A hint, not a rule: two groups may
 * share a name, it just makes the name ambiguous (`group:name`, `#group=name`).
 */
export async function findTagNameClashes(
  name: string,
  opts: { excludeId?: string } = {},
): Promise<TagNameClash[]> {
  const key = slugify(name);
  if (!key) return [];
  const notSelf = opts.excludeId ? { not: opts.excludeId } : undefined;
  const [byName, byAlias] = await Promise.all([
    prisma.tagDefinition.findMany({
      where: { id: notSelf, OR: [{ slug: key }, { nameNorm: normalize(name) }] },
      select: { id: true, name: true, group: { select: { name: true } } },
    }),
    prisma.tagAlias.findMany({
      where: { slug: key, tagDefinitionId: notSelf },
      select: { tagDefinition: { select: { id: true, name: true, group: { select: { name: true } } } } },
    }),
  ]);
  return [
    ...byName.map((t) => ({ tagId: t.id, tagName: t.name, groupName: t.group.name, via: "name" as const })),
    ...byAlias.map(({ tagDefinition: t }) => ({ tagId: t.id, tagName: t.name, groupName: t.group.name, via: "alias" as const })),
  ];
}

export async function updateTagDefinition(
  id: string,
  data: {
    name?: string;
    sortOrder?: number;
    description?: string | null;
    parentId?: string | null;
    typicalLevel?: TagLevel | null;
    detailsSize?: number | null;
  },
) {
  if (data.parentId !== undefined) await assertNoCycle(id, data.parentId);
  const updateData: Record<string, unknown> = {};
  if (data.name !== undefined) {
    const current = await prisma.tagDefinition.findUniqueOrThrow({ where: { id }, select: { name: true } });
    if (requireTagName(data.name) !== current.name) await assertNotProtected([id], "renamed");
    const name = requireTagName(data.name);
    updateData.name = name;
    updateData.slug = name;
    updateData.nameNorm = name;
  }
  if (data.sortOrder !== undefined) updateData.sortOrder = data.sortOrder;
  if (data.description !== undefined) updateData.description = data.description;
  if (data.parentId !== undefined) updateData.parentId = data.parentId;
  if (data.typicalLevel !== undefined) updateData.typicalLevel = data.typicalLevel;
  if (data.detailsSize !== undefined) updateData.detailsSize = data.detailsSize;

  return prisma.$transaction(async (tx) => {
    const before = await tx.tagDefinition.findUniqueOrThrow({ where: { id }, select: { name: true } });
    const updated = await tx.tagDefinition.update({ where: { id }, data: updateData });
    // The first parent is never also a further parent (ADR-0042)
    if (data.parentId) await tx.tagExtraParent.deleteMany({ where: { tagId: id, parentId: data.parentId } });
    // A rename keeps the old name as an alias: `#OldName` files in the archive
    // (ADR-0034) and saved queries still mean this tag. Skipped when the slug did
    // not change or another alias already owns it.
    const oldSlug = slugify(before.name);
    if (data.name !== undefined && oldSlug && oldSlug !== updated.slug) {
      const taken = await tx.tagAlias.findUnique({ where: { slug: oldSlug }, select: { id: true } });
      if (!taken) {
        await tx.tagAlias.create({
          data: { tagDefinitionId: id, name: before.name, nameNorm: normalize(before.name), slug: oldSlug },
        });
      }
    }
    return updated;
  });
}

/** Refuse to touch the photo marks' tags (protected-tags.ts) this way */
export async function assertNotProtected(ids: string[], what: string) {
  if (ids.length === 0) return;
  const hit = await prisma.tagDefinition.findFirst({
    where: { id: { in: ids }, slug: { in: [...PROTECTED_TAG_SLUGS] } },
    select: { name: true },
  });
  if (hit) throw new Error(`“${hit.name}” is a photo mark and can't be ${what}`);
}

export async function deleteTagDefinition(id: string) {
  await assertNotProtected([id], "deleted");
  return prisma.$transaction(async (tx) => {
    // Children move up to the deleted tag's parent, keeping their implication chain
    const doomed = await tx.tagDefinition.findUniqueOrThrow({ where: { id }, select: { parentId: true } });
    // Further parents bridge the same way (2027-01-01, as in bridgeOnDelete): a tag that implied it implies its
    // parents directly; a sub-tag takes its further parents — a filter on an ancestor still finds them
    await tx.$executeRaw`
      INSERT INTO tag_extra_parent ("tagId", "parentId", "sortOrder")
      SELECT ep."tagId", up.pid, ep."sortOrder"
      FROM tag_extra_parent ep,
           (SELECT "parentId" AS pid FROM tag_definition WHERE id = ${id} AND "parentId" IS NOT NULL
            UNION SELECT "parentId" FROM tag_extra_parent WHERE "tagId" = ${id}) up
      WHERE ep."parentId" = ${id}
      ON CONFLICT DO NOTHING`;
    await tx.$executeRaw`
      INSERT INTO tag_extra_parent ("tagId", "parentId", "sortOrder")
      SELECT c.id, ep."parentId", ep."sortOrder"
      FROM tag_definition c JOIN tag_extra_parent ep ON ep."tagId" = ${id}
      WHERE c."parentId" = ${id}
      ON CONFLICT DO NOTHING`;
    await tx.tagDefinition.updateMany({ where: { parentId: id }, data: { parentId: doomed.parentId } });
    await tx.$executeRaw`DELETE FROM tag_extra_parent WHERE "tagId" = "parentId"`;
    await tx.$executeRaw`
      DELETE FROM tag_extra_parent ep USING tag_definition td
      WHERE ep."tagId" = td.id AND ep."parentId" = td."parentId"`;
    // Relevance rows naming it as target (no FK on targetId; as context they cascade)
    await tx.tagRelevance.deleteMany({ where: { targetKind: "TAG", targetId: id } });
    // Delete aliases first
    await tx.tagAlias.deleteMany({ where: { tagDefinitionId: id } });
    // Delete all join table rows
    await tx.personTag.deleteMany({ where: { tagDefinitionId: id } });
    await tx.sessionTag.deleteMany({ where: { tagDefinitionId: id } });
    await tx.mediaItemTag.deleteMany({ where: { tagDefinitionId: id } });
    await tx.setTag.deleteMany({ where: { tagDefinitionId: id } });
    await tx.projectTag.deleteMany({ where: { tagDefinitionId: id } });
    await tx.archiveFolderTag.deleteMany({ where: { tagDefinitionId: id } });
    // Folders forget the tag ever was on disk; a marker still there reads as unknown next scan
    await tx.$executeRaw`UPDATE archive_folder SET "tagsDiskState" = array_remove("tagsDiskState", ${id}) WHERE ${id} = ANY("tagsDiskState")`;
    return tx.tagDefinition.delete({ where: { id } });
  });
}

export async function mergeTagDefinitions(sourceIds: string[], targetId: string) {
  // Merging into a mark is fine; merging one away deletes it
  await assertNotProtected(sourceIds, "merged into another tag");
  return prisma.$transaction(async (tx) => {
    // ── 1. Batch-fetch all source definitions (for alias creation) ──────────
    const sourceTags = await tx.tagDefinition.findMany({ where: { id: { in: sourceIds } } });

    // ── 2. Batch-fetch all entity rows for ALL sources + existing target rows ─
    const [
      sourcePersonRows, targetPersonRows,
      sourceSessionRows, targetSessionRows,
      sourceMediaRows, targetMediaRows,
      sourceSetRows, targetSetRows,
      sourceProjectRows, targetProjectRows,
    ] = await Promise.all([
      tx.personTag.findMany({ where: { tagDefinitionId: { in: sourceIds } } }),
      tx.personTag.findMany({ where: { tagDefinitionId: targetId } }),
      tx.sessionTag.findMany({ where: { tagDefinitionId: { in: sourceIds } } }),
      tx.sessionTag.findMany({ where: { tagDefinitionId: targetId } }),
      tx.mediaItemTag.findMany({ where: { tagDefinitionId: { in: sourceIds } } }),
      tx.mediaItemTag.findMany({ where: { tagDefinitionId: targetId } }),
      tx.setTag.findMany({ where: { tagDefinitionId: { in: sourceIds } } }),
      tx.setTag.findMany({ where: { tagDefinitionId: targetId } }),
      tx.projectTag.findMany({ where: { tagDefinitionId: { in: sourceIds } } }),
      tx.projectTag.findMany({ where: { tagDefinitionId: targetId } }),
    ]);

    // ── 3. Build conflict sets (entity IDs already tagged with target) ───────
    const existingPersonIds = new Set(targetPersonRows.map(r => r.personId));
    const existingSessionIds = new Set(targetSessionRows.map(r => r.sessionId));
    const existingMediaIds = new Set(targetMediaRows.map(r => r.mediaItemId));
    const existingSetIds = new Set(targetSetRows.map(r => r.setId));
    const existingProjectIds = new Set(targetProjectRows.map(r => r.projectId));

    // ── 4. Move non-conflicting rows to target; delete all source rows ───────
    await Promise.all([
      tx.personTag.createMany({
        data: sourcePersonRows
          .filter(r => !existingPersonIds.has(r.personId))
          .map(r => ({ personId: r.personId, tagDefinitionId: targetId, source: r.source })),
        skipDuplicates: true,
      }),
      tx.sessionTag.createMany({
        data: sourceSessionRows
          .filter(r => !existingSessionIds.has(r.sessionId))
          .map(r => ({ sessionId: r.sessionId, tagDefinitionId: targetId, source: r.source })),
        skipDuplicates: true,
      }),
      tx.mediaItemTag.createMany({
        data: sourceMediaRows
          .filter(r => !existingMediaIds.has(r.mediaItemId))
          .map(r => ({ mediaItemId: r.mediaItemId, tagDefinitionId: targetId, source: r.source })),
        skipDuplicates: true,
      }),
      tx.setTag.createMany({
        data: sourceSetRows
          .filter(r => !existingSetIds.has(r.setId))
          .map(r => ({ setId: r.setId, tagDefinitionId: targetId, source: r.source })),
        skipDuplicates: true,
      }),
      tx.projectTag.createMany({
        data: sourceProjectRows
          .filter(r => !existingProjectIds.has(r.projectId))
          .map(r => ({ projectId: r.projectId, tagDefinitionId: targetId, source: r.source })),
        skipDuplicates: true,
      }),
    ]);

    // Person attributions (ADR-0043) follow the photo rows they belong to — before the
    // source photo rows go (their cascade would take the attributions with them)
    await tx.$executeRaw`
      INSERT INTO media_item_tag_person ("mediaItemId", "tagDefinitionId", "personId")
      SELECT "mediaItemId", ${targetId}, "personId" FROM media_item_tag_person
      WHERE "tagDefinitionId" = ANY(${sourceIds}::text[])
      ON CONFLICT DO NOTHING`;

    await Promise.all([
      tx.personTag.deleteMany({ where: { tagDefinitionId: { in: sourceIds } } }),
      tx.sessionTag.deleteMany({ where: { tagDefinitionId: { in: sourceIds } } }),
      tx.mediaItemTag.deleteMany({ where: { tagDefinitionId: { in: sourceIds } } }),
      tx.setTag.deleteMany({ where: { tagDefinitionId: { in: sourceIds } } }),
      tx.projectTag.deleteMany({ where: { tagDefinitionId: { in: sourceIds } } }),
    ]);

    // Archive folders (ADR-0034): move rows, and let the remembered disk state follow
    // the merge — the old marker name resolves through its new alias, so the disk
    // needs no rewrite.
    const targetFolderIds = new Set(
      (await tx.archiveFolderTag.findMany({ where: { tagDefinitionId: targetId }, select: { archiveFolderId: true } })).map(
        (r) => r.archiveFolderId,
      ),
    );
    const sourceFolderRows = await tx.archiveFolderTag.findMany({ where: { tagDefinitionId: { in: sourceIds } } });
    await tx.archiveFolderTag.createMany({
      data: sourceFolderRows
        .filter((r) => !targetFolderIds.has(r.archiveFolderId))
        .map((r) => ({ archiveFolderId: r.archiveFolderId, tagDefinitionId: targetId, source: r.source })),
      skipDuplicates: true,
    });
    await tx.archiveFolderTag.deleteMany({ where: { tagDefinitionId: { in: sourceIds } } });

    // The makers' tags (channels, labels, artists): move, skipping rows the target already has
    for (const [table, column] of [["channel_tag", "channelId"], ["label_tag", "labelId"], ["artist_tag", "artistId"]] as const) {
      await tx.$executeRaw(Prisma.sql`
        INSERT INTO ${Prisma.raw(`"${table}"`)} (${Prisma.raw(`"${column}"`)}, "tagDefinitionId", "source", "createdAt")
        SELECT ${Prisma.raw(`"${column}"`)}, ${targetId}, "source", "createdAt" FROM ${Prisma.raw(`"${table}"`)}
        WHERE "tagDefinitionId" = ANY(${sourceIds}::text[])
        ON CONFLICT DO NOTHING`);
      await tx.$executeRaw(Prisma.sql`DELETE FROM ${Prisma.raw(`"${table}"`)} WHERE "tagDefinitionId" = ANY(${sourceIds}::text[])`);
    }
    for (const sourceId of sourceIds) {
      await tx.$executeRaw`
        UPDATE archive_folder
        SET "tagsDiskState" = CASE WHEN ${targetId} = ANY("tagsDiskState")
                                   THEN array_remove("tagsDiskState", ${sourceId})
                                   ELSE array_replace("tagsDiskState", ${sourceId}, ${targetId}) END
        WHERE ${sourceId} = ANY("tagsDiskState")`;
    }

    // ── 5. Convert source tag names into aliases on the target ───────────────
    const candidateAliases = sourceTags.map(t => ({
      slug: slugify(t.name),
      name: t.name,
      nameNorm: normalize(t.name),
    }));
    const candidateSlugs = candidateAliases.map(a => a.slug);
    const existingAliasSlugs = new Set(
      (await tx.tagAlias.findMany({ where: { slug: { in: candidateSlugs } } })).map(a => a.slug)
    );
    const newAliases = candidateAliases.filter(a => !existingAliasSlugs.has(a.slug));
    if (newAliases.length > 0) {
      await tx.tagAlias.createMany({
        data: newAliases.map(a => ({ tagDefinitionId: targetId, name: a.name, nameNorm: a.nameNorm, slug: a.slug })),
        skipDuplicates: true,
      });
    }

    // ── 6. Children of the sources now hang under the target ─────────────────
    // Detach the target first when its own parent is a source, or it would
    // become its own parent below.
    await tx.tagDefinition.updateMany({
      where: { id: targetId, parentId: { in: sourceIds } },
      data: { parentId: null },
    });
    await tx.tagDefinition.updateMany({
      where: { parentId: { in: sourceIds } },
      data: { parentId: targetId },
    });
    // Further parents (ADR-0042) follow the same way, in both directions; an
    // edge that would duplicate one already there, or point the target at
    // itself, is dropped.
    await tx.$executeRaw`
      INSERT INTO tag_extra_parent ("tagId", "parentId", "sortOrder")
      SELECT CASE WHEN "tagId" = ANY(${sourceIds}::text[]) THEN ${targetId} ELSE "tagId" END,
             CASE WHEN "parentId" = ANY(${sourceIds}::text[]) THEN ${targetId} ELSE "parentId" END,
             "sortOrder"
      FROM tag_extra_parent
      WHERE "tagId" = ANY(${sourceIds}::text[]) OR "parentId" = ANY(${sourceIds}::text[])
      ON CONFLICT DO NOTHING`;
    await tx.$executeRaw`DELETE FROM tag_extra_parent WHERE "tagId" = "parentId"`;
    await tx.$executeRaw`
      DELETE FROM tag_extra_parent ep USING tag_definition td
      WHERE ep."tagId" = td.id AND ep."parentId" = td."parentId"`;
    // Examples (ADR-0042, S4): the target keeps its own; a source's photo it does not
    // have yet joins as a plain example, as long as there is room for five
    await tx.$executeRaw`
      UPDATE tag_example e SET "tagId" = ${targetId}, "isTitle" = false
      WHERE e."tagId" = ANY(${sourceIds}::text[])
        AND NOT EXISTS (SELECT 1 FROM tag_example t WHERE t."tagId" = ${targetId} AND t."mediaItemId" = e."mediaItemId")`;
    await tx.$executeRaw`
      DELETE FROM tag_example WHERE id IN (
        SELECT id FROM (
          SELECT id, row_number() OVER (ORDER BY "isTitle" DESC, "sortOrder", "createdAt") AS n
          FROM tag_example WHERE "tagId" = ${targetId}
        ) ranked WHERE n > 5)`;
    await tx.$executeRaw`
      UPDATE tag_example SET "isTitle" = true
      WHERE id = (SELECT id FROM tag_example WHERE "tagId" = ${targetId} ORDER BY "sortOrder", "createdAt" LIMIT 1)
        AND NOT EXISTS (SELECT 1 FROM tag_example WHERE "tagId" = ${targetId} AND "isTitle")`;
    // Relevance (ADR-0043): rows naming a source as context or as target move to the
    // target, the target's own rows win a clash
    await tx.$executeRaw`
      INSERT INTO tag_relevance (id, "contextTagId", "targetKind", "targetId", level)
      SELECT gen_random_uuid()::text,
             CASE WHEN "contextTagId" = ANY(${sourceIds}::text[]) THEN ${targetId} ELSE "contextTagId" END,
             "targetKind",
             CASE WHEN "targetKind" = 'TAG' AND "targetId" = ANY(${sourceIds}::text[]) THEN ${targetId} ELSE "targetId" END,
             level
      FROM tag_relevance
      WHERE "contextTagId" = ANY(${sourceIds}::text[]) OR ("targetKind" = 'TAG' AND "targetId" = ANY(${sourceIds}::text[]))
      ON CONFLICT DO NOTHING`;
    await tx.$executeRaw`DELETE FROM tag_relevance WHERE "targetKind" = 'TAG' AND "targetId" = ANY(${sourceIds}::text[])`;
    await tx.$executeRaw`
      INSERT INTO tag_confusable ("tagAId", "tagBId")
      SELECT LEAST(a, b), GREATEST(a, b) FROM (
        SELECT CASE WHEN "tagAId" = ANY(${sourceIds}::text[]) THEN ${targetId} ELSE "tagAId" END AS a,
               CASE WHEN "tagBId" = ANY(${sourceIds}::text[]) THEN ${targetId} ELSE "tagBId" END AS b
        FROM tag_confusable
        WHERE "tagAId" = ANY(${sourceIds}::text[]) OR "tagBId" = ANY(${sourceIds}::text[])
      ) x WHERE a <> b
      ON CONFLICT DO NOTHING`;

    // Quick-tag slots keep pointing at the merged tag (the FK would cascade-delete them)
    await tx.tagSlot.updateMany({ where: { tagDefinitionId: { in: sourceIds } }, data: { tagDefinitionId: targetId } });

    // Pose sketches (2026-12-05): links and the Base-posture group move to the target
    for (const sourceId of sourceIds) await movePoseSketchLinks(tx, sourceId, targetId);
    await tx.poseSketch.updateMany({ where: { baseTagId: { in: sourceIds } }, data: { baseTagId: targetId } });

    // ── 7. Delete source aliases and source definitions ───────────────────────
    await tx.tagAlias.deleteMany({ where: { tagDefinitionId: { in: sourceIds } } });
    await tx.tagDefinition.deleteMany({ where: { id: { in: sourceIds } } });
  });
}

export async function reorderTagDefinitions(orderedIds: string[]) {
  return prisma.$transaction(
    orderedIds.map((id, i) =>
      prisma.tagDefinition.update({ where: { id }, data: { sortOrder: i } }),
    ),
  );
}

// ─── Search ─────────────────────────────────────────────────────────────────

const DEFINITION_INCLUDE = {
  group: { select: GROUP_SELECT },
  aliases: { select: { name: true } },
} as const;

/** Every tag that may sit on this entity type, ranked by typical level. */
export async function getTagDefinitionsForEntity(entityType: TaggableEntity): Promise<TagDefinitionWithGroup[]> {
  const tags = await prisma.tagDefinition.findMany({
    where: { group: { domain: { in: domainsForEntity(entityType) } } },
    include: DEFINITION_INCLUDE,
    orderBy: [{ group: { sortOrder: "asc" } }, { sortOrder: "asc" }],
  });
  return rankForEntity(tags, entityType);
}

export async function searchTagDefinitions(
  query: string,
  entityType?: TaggableEntity,
): Promise<TagDefinitionWithGroup[]> {
  const norm = normalize(query);
  const tags = await prisma.tagDefinition.findMany({
    where: {
      OR: [
        { nameNorm: { contains: norm } },
        { aliases: { some: { nameNorm: { contains: norm } } } },
      ],
      ...(entityType ? { group: { domain: { in: domainsForEntity(entityType) } } } : {}),
    },
    include: DEFINITION_INCLUDE,
    orderBy: [{ group: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    take: 30,
  });
  return entityType ? rankForEntity(tags, entityType) : tags;
}

// ─── Palette ────────────────────────────────────────────────────────────────

export type PaletteGroup = {
  id: string;
  name: string;
  color: string;
  isExclusive: boolean;
  kind: TagGroupKind;
  typicalLevel: TagLevel | null;
};

export type PaletteTag = TagDefinitionWithGroup & { usageCount: number };

/** How many entities (all five kinds together) carry each tag. */
export async function getTagUsageCountMap(): Promise<Map<string, number>> {
  const rows = await prisma.$queryRaw<Array<{ id: string; cnt: bigint }>>`
    SELECT "tagDefinitionId" AS id, count(*)::bigint AS cnt FROM (
      SELECT "tagDefinitionId" FROM person_tag
      UNION ALL SELECT "tagDefinitionId" FROM session_tag
      UNION ALL SELECT "tagDefinitionId" FROM media_item_tag
      UNION ALL SELECT "tagDefinitionId" FROM set_tag
      UNION ALL SELECT "tagDefinitionId" FROM project_tag
      UNION ALL SELECT "tagDefinitionId" FROM archive_folder_tag
      UNION ALL SELECT "tagDefinitionId" FROM channel_tag
      UNION ALL SELECT "tagDefinitionId" FROM label_tag
      UNION ALL SELECT "tagDefinitionId" FROM artist_tag
    ) u
    GROUP BY 1
  `;
  return new Map(rows.map((r) => [r.id, Number(r.cnt)]));
}

/**
 * Everything the tag palette needs for one entity type: the groups it may use
 * (empty ones too — inline creation needs a target) and their tags with usage
 * counts, and the tags last set by hand ("Recent"). Groups whose typical level is this entity come first.
 */
export async function getTagPaletteData(
  entityType: TaggableEntity,
): Promise<{ groups: PaletteGroup[]; tags: PaletteTag[]; recentIds: string[] }> {
  const [groups, tags, usage, recentIds] = await Promise.all([
    prisma.tagGroup.findMany({
      where: { domain: { in: domainsForEntity(entityType) } },
      select: { id: true, name: true, color: true, isExclusive: true, kind: true, typicalLevel: true },
      orderBy: { sortOrder: "asc" },
    }),
    getTagDefinitionsForEntity(entityType),
    getTagUsageCountMap(),
    getRecentTagIds(entityType),
  ]);
  const fits = (g: PaletteGroup) => (g.typicalLevel === entityType ? 0 : 1);
  const rankedGroups = groups
    .map((g, i) => ({ g, i }))
    .sort((a, b) => fits(a.g) - fits(b.g) || a.i - b.i)
    .map(({ g }) => g);
  return {
    groups: rankedGroups,
    tags: tags.map((t) => ({ ...t, usageCount: usage.get(t.id) ?? 0 })),
    recentIds,
  };
}

// ─── Popular Tags ───────────────────────────────────────────────────────────

export async function getPopularTagsForEntity(
  entityType: TaggableEntity,
  limit = 10,
): Promise<TagDefinitionWithGroup[]> {
  const domains = domainsForEntity(entityType);
  // Usage across all 5 join tables for tags this entity type may carry
  const rows = await prisma.$queryRaw<Array<{ id: string; cnt: bigint }>>`
    SELECT td.id, (
      COALESCE((SELECT count(*) FROM person_tag WHERE "tagDefinitionId" = td.id), 0) +
      COALESCE((SELECT count(*) FROM session_tag WHERE "tagDefinitionId" = td.id), 0) +
      COALESCE((SELECT count(*) FROM media_item_tag WHERE "tagDefinitionId" = td.id), 0) +
      COALESCE((SELECT count(*) FROM set_tag WHERE "tagDefinitionId" = td.id), 0) +
      COALESCE((SELECT count(*) FROM project_tag WHERE "tagDefinitionId" = td.id), 0) +
      COALESCE((SELECT count(*) FROM archive_folder_tag WHERE "tagDefinitionId" = td.id), 0) +
      COALESCE((SELECT count(*) FROM channel_tag WHERE "tagDefinitionId" = td.id), 0) +
      COALESCE((SELECT count(*) FROM label_tag WHERE "tagDefinitionId" = td.id), 0) +
      COALESCE((SELECT count(*) FROM artist_tag WHERE "tagDefinitionId" = td.id), 0)
    )::bigint AS cnt
    FROM tag_definition td
    JOIN tag_group tg ON tg.id = td."groupId"
    WHERE tg.domain::text = ANY(${domains})
    ORDER BY cnt DESC, td."sortOrder" ASC
    LIMIT ${limit}
  `;

  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);
  const tags = await prisma.tagDefinition.findMany({
    where: { id: { in: ids } },
    include: DEFINITION_INCLUDE,
  });

  // Preserve the order from the raw query
  const tagMap = new Map(tags.map((t) => [t.id, t]));
  return ids.map((id) => tagMap.get(id)).filter((t): t is (typeof tags)[number] => t !== undefined);
}

// ─── Alias CRUD ─────────────────────────────────────────────────────────────

export async function createTagAlias(tagDefinitionId: string, name: string) {
  return prisma.tagAlias.create({
    data: {
      tagDefinitionId,
      name,
      nameNorm: normalize(name),
      slug: slugify(name),
    },
  });
}

export async function deleteTagAlias(id: string) {
  return prisma.tagAlias.delete({ where: { id } });
}

// ─── Usage Counts ───────────────────────────────────────────────────────────

export async function getTagUsageCounts(tagDefinitionIds: string[]) {
  const counts: Record<string, number> = {};
  for (const id of tagDefinitionIds) {
    const [person, session, media, set, project, folder, channel, label, artist] = await Promise.all([
      prisma.personTag.count({ where: { tagDefinitionId: id } }),
      prisma.sessionTag.count({ where: { tagDefinitionId: id } }),
      prisma.mediaItemTag.count({ where: { tagDefinitionId: id } }),
      prisma.setTag.count({ where: { tagDefinitionId: id } }),
      prisma.projectTag.count({ where: { tagDefinitionId: id } }),
      prisma.archiveFolderTag.count({ where: { tagDefinitionId: id } }),
      prisma.channelTag.count({ where: { tagDefinitionId: id } }),
      prisma.labelTag.count({ where: { tagDefinitionId: id } }),
      prisma.artistTag.count({ where: { tagDefinitionId: id } }),
    ]);
    counts[id] = person + session + media + set + project + folder + channel + label + artist;
  }
  return counts;
}

// ─── Analytics ──────────────────────────────────────────────────────────────

export async function getOrphanedTags(): Promise<TagDefinitionWithGroup[]> {
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT td.id
    FROM tag_definition td
    WHERE NOT EXISTS (SELECT 1 FROM person_tag WHERE "tagDefinitionId" = td.id)
      AND NOT EXISTS (SELECT 1 FROM session_tag WHERE "tagDefinitionId" = td.id)
      AND NOT EXISTS (SELECT 1 FROM media_item_tag WHERE "tagDefinitionId" = td.id)
      AND NOT EXISTS (SELECT 1 FROM set_tag WHERE "tagDefinitionId" = td.id)
      AND NOT EXISTS (SELECT 1 FROM project_tag WHERE "tagDefinitionId" = td.id)
      AND NOT EXISTS (SELECT 1 FROM archive_folder_tag WHERE "tagDefinitionId" = td.id)
      AND NOT EXISTS (SELECT 1 FROM channel_tag WHERE "tagDefinitionId" = td.id)
      AND NOT EXISTS (SELECT 1 FROM label_tag WHERE "tagDefinitionId" = td.id)
      AND NOT EXISTS (SELECT 1 FROM artist_tag WHERE "tagDefinitionId" = td.id)
    ORDER BY td.name ASC
  `;

  if (rows.length === 0) return [];

  return prisma.tagDefinition.findMany({
    where: { id: { in: rows.map((r) => r.id) } },
    include: DEFINITION_INCLUDE,
    orderBy: { name: "asc" },
  });
}

export async function getNearDuplicateTags(threshold = 0.4): Promise<NearDuplicatePair[]> {
  const rows = await prisma.$queryRaw<
    Array<{
      a_id: string;
      a_name: string;
      a_group: string;
      b_id: string;
      b_name: string;
      b_group: string;
      sim: number;
    }>
  >`
    SELECT
      a.id AS a_id, a.name AS a_name, ga.name AS a_group,
      b.id AS b_id, b.name AS b_name, gb.name AS b_group,
      similarity(a."nameNorm", b."nameNorm") AS sim
    FROM tag_definition a
    JOIN tag_group ga ON a."groupId" = ga.id
    JOIN tag_definition b ON a.id < b.id
    JOIN tag_group gb ON b."groupId" = gb.id
    WHERE similarity(a."nameNorm", b."nameNorm") > ${threshold}
    ORDER BY sim DESC
    LIMIT 50
  `;

  return rows.map((r) => ({
    tagA: { id: r.a_id, name: r.a_name, groupName: r.a_group },
    tagB: { id: r.b_id, name: r.b_name, groupName: r.b_group },
    similarity: r.sim,
  }));
}

export async function getTagUsageBreakdown(): Promise<TagUsageBreakdown[]> {
  const rows = await prisma.$queryRaw<
    Array<{
      id: string;
      name: string;
      group_name: string;
      group_color: string;
      person_count: bigint;
      session_count: bigint;
      media_count: bigint;
      set_count: bigint;
      project_count: bigint;
      archive_count: bigint;
    }>
  >`
    SELECT
      td.id,
      td.name,
      tg.name AS group_name,
      tg.color AS group_color,
      COALESCE((SELECT count(*) FROM person_tag WHERE "tagDefinitionId" = td.id), 0)::bigint AS person_count,
      COALESCE((SELECT count(*) FROM session_tag WHERE "tagDefinitionId" = td.id), 0)::bigint AS session_count,
      COALESCE((SELECT count(*) FROM media_item_tag WHERE "tagDefinitionId" = td.id), 0)::bigint AS media_count,
      COALESCE((SELECT count(*) FROM set_tag WHERE "tagDefinitionId" = td.id), 0)::bigint AS set_count,
      COALESCE((SELECT count(*) FROM project_tag WHERE "tagDefinitionId" = td.id), 0)::bigint AS project_count,
      COALESCE((SELECT count(*) FROM archive_folder_tag WHERE "tagDefinitionId" = td.id), 0)::bigint AS archive_count
    FROM tag_definition td
    JOIN tag_group tg ON td."groupId" = tg.id
    ORDER BY tg."sortOrder", td."sortOrder"
  `;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    groupName: r.group_name,
    groupColor: r.group_color,
    person: Number(r.person_count),
    session: Number(r.session_count),
    media: Number(r.media_count),
    set: Number(r.set_count),
    project: Number(r.project_count),
    archive: Number(r.archive_count),
    total:
      Number(r.person_count) +
      Number(r.session_count) +
      Number(r.media_count) +
      Number(r.set_count) +
      Number(r.project_count) +
      Number(r.archive_count),
  }));
}
