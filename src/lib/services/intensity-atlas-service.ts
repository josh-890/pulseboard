/**
 * The Intensity Atlas (2026-11-29) — the cross-person check of the acts: per
 * act, every evidence photo across people and sets, banded by the actlets it
 * shows the act with. Like the locus Atlas (ADR-0014) it is generated, never
 * curated. Read-only here; corrections go through intensity-service.
 */

import { prisma } from "@/lib/db";
import { buildPhotoUrls } from "@/lib/media-url";
import { getDisplayName } from "@/lib/utils";
import {
  atlasBands,
  pickerAnchors,
  type AtlasBand,
  type AtlasLink,
} from "@/lib/intensity-atlas";
import {
  levelWallEntries,
  type WallAct,
  type WallEntry,
} from "@/lib/intensity-level-wall";
import {
  getHeadshotsForPersons,
  getMediaGalleryItemsByIds,
} from "@/lib/services/media-service";
import { getIntensityMax } from "@/lib/services/intensity-catalog-service";
import type { GalleryItem, PhotoVariants } from "@/lib/types";

const thumbOf = (variants: unknown, fileRef: string | null) => {
  const urls = buildPhotoUrls((variants ?? {}) as PhotoVariants, fileRef);
  return urls.gallery_512 ?? urls.profile_256 ?? urls.original ?? null;
};

export type IntensityAtlasIndexAct = {
  id: string;
  name: string;
  level: number;
  photos: number;
  people: number;
  thumbs: { url: string; focalX: number | null; focalY: number | null }[];
};

export type IntensityAtlasIndex = {
  max: number;
  scenarios: { id: string; name: string; acts: IntensityAtlasIndexAct[] }[];
  photos: number;
  /** Sessions holding an extra retired into a sign — the work list (2026-11-30) */
  signsToPlace: number;
  /** Photo acts whose Exposure was carried over and not checked (2026-12-04) */
  exposureToCheck: number;
};

