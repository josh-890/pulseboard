import { prisma } from "@/lib/db";
import { PHOTO_WHERE } from "@/lib/media-role";
import { mergeContributionIntensityInTx } from "@/lib/services/intensity-service";
import type { Prisma, SessionStatus, SessionType } from "@/generated/prisma/client";
import { normalizeForSearch } from "@/lib/normalize";
import { cascadeDeleteSession, type TxClient } from "./cascade-helpers";
import { rebuildSetParticipantsFromContributions } from "./contribution-service";
import { CONFIDENCE_RANK } from "@/lib/constants/confidence";
import { LEAD_ROLE, ON_CAMERA_ROLE } from "./session-contributors";

const personSelect = {
  select: {
    id: true,
    icgId: true,
    aliases: { where: { isCommon: true }, take: 1 },
  },
} as const;

export type SessionSort =
  | "newest"
  | "date-desc"
  | "date-asc"
  | "name-asc"
  | "name-desc"
  | "media-desc"
  | "updated"
  | "contributors-desc"
  | "sets-desc";

export type SessionFilters = {
  q?: string;
  status?: SessionStatus | "all";
  type?: SessionType | "all";
  labelId?: string;
  projectId?: string;
  personId?: string;
  /** With personId: also sessions they only appear in (support) — leads only by default */
  personInclSupport?: boolean;
  dateFrom?: Date;
  dateTo?: Date;
  createdFrom?: Date;
  createdTo?: Date;
  sort?: SessionSort;
  /** Restrict to these ids — the tag filter's matches (ADR-0033) */
  ids?: string[];
};

