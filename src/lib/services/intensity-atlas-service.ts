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
};

/** The acts with evidence photos, per scenario, highest first — with counts and a few recent thumbs */
export async function getIntensityAtlasIndex(): Promise<IntensityAtlasIndex> {
  const [max, scenarios, links] = await Promise.all([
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
        select: { id: true, name: true, points: true },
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
export async function getIntensityLevelWall(): Promise<IntensityLevelWall> {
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
              select: { id: true, name: true, points: true },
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
    true,
  );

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

  return {
    max,
    scenarios: scenarios.map((s) => ({ id: s.id, name: s.name })),
    entries,
    thumbs,
  };
}