/** The acts with evidence photos, per scenario, highest first — with counts and a few recent thumbs */
export async function getIntensityAtlasIndex(): Promise<IntensityAtlasIndex> {
  const [max, scenarios, links, signsToPlace, exposureToCheck] = await Promise.all([
    getIntensityMax(),
    prisma.intensityScenario.findMany({
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        name: true,
        acts: {
          select: { id: true, name: true, level: true, sortOrder: true },
        },
      },
    }),
    prisma.contributionActMedia.findMany({
      select: {
        mediaItemId: true,
        contributionAct: {
          select: { actId: true, contribution: { select: { personId: true } } },
        },
        mediaItem: {
          select: { variants: true, fileRef: true, focalX: true, focalY: true },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.contributionExtra.count({ where: { extra: { placeAsSignId: { not: null } } } }),
    prisma.contributionActMedia.count({ where: { exposureChecked: false } }),
  ]);

  const byAct = new Map<
    string,
    {
      photos: Set<string>;
      people: Set<string>;
      thumbs: IntensityAtlasIndexAct["thumbs"];
    }
  >();
  const all = new Set<string>();
  for (const l of links) {
    const id = l.contributionAct.actId;
    const entry = byAct.get(id) ?? {
      photos: new Set(),
      people: new Set(),
      thumbs: [],
    };
    if (!entry.photos.has(l.mediaItemId) && entry.thumbs.length < 4) {
      const url = thumbOf(l.mediaItem.variants, l.mediaItem.fileRef);
      if (url)
        entry.thumbs.push({
          url,
          focalX: l.mediaItem.focalX,
          focalY: l.mediaItem.focalY,
        });
    }
    entry.photos.add(l.mediaItemId);
    entry.people.add(l.contributionAct.contribution.personId);
    byAct.set(id, entry);
    all.add(l.mediaItemId);
  }

  return {
    max,
    photos: all.size,
    signsToPlace,
    exposureToCheck,
    scenarios: scenarios
      .map((s) => ({
        id: s.id,
        name: s.name,
        acts: s.acts
          .filter((a) => byAct.has(a.id))
          .sort((x, y) => x.level - y.level || x.sortOrder - y.sortOrder)
          .map((a) => {
            const e = byAct.get(a.id)!;
            return {
              id: a.id,
              name: a.name,
              level: a.level,
              photos: e.photos.size,
              people: e.people.size,
              thumbs: e.thumbs,
            };
          }),
      }))
      .filter((s) => s.acts.length > 0),
  };
}

export type IntensityAtlasPerson = {
  id: string;
  /** `Name (ICG-ID)` */
  name: string;
  avatar: { url: string; focalX: number | null; focalY: number | null } | null;
};

export type IntensityAtlasAct = {
  act: {
    id: string;
    name: string;
    description: string | null;
    level: number;
    scenarioId: string;
    scenarioName: string;
  };
  max: number;
  bands: AtlasBand[];
  people: IntensityAtlasPerson[];
  /** The photos, for the tiles and the viewer */
  items: GalleryItem[];
  /** The sessions the photos are in — the viewer's rating loads their intensity */
  sessionIds: string[];
};

/** Every evidence photo of an act across people and sessions, banded by combination; null for an unknown act */
export async function getIntensityAtlasAct(
  actId: string,
): Promise<IntensityAtlasAct | null> {
  const act = await prisma.intensityAct.findUnique({
    where: { id: actId },
    select: {
      id: true,
      name: true,
      description: true,
      level: true,
      scenario: { select: { id: true, name: true } },
      actlets: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true, points: true, group: { select: { isRegion: true } } },
      },
    },
  });
  if (!act) return null;

  const [max, rows] = await Promise.all([
    getIntensityMax(),
    prisma.contributionActMedia.findMany({
      where: { contributionAct: { actId } },
      select: {
        contributionActId: true,
        mediaItemId: true,
        isAnchor: true,
        actlets: { select: { actletId: true } },
        contributionAct: {
          select: { contribution: { select: { personId: true } } },
        },
      },
      // The newest rated first — what was rated last is checked first
      orderBy: [{ createdAt: "desc" }, { mediaItemId: "asc" }],
    }),
  ]);

  const links: AtlasLink[] = rows.map((r) => ({
    contributionActId: r.contributionActId,
    mediaItemId: r.mediaItemId,
    personId: r.contributionAct.contribution.personId,
    actletIds: r.actlets.map((x) => x.actletId).sort(),
    isAnchor: r.isAnchor,
  }));

  const personIds = [...new Set(links.map((l) => l.personId))];
  const [persons, headshots, items] = await Promise.all([
    prisma.person.findMany({
      where: { id: { in: personIds } },
      select: {
        id: true,
        icgId: true,
        aliases: { where: { isCommon: true }, take: 1, select: { name: true } },
      },
    }),
    getHeadshotsForPersons(personIds),
    getMediaGalleryItemsByIds([...new Set(links.map((l) => l.mediaItemId))]),
  ]);

  const people = persons
    .map((p): IntensityAtlasPerson => {
      const h = headshots.get(p.id);
      return {
        id: p.id,
        name: getDisplayName(p.aliases[0]?.name ?? null, p.icgId),
        avatar: h
          ? { url: h.thumbUrl, focalX: h.focalX, focalY: h.focalY }
          : null,
      };
    })
    .sort((x, y) => x.name.localeCompare(y.name));

  return {
    act: {
      id: act.id,
      name: act.name,
      description: act.description,
      level: act.level,
      scenarioId: act.scenario.id,
      scenarioName: act.scenario.name,
    },
    max,
    bands: atlasBands(act, act.actlets, links),
    people,
    items,
    sessionIds: [
      ...new Set(
        items.map((it) => it.sessionId).filter((id): id is string => !!id),
      ),
    ],
  };
}

export type IntensityLevelWall = {
  max: number;
  scenarios: { id: string; name: string }[];
  /** Every band rated, and every act with no photo yet (`gap`) — the page shows those on request */
  entries: WallEntry[];
  /** The photos the entries show */
  thumbs: Record<
    string,
    { url: string; focalX: number | null; focalY: number | null }
  >;
};

/** The Level wall (2026-11-29): every act and combination rated, at its level, with its anchors or samples */
/** Every act and combination rated (and, with `gaps`, the acts without a photo) */
async function loadWallEntries(gaps: boolean) {
  const [max, scenarios, rows] = await Promise.all([
    getIntensityMax(),
    prisma.intensityScenario.findMany({
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        name: true,
        acts: {
          orderBy: [{ level: "asc" }, { sortOrder: "asc" }],
          select: {
            id: true,
            name: true,
            level: true,
            actlets: {
              orderBy: { sortOrder: "asc" },
              select: { id: true, name: true, points: true, group: { select: { isRegion: true } } },
            },
          },
        },
      },
    }),
    prisma.contributionActMedia.findMany({
      select: {
        contributionActId: true,
        mediaItemId: true,
        isAnchor: true,
        actlets: { select: { actletId: true } },
        contributionAct: {
          select: {
            actId: true,
            contribution: { select: { personId: true } },
          },
        },
      },
      // The newest rated first — samples are the latest
      orderBy: [{ createdAt: "desc" }, { mediaItemId: "asc" }],
    }),
  ]);

  const acts: WallAct[] = scenarios.flatMap((s) =>
    s.acts.map((a) => ({ ...a, scenarioId: s.id })),
  );
  const entries = levelWallEntries(
    acts,
    rows.map((r) => ({
      actId: r.contributionAct.actId,
      contributionActId: r.contributionActId,
      mediaItemId: r.mediaItemId,
      personId: r.contributionAct.contribution.personId,
      actletIds: r.actlets.map((x) => x.actletId).sort(),
      isAnchor: r.isAnchor,
    })),
    gaps,
  );
  return { max, scenarios: scenarios.map((s) => ({ id: s.id, name: s.name })), entries };
}