export async function getSessions(filters: SessionFilters = {}) {
  const { q, status, type, labelId, projectId } = filters;

  const where: Prisma.SessionWhereInput = {};

  if (status && status !== "all") {
    where.status = status;
  }

  if (type && type !== "all") {
    where.type = type;
  }

  if (q) {
    where.name = { contains: q, mode: "insensitive" };
  }

  if (labelId) {
    where.labelId = labelId;
  }

  if (projectId) {
    where.projectId = projectId;
  }

  return prisma.session.findMany({
    where,
    include: {
      project: { select: { id: true, name: true } },
      label: { select: { id: true, name: true } },
      person: personSelect,
      contributions: {
        include: {
          person: {
            include: {
              aliases: { where: { isCommon: true }, take: 1 },
            },
          },
          roleDefinition: { include: { group: true } },
        },
      },
      setSessionLinks: {
        select: { set: { select: { type: true } } },
      },
      _count: {
        select: {
          mediaItems: { where: PHOTO_WHERE },
          setSessionLinks: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

function getSessionOrderBy(sort?: SessionSort): Prisma.SessionOrderByWithRelationInput[] {
  switch (sort) {
    case "date-desc":
      return [{ date: { sort: "desc", nulls: "last" } }];
    case "date-asc":
      return [{ date: { sort: "asc", nulls: "last" } }];
    case "name-asc":
      return [{ name: "asc" }];
    case "name-desc":
      return [{ name: "desc" }];
    case "media-desc":
      return [{ mediaItems: { _count: "desc" } }];
    case "updated":
      return [{ updatedAt: "desc" }];
    case "contributors-desc":
      return [{ contributions: { _count: "desc" } }];
    case "sets-desc":
      return [{ setSessionLinks: { _count: "desc" } }];
    case "newest":
    default:
      return [{ createdAt: "desc" }];
  }
}

export type PaginatedSessions = {
  items: Awaited<ReturnType<typeof getSessions>>;
  nextCursor: string | null;
  totalCount: number;
};

/** The /sessions list's filters as a where clause — the list and the rating queue share it */
export function buildSessionWhere(filters: Omit<SessionFilters, "sort">): Prisma.SessionWhereInput {
  const { q, status, type, labelId, projectId, personId, dateFrom, dateTo, createdFrom, createdTo } = filters;

  const where: Prisma.SessionWhereInput = {};

  if (filters.ids) where.id = { in: filters.ids };

  if (status && status !== "all") {
    where.status = status;
  }

  if (type && type !== "all") {
    where.type = type;
  }

  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { location: { contains: q, mode: "insensitive" } },
      { notes: { contains: q, mode: "insensitive" } },
    ];
  }

  if (labelId) {
    where.labelId = labelId;
  }

  if (projectId) {
    where.projectId = projectId;
  }

  if (personId) {
    where.contributions = { some: { personId, roleDefinition: filters.personInclSupport ? ON_CAMERA_ROLE : LEAD_ROLE } };
  }

  if (dateFrom || dateTo) {
    where.date = {
      ...(dateFrom ? { gte: dateFrom } : {}),
      ...(dateTo ? { lte: dateTo } : {}),
    };
  }

  if (createdFrom || createdTo) {
    where.createdAt = {
      ...(createdFrom ? { gte: createdFrom } : {}),
      ...(createdTo ? { lte: createdTo } : {}),
    };
  }

  return where;
}

export async function getSessionsPaginated(
  filters: SessionFilters = {},
  cursor?: string,
  limit = 50,
): Promise<PaginatedSessions> {
  const { sort } = filters;

  const where = buildSessionWhere(filters);

  const orderBy = getSessionOrderBy(sort);

  const [totalCount, sessions] = await Promise.all([
    prisma.session.count({ where }),
    prisma.session.findMany({
      where,
      include: {
        project: { select: { id: true, name: true } },
        label: { select: { id: true, name: true } },
        person: personSelect,
        contributions: {
          include: {
            person: {
              include: {
                aliases: { where: { isCommon: true }, take: 1 },
              },
            },
            roleDefinition: { include: { group: true } },
          },
        },
        setSessionLinks: {
          select: { set: { select: { type: true } } },
        },
        _count: {
          select: {
            mediaItems: { where: PHOTO_WHERE },
            setSessionLinks: true,
          },
        },
      },
      orderBy,
      take: limit + 1,
      skip: cursor ? parseInt(cursor, 10) : 0,
    }),
  ]);

  const offset = cursor ? parseInt(cursor, 10) : 0;
  const hasMore = sessions.length > limit;
  const items = hasMore ? sessions.slice(0, limit) : sessions;
  const nextCursor = hasMore ? String(offset + limit) : null;

  return { items, nextCursor, totalCount };
}

export async function getSessionById(id: string) {
  return prisma.session.findUnique({
    where: { id },
    include: {
      project: { select: { id: true, name: true } },
      label: { select: { id: true, name: true, logoKey: true, markFont: true, markColor: true } },
      person: personSelect,
      contributions: {
        include: {
          person: {
            include: {
              aliases: { where: { isCommon: true }, take: 1 },
              // Eras + scalar deltas for the appearance-at-shoot snapshot
              // (ADR-0004). Loaded per-contribution-person; the participant
              // card folds them with `asOf` derived from the linked Era.
              eras: {
                include: {
                  scalarDeltas: {
                    include: { attributeDefinition: { include: { group: true } } },
                  },
                },
              },
            },
          },
          roleDefinition: { include: { group: true } },
          era: { select: { id: true, label: true, date: true, isBaseline: true } },
        },
      },
      setSessionLinks: {
        include: {
          set: {
            select: {
              id: true,
              title: true,
              type: true,
              releaseDate: true,
              releaseDatePrecision: true,
              coverMediaItemId: true,
              createdAt: true,
              channel: {
                select: {
                  id: true,
                  name: true,
                  labelMaps: { include: { label: { select: { id: true, name: true } } } },
                },
              },
            },
          },
        },
        orderBy: { isPrimary: "desc" },
      },
      _count: {
        select: {
          mediaItems: { where: PHOTO_WHERE },
        },
      },
    },
  });
}

/** Production sessions — the reference session each person has is not a shoot */
export async function countSessions(): Promise<number> {
  return prisma.session.count({ where: { type: "PRODUCTION" } });
}

export type SessionFacetCounts = {
  status: Record<string, number>;
  labelId: Record<string, number>;
  projectId: Record<string, number>;
};

export async function getSessionFacetCounts(filters: Omit<SessionFilters, "sort">): Promise<SessionFacetCounts> {
  // Base where: type always PRODUCTION, includes q/person/date filters but NOT the three facets
  function baseWhere(overrides: Partial<Pick<SessionFilters, "status" | "labelId" | "projectId">> = {}): Prisma.SessionWhereInput {
    const w: Prisma.SessionWhereInput = { type: "PRODUCTION" };
    if (filters.ids) w.id = { in: filters.ids };
    const merged = { ...filters, ...overrides };
    if (merged.status && merged.status !== "all") w.status = merged.status;
    if (merged.labelId) w.labelId = merged.labelId;
    if (merged.projectId) w.projectId = merged.projectId;
    if (filters.q) {
      w.OR = [
        { name: { contains: filters.q, mode: "insensitive" } },
        { description: { contains: filters.q, mode: "insensitive" } },
        { location: { contains: filters.q, mode: "insensitive" } },
        { notes: { contains: filters.q, mode: "insensitive" } },
      ];
    }
    if (filters.personId) {
      w.contributions = {
        some: { personId: filters.personId, roleDefinition: filters.personInclSupport ? ON_CAMERA_ROLE : LEAD_ROLE },
      };
    }
    if (filters.dateFrom || filters.dateTo) {
      w.date = {
        ...(filters.dateFrom ? { gte: filters.dateFrom } : {}),
        ...(filters.dateTo ? { lte: filters.dateTo } : {}),
      };
    }
    if (filters.createdFrom || filters.createdTo) {
      w.createdAt = {
        ...(filters.createdFrom ? { gte: filters.createdFrom } : {}),
        ...(filters.createdTo ? { lte: filters.createdTo } : {}),
      };
    }
    return w;
  }

  const [statusGroups, labelGroups, projectGroups] = await Promise.all([
    prisma.session.groupBy({ by: ["status"], where: baseWhere({ status: undefined }), _count: { _all: true } }),
    prisma.session.groupBy({ by: ["labelId"], where: baseWhere({ labelId: undefined }), _count: { _all: true } }),
    prisma.session.groupBy({ by: ["projectId"], where: baseWhere({ projectId: undefined }), _count: { _all: true } }),
  ]);

  return {
    status: Object.fromEntries(statusGroups.map((r) => [r.status, r._count._all])),
    labelId: Object.fromEntries(labelGroups.filter((r) => r.labelId).map((r) => [r.labelId!, r._count._all])),
    projectId: Object.fromEntries(projectGroups.filter((r) => r.projectId).map((r) => [r.projectId!, r._count._all])),
  };
}

/** Returns the set IDs of all sets linked to a session (for cache invalidation). */
export async function getLinkedSetIds(sessionId: string): Promise<string[]> {
  const links = await prisma.setSession.findMany({
    where: { sessionId },
    select: { setId: true },
  });
  return links.map((l) => l.setId);
}

export async function createSessionRecord(data: {
  name: string;
  projectId?: string;
  labelId?: string;
  description?: string;
  location?: string;
  status?: "DRAFT" | "CONFIRMED";
  notes?: string;
  date?: string;
  datePrecision?: string;
}) {
  return prisma.session.create({
    data: {
      name: data.name,
      nameNorm: normalizeForSearch(data.name),
      projectId: data.projectId || undefined,
      labelId: data.labelId || undefined,
      description: data.description,
      location: data.location,
      status: (data.status as SessionStatus) ?? "DRAFT",
      notes: data.notes,
      date: data.date ? new Date(data.date) : undefined,
      datePrecision: (data.datePrecision as "UNKNOWN" | "YEAR" | "MONTH" | "DAY") ?? "UNKNOWN",
    },
  });
}

export async function updateSessionRecord(
  id: string,
  data: {
    name?: string;
    projectId?: string | null;
    labelId?: string | null;
    description?: string | null;
    location?: string | null;
    status?: string;
    notes?: string | null;
    date?: string | null;
    datePrecision?: string;
    dateIsConfirmed?: boolean;
  },
) {
  return prisma.$transaction(async (tx) => {
    // Guard: prevent editing reference sessions (inside tx to avoid TOCTOU)
    const existing = await tx.session.findFirst({ where: { id }, select: { type: true } });
    if (existing?.type === "REFERENCE") {
      throw new Error("Cannot edit a reference session");
    }

    return tx.session.update({
      where: { id },
      data: {
        name: data.name,
        nameNorm: data.name ? normalizeForSearch(data.name) : undefined,
        projectId: data.projectId,
        labelId: data.labelId,
        description: data.description,
        location: data.location,
        status: data.status ? (data.status as SessionStatus) : undefined,
        notes: data.notes,
        date: data.date ? new Date(data.date) : data.date === null ? null : undefined,
        datePrecision: (data.datePrecision as "UNKNOWN" | "YEAR" | "MONTH" | "DAY") ?? undefined,
        dateIsConfirmed: data.dateIsConfirmed,
      },
    });
  });
}

export async function deleteSessionRecord(id: string) {
  return prisma.$transaction(async (tx) => {
    // Guard: prevent manual deletion of REFERENCE sessions (inside tx to avoid TOCTOU)
    const session = await tx.session.findFirst({ where: { id }, select: { type: true } });
    if (session?.type === "REFERENCE") {
      throw new Error("Reference sessions can only be deleted by deleting the associated person");
    }

    await cascadeDeleteSession(tx, id);
  });
}

export async function mergeSessionsInTx(tx: TxClient, survivingId: string, absorbedId: string) {
  // Guard: reference sessions cannot be merged
  const [surviving, absorbed] = await Promise.all([
    tx.session.findFirst({ where: { id: survivingId }, select: { type: true } }),
    tx.session.findFirst({ where: { id: absorbedId }, select: { type: true } }),
  ]);
  if (surviving?.type === "REFERENCE" || absorbed?.type === "REFERENCE") {
    throw new Error("Reference sessions cannot be merged");
  }

  // 1. Reassign MediaItems from absorbed → surviving
  await tx.mediaItem.updateMany({
    where: { sessionId: absorbedId },
    data: { sessionId: survivingId },
  });

  // 2. Merge SessionContributions (upsert to avoid dupes)
  const absorbedContributions = await tx.sessionContribution.findMany({
    where: { sessionId: absorbedId },
  });
  /** absorbed contribution → the surviving one it was merged into (not re-pointed) */
  const mergedInto = new Map<string, string>();
  for (const c of absorbedContributions) {
    const existing = await tx.sessionContribution.findUnique({
      where: {
        sessionId_personId_roleDefinitionId: {
          sessionId: survivingId,
          personId: c.personId,
          roleDefinitionId: c.roleDefinitionId,
        },
      },
    });
    if (existing) {
      mergedInto.set(c.id, existing.id);
      // Intensity (ADR-0036): acts and extras the surviving one lacks come over
      await mergeContributionIntensityInTx(tx, c.id, existing.id);
      // Keep higher confidence from absorbed contribution
      const absorbedRank = CONFIDENCE_RANK[c.confidence];
      const existingRank = CONFIDENCE_RANK[existing.confidence];
      if (absorbedRank > existingRank) {
        await tx.sessionContribution.update({
          where: { id: existing.id },
          data: {
            confidence: c.confidence,
            confidenceSource: c.confidenceSource,
            confirmedAt: c.confirmedAt,
          },
        });
      }
    } else {
      // Move the contribution to the surviving session as it is — re-pointed,
      // not re-created, so everything hanging off it comes along:
      // intensity acts and extras, its Era and resolved alias
      await tx.sessionContribution.update({ where: { id: c.id }, data: { sessionId: survivingId } });
    }
  }

  // 2b. The spheres model (ADR-0036 round 6) hangs its photo acts and men on camera on the SESSION: they would go
  // with the absorbed session's delete (2026-12-14 fix). The acts move; the people in them follow their
  // contribution; a man at a position the surviving session lacks comes over, one at a position it has is the
  // same man (a merge joins one shoot) — his note and relation only fill gaps.
  await moveSphereDataInTx(tx, survivingId, absorbedId, mergedInto);

  // 3. Reassign SetSession rows: absorbed → surviving
  const absorbedSetLinks = await tx.setSession.findMany({
    where: { sessionId: absorbedId },
  });
  for (const link of absorbedSetLinks) {
    const existing = await tx.setSession.findUnique({
      where: { setId_sessionId: { setId: link.setId, sessionId: survivingId } },
    });
    if (existing) {
      // Set is already linked to surviving — just delete the absorbed row
      await tx.setSession.delete({
        where: { setId_sessionId: { setId: link.setId, sessionId: absorbedId } },
      });
    } else {
      // Move the link: delete old + create new (can't update composite PK)
      await tx.setSession.delete({
        where: { setId_sessionId: { setId: link.setId, sessionId: absorbedId } },
      });
      await tx.setSession.create({
        data: {
          setId: link.setId,
          sessionId: survivingId,
          isPrimary: link.isPrimary,
        },
      });
    }
  }

  // 4. Hard-delete remaining absorbed contributions
  await tx.sessionContribution.deleteMany({ where: { sessionId: absorbedId } });

  // 4b. Delete session tags (no Prisma model — use executeRaw)
  await tx.$executeRaw`DELETE FROM session_tag WHERE "sessionId" = ${absorbedId}`;

  // 5. Delete absorbed session
  await tx.session.delete({
    where: { id: absorbedId },
  });

  // 6. Rebuild SetParticipant cache + collect all linked set IDs
  const survivingSetLinks = await tx.setSession.findMany({
    where: { sessionId: survivingId },
    select: { setId: true },
  });
  for (const link of survivingSetLinks) {
    await rebuildSetParticipantsFromContributions(tx, link.setId);
  }
  const affectedSetIds = survivingSetLinks.map((l) => l.setId);

  // 7. Reconcile session date — production date must not be later than earliest linked set release date
  const survivingSession = await tx.session.findFirst({
    where: { id: survivingId },
    select: { date: true, datePrecision: true, dateIsConfirmed: true },
  });
  if (survivingSession && !survivingSession.dateIsConfirmed && affectedSetIds.length > 0) {
    const linkedSets = await tx.set.findMany({
      where: { id: { in: affectedSetIds }, releaseDate: { not: null } },
      select: { releaseDate: true, releaseDatePrecision: true },
      orderBy: { releaseDate: "asc" },
    });
    if (linkedSets.length > 0) {
      const earliest = linkedSets[0]!;
      const sessionDate = survivingSession.date;
      // Update if session has no date, or its date is strictly after the earliest release date
      if (!sessionDate || sessionDate > earliest.releaseDate!) {
        await tx.session.update({
          where: { id: survivingId },
          data: {
            date: earliest.releaseDate,
            datePrecision: (earliest.releaseDatePrecision as "UNKNOWN" | "YEAR" | "MONTH" | "DAY") ?? "UNKNOWN",
          },
        });
      }
    }
  }

  return { affectedSetIds };
}

/** Step 2b of a session merge: the absorbed session's photo acts and men on camera move to the surviving one */
export async function moveSphereDataInTx(tx: TxClient, survivingId: string, absorbedId: string, mergedInto: Map<string, string>) {
  for (const [fromId, toId] of mergedInto) {
    // a composite key — options follow by ON UPDATE CASCADE
    await tx.$executeRaw`UPDATE "PhotoActParticipant" SET "contributionId" = ${toId} WHERE "contributionId" = ${fromId}`;
    await tx.photoActFill.updateMany({ where: { contributionId: fromId }, data: { contributionId: toId } });
    await tx.photoActContact.updateMany({ where: { actorContributionId: fromId }, data: { actorContributionId: toId } });
    await tx.photoActContact.updateMany({ where: { targetContributionId: fromId }, data: { targetContributionId: toId } });
  }
  await tx.photoAct.updateMany({ where: { sessionId: absorbedId }, data: { sessionId: survivingId } });
  await moveSceneDataInTx(tx, survivingId, absorbedId, mergedInto);
  const [here, there] = await Promise.all([
    tx.sessionMan.findMany({ where: { sessionId: survivingId } }),
    tx.sessionMan.findMany({ where: { sessionId: absorbedId } }),
  ]);
  for (const m of there) {
    const same = here.find((h) => h.position === m.position);
    if (!same) await tx.sessionMan.update({ where: { id: m.id }, data: { sessionId: survivingId } });
    else if ((!same.note && m.note) || (!same.relationExtraId && m.relationExtraId)) {
      await tx.sessionMan.update({ where: { id: same.id }, data: { note: same.note ?? m.note, relationExtraId: same.relationExtraId ?? m.relationExtraId } });
    }
  }
}

/**
 * The scene description in a session merge (S2a, 2026-12-14, decided with the user): the descriptions travel with their
 * photos; the absorbed session's own Szenen (2, 3 …) come along renumbered after the surviving ones; its Szene 1 joins
 * the surviving Szene 1 — its sentences without a photo, moods and played roles the survivor lacks; its photos fall to
 * Szene 1. People follow their contribution.
 */
async function moveSceneDataInTx(tx: TxClient, survivingId: string, absorbedId: string, mergedInto: Map<string, string>) {
  for (const [fromId, toId] of mergedInto) {
    await tx.sceneAbsent.updateMany({ where: { contributionId: fromId }, data: { contributionId: toId } });
    await tx.scenePlayed.updateMany({ where: { aContributionId: fromId }, data: { aContributionId: toId } });
    await tx.scenePlayed.updateMany({ where: { bContributionId: fromId }, data: { bContributionId: toId } });
    await tx.$executeRaw`UPDATE "SceneMood" SET "contributionId" = ${toId} WHERE "contributionId" = ${fromId}`;
    await tx.descriptionPerson.updateMany({ where: { contributionId: fromId }, data: { contributionId: toId } });
    await tx.descriptionSentence.updateMany({ where: { fromContributionId: fromId }, data: { fromContributionId: toId } });
    await tx.descriptionSentence.updateMany({ where: { toContributionId: fromId }, data: { toContributionId: toId } });
    await tx.photoDescription.updateMany({ where: { focusContributionId: fromId }, data: { focusContributionId: toId } });
  }
  await tx.photoDescription.updateMany({ where: { sessionId: absorbedId }, data: { sessionId: survivingId } });
  const [mine, theirs, absorbed] = await Promise.all([
    tx.sessionScene.findMany({ where: { sessionId: survivingId }, include: { description: { select: { id: true } }, moods: true, played: true } }),
    tx.sessionScene.findMany({ where: { sessionId: absorbedId }, orderBy: { number: "asc" }, include: { description: { select: { id: true } }, moods: true, played: true } }),
    tx.session.findUniqueOrThrow({ where: { id: absorbedId }, select: { scenePublicId: true } }),
  ]);
  let next = Math.max(1, ...mine.map((x) => x.number)) + 1;
  const myFirst = mine.find((x) => x.number === 1);
  for (const sc of theirs) {
    if (sc.number !== 1 || !myFirst) {
      await tx.sessionScene.update({ where: { id: sc.id }, data: { sessionId: survivingId, number: sc.number === 1 ? 1 : next++ } });
      continue;
    }
    // Szene 1 joins Szene 1
    if (sc.description) {
      if (myFirst.description) {
        await tx.descriptionSentence.updateMany({ where: { descriptionId: sc.description.id }, data: { descriptionId: myFirst.description.id } });
        await tx.photoDescription.delete({ where: { id: sc.description.id } });
      } else {
        await tx.photoDescription.update({ where: { id: sc.description.id }, data: { sceneId: myFirst.id } });
      }
    }
    for (const m of sc.moods) if (!myFirst.moods.some((x) => x.contributionId === m.contributionId)) await tx.sceneMood.create({ data: { sceneId: myFirst.id, contributionId: m.contributionId, moodId: m.moodId } });
    await tx.scenePlayed.updateMany({ where: { sceneId: sc.id }, data: { sceneId: myFirst.id } });
    await tx.sceneAssignment.deleteMany({ where: { sceneId: sc.id } });
    await tx.sessionScene.delete({ where: { id: sc.id } });
  }
  if (absorbed.scenePublicId) {
    await tx.session.updateMany({ where: { id: survivingId, scenePublicId: null }, data: { scenePublicId: absorbed.scenePublicId } });
  }
}

export async function mergeSessionsRecord(survivingId: string, absorbedId: string) {
  const out = await prisma.$transaction((tx) => mergeSessionsInTx(tx, survivingId, absorbedId));
  // the moved acts' values: relations and men may differ in the surviving session
  const { recomputeSphereValues } = await import("@/lib/services/photo-act-value-service");
  await recomputeSphereValues([survivingId]);
  return out;
}

export async function linkSessionToSet(
  setId: string,
  sessionId: string,
  isPrimary = false,
) {
  return prisma.$transaction(async (tx) => {
    const link = await tx.setSession.create({
      data: { setId, sessionId, isPrimary },
    });

    // Rebuild SetParticipant cache from contributions (new session may add participants)
    await rebuildSetParticipantsFromContributions(tx, setId);

    return link;
  });
}

export async function unlinkSessionFromSet(setId: string, sessionId: string) {
  // Prevent removing the last/primary link
  const link = await prisma.setSession.findUnique({
    where: { setId_sessionId: { setId, sessionId } },
  });
  if (!link) throw new Error("Link not found");
  if (link.isPrimary) throw new Error("Cannot remove the primary session link");

  const count = await prisma.setSession.count({ where: { setId } });
  if (count <= 1) throw new Error("Cannot remove the last session link");

  return prisma.setSession.delete({
    where: { setId_sessionId: { setId, sessionId } },
  });
}

export async function searchSessions(q: string) {
  if (!q.trim()) return [];
  return prisma.session.findMany({
    where: {
      name: { contains: q.trim(), mode: "insensitive" },
      type: { not: "REFERENCE" as SessionType },
    },
    select: {
      id: true,
      name: true,
      status: true,
      date: true,
      datePrecision: true,
      _count: {
        select: {
          mediaItems: { where: PHOTO_WHERE },
          contributions: true,
          setSessionLinks: true,
        },
      },
    },
    take: 20,
    orderBy: { createdAt: "desc" },
  });
}

export async function getPersonReferenceSession(personId: string) {
  return prisma.session.findFirst({
    where: { personId },
    include: {
      _count: {
        select: { mediaItems: { where: PHOTO_WHERE } },
      },
    },
  });
}