export async function getIntensityLevelWall(): Promise<IntensityLevelWall> {
  const { max, scenarios, entries } = await loadWallEntries(true);
  const ids = [
    ...new Set(entries.flatMap((e) => e.shown.map((x) => x.mediaItemId))),
  ];
  const media = ids.length
    ? await prisma.mediaItem.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          variants: true,
          fileRef: true,
          focalX: true,
          focalY: true,
        },
      })
    : [];
  const thumbs: IntensityLevelWall["thumbs"] = {};
  for (const m of media) {
    const url = thumbOf(m.variants, m.fileRef);
    if (url) thumbs[m.id] = { url, focalX: m.focalX, focalY: m.focalY };
  }

  return { max, scenarios, entries, thumbs };
}

export type CompareCandidate = {
  key: string;
  name: string;
  scenarioName: string;
  level: number;
  photos: number;
};

/** What the compare stage can add: every entry rated, by scenario and level */
export async function getIntensityCompareCandidates(): Promise<CompareCandidate[]> {
  const { scenarios, entries } = await loadWallEntries(false);
  const scenarioName = new Map(scenarios.map((s) => [s.id, s.name]));
  return entries.map((e) => ({
    key: e.key,
    name: e.name,
    scenarioName: scenarioName.get(e.scenarioId) ?? "",
    level: e.level,
    photos: e.photos,
  }));
}

export type CompareColumn = {
  /** `actId:comboKey` */
  key: string;
  actId: string;
  actName: string;
  scenarioName: string;
  comboKey: string;
  name: string;
  actlets: { id: string; name: string; points: number; group?: { isRegion: boolean } | null }[];
  /** The act's level and what its actlets add */
  actLevel: number;
  step: number;
  level: number;
  /** Anchors first, then the rest newest first */
  photos: {
    mediaItemId: string;
    isAnchor: boolean;
    links: { contributionActId: string; mediaItemId: string }[];
    personIds: string[];
  }[];
};

export type CompareImage = {
  fitUrl: string;
  zoomUrl: string | null;
  thumbUrl: string;
  width: number;
  height: number;
  focalX: number | null;
  focalY: number | null;
};

export type IntensityCompare = {
  max: number;
  columns: CompareColumn[];
  images: Record<string, CompareImage>;
  /** `Name (ICG-ID)` by person id */
  people: Record<string, string>;
};

/**
 * The compare stage (2026-11-29): the bands named, each with all its photos —
 * anchors first. A key whose act or combination has no photo is left out.
 */
export async function getIntensityCompare(
  keys: { actId: string; comboKey: string; key: string }[],
): Promise<IntensityCompare> {
  const actIds = [...new Set(keys.map((k) => k.actId))];
  const [max, acts, rows] = await Promise.all([
    getIntensityMax(),
    prisma.intensityAct.findMany({
      where: { id: { in: actIds } },
      select: {
        id: true,
        name: true,
        level: true,
        scenario: { select: { name: true } },
        actlets: {
          orderBy: { sortOrder: "asc" },
          select: { id: true, name: true, points: true, group: { select: { isRegion: true } } },
        },
      },
    }),
    prisma.contributionActMedia.findMany({
      where: { contributionAct: { actId: { in: actIds } } },
      select: {
        contributionActId: true,
        mediaItemId: true,
        isAnchor: true,
        actlets: { select: { actletId: true } },
        contributionAct: {
          select: {
            actId: true,
            contribution: { select: { personId: true } },
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { mediaItemId: "asc" }],
    }),
  ]);

  const actById = new Map(acts.map((a) => [a.id, a]));
  const linksByAct = new Map<string, AtlasLink[]>();
  for (const r of rows) {
    const id = r.contributionAct.actId;
    linksByAct.set(id, [
      ...(linksByAct.get(id) ?? []),
      {
        contributionActId: r.contributionActId,
        mediaItemId: r.mediaItemId,
        personId: r.contributionAct.contribution.personId,
        actletIds: r.actlets.map((x) => x.actletId).sort(),
        isAnchor: r.isAnchor,
      },
    ]);
  }
  const bandsByAct = new Map(
    acts.map((a) => [a.id, atlasBands(a, a.actlets, linksByAct.get(a.id) ?? [])]),
  );

  const columns: CompareColumn[] = [];
  for (const k of keys) {
    const act = actById.get(k.actId);
    const band = bandsByAct.get(k.actId)?.find((b) => b.key === k.comboKey);
    if (!act || !band) continue;
    const ids = band.key ? band.key.split("+") : [];
    const tiles = [
      ...band.tiles.filter((t) => t.isAnchor),
      ...band.tiles.filter((t) => !t.isAnchor),
    ];
    columns.push({
      key: k.key,
      actId: act.id,
      actName: act.name,
      scenarioName: act.scenario.name,
      comboKey: band.key,
      name: band.name,
      actlets: act.actlets.filter((a) => ids.includes(a.id)),
      actLevel: act.level,
      step: band.level - act.level,
      level: band.level,
      photos: tiles.map((t) => ({
        mediaItemId: t.mediaItemId,
        isAnchor: t.isAnchor,
        links: t.links.map((l) => ({
          contributionActId: l.contributionActId,
          mediaItemId: t.mediaItemId,
        })),
        personIds: t.personIds,
      })),
    });
  }

  const mediaIds = [
    ...new Set(columns.flatMap((c) => c.photos.map((p) => p.mediaItemId))),
  ];
  const personIds = [
    ...new Set(columns.flatMap((c) => c.photos.flatMap((p) => p.personIds))),
  ];
  const [items, persons] = await Promise.all([
    getMediaGalleryItemsByIds(mediaIds),
    prisma.person.findMany({
      where: { id: { in: personIds } },
      select: {
        id: true,
        icgId: true,
        aliases: { where: { isCommon: true }, take: 1, select: { name: true } },
      },
    }),
  ]);

  const images: Record<string, CompareImage> = {};
  for (const it of items) {
    const u = it.urls;
    images[it.id] = {
      fitUrl: u.full_2400 ?? u.gallery_1600 ?? u.gallery_1024 ?? u.view_1200 ?? u.original,
      zoomUrl: u.master_4000,
      thumbUrl: u.gallery_512 ?? u.profile_256 ?? u.original,
      width: it.originalWidth,
      height: it.originalHeight,
      focalX: it.focalX,
      focalY: it.focalY,
    };
  }
  const people: Record<string, string> = {};
  for (const p of persons)
    people[p.id] = getDisplayName(p.aliases[0]?.name ?? null, p.icgId);

  return { max, columns, images, people };
}

/** A photo the act picker shows on hover (S4) — thumb and who is on it, `Name (ICG-ID)` */
export type ActAnchorPhoto = {
  mediaItemId: string;
  thumbUrl: string | null;
  focalX: number | null;
  focalY: number | null;
  /** The band's actlets, without the act — empty for the act alone */
  actletNames: string[];
  level: number;
  sample: boolean;
  people: string[];
};

/**
 * The act picker's hover preview (S4, 2026-12-04): the act's anchors across its
 * bands, by rising level — without any, up to three recent photos as samples.
 */
export async function getActAnchors(actId: string): Promise<ActAnchorPhoto[]> {
  const act = await prisma.intensityAct.findUnique({
    where: { id: actId },
    select: {
      name: true,
      level: true,
      actlets: { select: { id: true, name: true, points: true, group: { select: { isRegion: true } } } },
    },
  });
  if (!act) return [];
  const rows = await prisma.contributionActMedia.findMany({
    where: { contributionAct: { actId } },
    select: {
      contributionActId: true,
      mediaItemId: true,
      isAnchor: true,
      actlets: { select: { actletId: true } },
      contributionAct: { select: { contribution: { select: { personId: true } } } },
    },
    orderBy: [{ createdAt: "desc" }, { mediaItemId: "asc" }],
  });
  const picks = pickerAnchors(
    act,
    act.actlets,
    rows.map((r) => ({
      contributionActId: r.contributionActId,
      mediaItemId: r.mediaItemId,
      personId: r.contributionAct.contribution.personId,
      actletIds: r.actlets.map((x) => x.actletId).sort(),
      isAnchor: r.isAnchor,
    })),
  );
  if (!picks.length) return [];
  const [media, persons] = await Promise.all([
    prisma.mediaItem.findMany({
      where: { id: { in: picks.map((p) => p.mediaItemId) } },
      select: { id: true, variants: true, fileRef: true, focalX: true, focalY: true },
    }),
    prisma.person.findMany({
      where: { id: { in: [...new Set(picks.flatMap((p) => p.personIds))] } },
      select: { id: true, icgId: true, aliases: { where: { isCommon: true }, take: 1, select: { name: true } } },
    }),
  ]);
  const mediaById = new Map(media.map((m) => [m.id, m]));
  const nameOf = new Map(persons.map((p) => [p.id, `${p.aliases[0]?.name ?? p.icgId} (${p.icgId})`]));
  return picks.map((p) => {
    const m = mediaById.get(p.mediaItemId);
    return {
      mediaItemId: p.mediaItemId,
      thumbUrl: m ? thumbOf(m.variants, m.fileRef) : null,
      focalX: m?.focalX ?? null,
      focalY: m?.focalY ?? null,
      actletNames: p.actletNames,
      level: p.level,
      sample: p.sample,
      people: p.personIds.map((id) => nameOf.get(id) ?? id),
    };
  });
}
