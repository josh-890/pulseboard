import { clampGrade, DETAILS_SIZES, EXPOSURE_GRADES, parseAnchors, parseMatrix, presentationPoints, type Presentation } from "@/lib/intensity-presentation";
import { recomputeSphereValues, recomputeSphereValuesOfPerson } from "@/lib/services/photo-act-value-service";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { actletBonus, menRelationCandidates, overridesFor, relationPoints, sessionExtraIds, signPoints, suggestScenarioIds } from "@/lib/intensity";
import { summarizePersonIntensity } from "@/lib/intensity-person";
import { LEAD_ROLE } from "@/lib/services/session-contributors";
import { getIntensityMax } from "@/lib/services/intensity-catalog-service";
import { buildPhotoUrls } from "@/lib/media-url";
import type { PhotoVariants } from "@/lib/types";

// Intensity on sessions (ADR-0036, slice 2): per on-camera contribution, the
// extras set for the person in that session and the acts ticked, each act with
// its departures from those extras. Values are computed from these on read.

type TxClient = Prisma.TransactionClient;

/** The on-camera contributions of a session with their intensity, and the scenarios their cast suggests */
/** How many men are on camera in a session (2026-12-01) — null: not said */
export async function setSessionMenOnCamera(sessionId: string, men: number | null) {
  if (men !== null && (!Number.isInteger(men) || men < 0 || men > 99)) throw new Error("Men on camera is a whole number from 0.");
  await prisma.$transaction([
    prisma.session.update({ where: { id: sessionId }, data: { menOnCamera: men } }),
    // Fewer men: the ones beyond go with their note (2026-12-03)
    prisma.sessionMan.deleteMany({ where: { sessionId, position: { gt: men ?? 0 } } }),
  ]);
}

/**
 * The relations among these people that count in intensity (2026-12-03): from
 * the Connections, whose role is worth a Relation extra — both ways. Person id
 * → the others with the extra.
 */
export async function relationsAmong(personIds: string[]): Promise<Map<string, { personId: string; extraId: string; role: string }[]>> {
  const out = new Map<string, { personId: string; extraId: string; role: string }[]>();
  if (personIds.length < 2) return out;
  const rows = await prisma.personRelationship.findMany({
    where: { personId: { in: personIds }, toPersonId: { in: personIds }, role: { intensityExtraId: { not: null } } },
    select: { personId: true, toPersonId: true, role: { select: { intensityExtraId: true, name: true, inverseName: true } } },
  });
  // The role named both ways where it has two sides ("Parent / Child") — which side is whose is not for intensity to say
  const add = (a: string, b: string, extraId: string, role: string) => {
    const list = out.get(a) ?? [];
    if (!list.some((x) => x.personId === b && x.extraId === extraId)) list.push({ personId: b, extraId, role });
    out.set(a, list);
  };
  for (const r of rows) {
    if (!r.toPersonId || !r.role.intensityExtraId || r.toPersonId === r.personId) continue;
    const role = r.role.name === r.role.inverseName ? r.role.name : `${r.role.name} / ${r.role.inverseName}`;
    add(r.personId, r.toPersonId, r.role.intensityExtraId, role);
    add(r.toPersonId, r.personId, r.role.intensityExtraId, role);
  }
  return out;
}

/** A man on camera (2026-12-03): a note to tell him apart and his relation — an extra of the Relation group */
export type SessionManInfo = { position: number; note: string | null; relationExtraId: string | null };

export async function setSessionMan(sessionId: string, position: number, data: { note?: string | null; relationExtraId?: string | null }) {
  const session = await prisma.session.findUniqueOrThrow({ where: { id: sessionId }, select: { menOnCamera: true } });
  if (!Number.isInteger(position) || position < 1 || position > (session.menOnCamera ?? 0)) throw new Error("Count the man on camera first.");
  if (data.relationExtraId) {
    const extra = await prisma.intensityExtra.findUnique({ where: { id: data.relationExtraId }, select: { group: { select: { name: true } } } });
    if (extra?.group?.name !== "Relation") throw new Error("A man's relation is an extra of the Relation group.");
  }
  const note = data.note === undefined ? undefined : data.note?.trim().slice(0, 60) || null;
  await prisma.sessionMan.upsert({
    where: { sessionId_position: { sessionId, position } },
    create: { sessionId, position, note: note ?? null, relationExtraId: data.relationExtraId ?? null },
    update: { ...(note !== undefined && { note }), ...(data.relationExtraId !== undefined && { relationExtraId: data.relationExtraId }) },
  });
  if (data.relationExtraId !== undefined) await recomputeSphereValues([sessionId]);
}

/** The sessions of these contributions — for the value cache */
async function sessionsOfContributions(contributionIds: string[]): Promise<string[]> {
  const rows = await prisma.sessionContribution.findMany({ where: { id: { in: contributionIds } }, select: { sessionId: true } });
  return [...new Set(rows.map((r) => r.sessionId))];
}

export async function getSessionIntensity(sessionId: string) {
  const contributions = await prisma.sessionContribution.findMany({
    where: { sessionId, roleDefinition: LEAD_ROLE },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      roleDefinition: { select: { name: true } },
      session: {
        select: {
          menOnCamera: true,
          men: { orderBy: { position: "asc" }, select: { position: true, note: true, relationExtraId: true } },
        },
      },
      person: {
        select: {
          id: true,
          icgId: true,
          sexAtBirth: true,
          aliases: { where: { isCommon: true }, take: 1, select: { name: true } },
          intensityStandingExtras: { select: { extraId: true } },
        },
      },
      intensityExtras: { select: { extraId: true } },
      standingExtrasOff: { select: { extraId: true } },
      intensitySigns: { select: { mediaItemId: true, signId: true } },
      intensityActs: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          actId: true,
          notes: true,
          extras: { select: { extraId: true, mode: true } },
          media: { orderBy: { createdAt: "asc" }, select: { mediaItemId: true, men: true, exposure: true, details: true, actlets: { select: { actletId: true } } } },
          actlets: { select: { actletId: true } },
        },
      },
    },
  });
  const related = await relationsAmong(contributions.map((c) => c.person.id));

  return contributions.map((c) => {
    const others = new Map(
      contributions.filter((o) => o.person.id !== c.person.id).map((o) => [o.person.id, o.person.sexAtBirth]),
    );
    return {
      id: c.id,
      roleName: c.roleDefinition.name,
      person: {
        id: c.person.id,
        icgId: c.person.icgId,
        name: c.person.aliases[0]?.name ?? c.person.icgId ?? c.person.id,
        sexAtBirth: c.person.sexAtBirth,
      },
      suggestedScenarioIds: suggestScenarioIds(c.person.sexAtBirth, [...others.values()], c.session.menOnCamera ?? 0),
      // Men on camera in the session (2026-12-01) — not recorded as people; null: not said
      menOnCamera: c.session.menOnCamera,
      // Each man told apart (2026-12-03): note and relation
      men: c.session.men as SessionManInfo[],
      // Her relations to the other women here, from the Connections (2026-12-03) — what each is worth
      related: related.get(c.person.id) ?? [],
      extraIds: c.intensityExtras.map((e) => e.extraId),
      // The person's standing extras (2026-11-30): inherited here unless switched off
      standing: c.person.intensityStandingExtras.map((e) => ({ extraId: e.extraId, off: c.standingExtrasOff.some((o) => o.extraId === e.extraId) })),
      // Signs marked on photos for this person (2026-11-30): photo id → sign ids
      signs: c.intensitySigns.reduce<Record<string, string[]>>((acc, x) => ({ ...acc, [x.mediaItemId]: [...(acc[x.mediaItemId] ?? []), x.signId] }), {}),
      acts: c.intensityActs.map((a) => ({
        id: a.id,
        actId: a.actId,
        notes: a.notes,
        overrides: a.extras,
        mediaIds: a.media.map((m) => m.mediaItemId),
        // Actlets (2026-11-29): ticked on the act, and marked per evidence photo
        actletIds: a.actlets.map((t) => t.actletId),
        marks: Object.fromEntries(a.media.filter((m) => m.actlets.length).map((m) => [m.mediaItemId, m.actlets.map((x) => x.actletId)])),
        // The men named per photo (2026-12-03) — absent: all of the session's
        men: Object.fromEntries(a.media.filter((m) => m.men.length).map((m) => [m.mediaItemId, m.men])) as Record<string, number[]>,
        // Presentation per photo (2026-12-04): Exposure grade and Details size, where said
        shown: Object.fromEntries(
          a.media.filter((m) => m.exposure !== null || m.details !== null).map((m) => [m.mediaItemId, { exposure: m.exposure, details: m.details }]),
        ) as Record<string, Presentation>,
      })),
    };
  });
}

export type SessionIntensity = Awaited<ReturnType<typeof getSessionIntensity>>;

/**
 * A set's intensity (2026-10-24): its sessions' — a set is a release of what
 * was shot — with each session's people and acts, and the acts it does not
 * show. Derived from the photos (2026-12-02): an act linked to photos of which
 * none is in this set is not in it; one linked to no photo counts everywhere.
 */
export async function getSetIntensity(setId: string) {
  const links = await prisma.setSession.findMany({
    where: { setId },
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
    select: {
      session: { select: { id: true, name: true, date: true, datePrecision: true, _count: { select: { setSessionLinks: true } } } },
    },
  });
  const [sessions, evidence] = await Promise.all([
    Promise.all(
      links.map(async ({ session }) => ({
        id: session.id,
        name: session.name,
        date: session.date,
        datePrecision: session.datePrecision,
        shared: session._count.setSessionLinks > 1,
        contributions: await getSessionIntensity(session.id),
      })),
    ),
    prisma.contributionActMedia.findMany({
      where: { mediaItem: { setMediaItems: { some: { setId } } } },
      distinct: ["contributionActId"],
      select: { contributionActId: true },
    }),
  ]);
  const inSet = new Set(evidence.map((e) => e.contributionActId));
  return {
    sessions,
    /** Ticked acts with photos, none of them in this set */
    notInSet: sessions.flatMap((s) => s.contributions.flatMap((c) => c.acts.filter((a) => a.id && a.mediaIds.length > 0 && !inSet.has(a.id)).map((a) => a.id!))),
  };
}

export type SetIntensity = Awaited<ReturnType<typeof getSetIntensity>>;

/** At most one extra per group; returns the extras, all known */
async function checkExtras(tx: TxClient, extraIds: string[]) {
  const unique = [...new Set(extraIds)];
  const extras = await tx.intensityExtra.findMany({ where: { id: { in: unique } }, select: { id: true, groupId: true } });
  if (extras.length !== unique.length) throw new Error("Unknown extra.");
  const groups = extras.map((e) => e.groupId).filter((g): g is string => g !== null);
  if (new Set(groups).size !== groups.length) throw new Error("Only one extra per group.");
  return unique;
}

/** Sets the extras for a person in a session — every act there inherits them */
export async function setContributionExtras(contributionId: string, extraIds: string[]) {
  await prisma.$transaction(async (tx) => {
    const ids = await checkExtras(tx, extraIds);
    await tx.contributionExtra.deleteMany({ where: { contributionId } });
    if (ids.length) await tx.contributionExtra.createMany({ data: ids.map((extraId) => ({ contributionId, extraId })) });
  });
  await recomputeSphereValues(await sessionsOfContributions([contributionId]));
}

/** Sets the extras of several people in a session at once — each their own list */
export async function setContributionsExtras(entries: { contributionId: string; extraIds: string[] }[]) {
  await prisma.$transaction(async (tx) => {
    for (const { contributionId, extraIds } of entries) {
      const ids = await checkExtras(tx, extraIds);
      await tx.contributionExtra.deleteMany({ where: { contributionId } });
      if (ids.length) await tx.contributionExtra.createMany({ data: ids.map((extraId) => ({ contributionId, extraId })) });
    }
  });
  await recomputeSphereValues(await sessionsOfContributions(entries.map((e) => e.contributionId)));
}

/** Ticks or unticks one act for several people in a session at once */
export async function setContributionsAct(contributionIds: string[], actId: string, ticked: boolean) {
  await prisma.$transaction(async (tx) => {
    if (ticked) {
      await tx.contributionAct.createMany({ data: contributionIds.map((contributionId) => ({ contributionId, actId })), skipDuplicates: true });
    } else {
      await tx.contributionAct.deleteMany({ where: { contributionId: { in: contributionIds }, actId } });
    }
  });
}

/** Puts unticked acts back as they were — note, own extras and photos included (undo) */
export async function restoreContributionActs(
  items: {
    contributionId: string;
    actId: string;
    notes: string | null;
    overrides: { extraId: string; mode: "ADD" | "DROP" }[];
    mediaIds?: string[];
  }[],
) {
  await prisma.$transaction(async (tx) => {
    for (const it of items) {
      const row = await tx.contributionAct.upsert({
        where: { contributionId_actId: { contributionId: it.contributionId, actId: it.actId } },
        create: { contributionId: it.contributionId, actId: it.actId, notes: it.notes },
        update: { notes: it.notes },
      });
      await tx.contributionActExtra.deleteMany({ where: { contributionActId: row.id } });
      if (it.overrides.length) {
        await tx.contributionActExtra.createMany({ data: it.overrides.map((o) => ({ contributionActId: row.id, ...o })) });
      }
      if (it.mediaIds?.length) await linkEvidence(tx, [row.id], it.mediaIds);
    }
  });
}

// ─── Photos as evidence (slice 3b) ───────────────────────────────────────────

/** Links photos to acts, each photo only where it belongs to the act's session; returns how many were new */
async function linkEvidence(tx: TxClient, contributionActIds: string[], mediaItemIds: string[]) {
  const [acts, media] = await Promise.all([
    tx.contributionAct.findMany({
      where: { id: { in: contributionActIds } },
      select: { id: true, contribution: { select: { sessionId: true } } },
    }),
    tx.mediaItem.findMany({ where: { id: { in: mediaItemIds } }, select: { id: true, sessionId: true } }),
  ]);
  if (acts.length !== new Set(contributionActIds).size) throw new Error("That act is no longer ticked.");
  const data = acts.flatMap((a) =>
    media.filter((m) => m.sessionId === a.contribution.sessionId).map((m) => ({ contributionActId: a.id, mediaItemId: m.id })),
  );
  if (data.length === 0) return 0;
  return (await tx.contributionActMedia.createMany({ data, skipDuplicates: true })).count;
}

/** Links or unlinks photos as evidence for acts — a gallery selection, or one photo in the lightbox */
export async function setActsEvidence(contributionActIds: string[], mediaItemIds: string[], linked: boolean) {
  await prisma.$transaction(async (tx) => {
    if (linked) await linkEvidence(tx, contributionActIds, mediaItemIds);
    else {
      await tx.contributionActMedia.deleteMany({
        where: { contributionActId: { in: contributionActIds }, mediaItemId: { in: mediaItemIds } },
      });
    }
  });
}

// ─── An act on photos (2026-11-28): ticking is linking ──────────────────────

/** What applying an act to photos created — enough to take it back */
export type PhotoActUndo = {
  /** Acts ticked by this step (not there before) */
  createdActIds: string[];
  /** Photos linked by this step */
  links: { contributionActId: string; mediaItemId: string }[];
};

/**
 * An act seen on photos (the viewer, a gallery selection): for each photo's
 * session and each chosen person, their lead contribution there gets the act
 * — ticked if it was not — and the photo as evidence. A person who is no lead
 * in a photo's session is skipped (`skipped` counts the pairs). Nothing is
 * taken away; the undo names only what this step added.
 */
export async function applyActToPhotos(personIds: string[], actId: string, mediaItemIds: string[]) {
  return prisma.$transaction((tx) => applyActToPhotosInTx(tx, personIds, actId, mediaItemIds));
}

async function applyActToPhotosInTx(tx: TxClient, personIds: string[], actId: string, mediaItemIds: string[]) {
  {
    await tx.intensityAct.findUniqueOrThrow({ where: { id: actId }, select: { id: true } });
    const media = await tx.mediaItem.findMany({ where: { id: { in: mediaItemIds } }, select: { id: true, sessionId: true } });
    const sessionIds = [...new Set(media.map((m) => m.sessionId))];
    const people = [...new Set(personIds)];
    const leads = await tx.sessionContribution.findMany({
      where: { sessionId: { in: sessionIds }, personId: { in: people }, roleDefinition: LEAD_ROLE },
      orderBy: [{ roleDefinition: { sortOrder: "asc" } }, { createdAt: "asc" }],
      select: { id: true, sessionId: true, personId: true, intensityActs: { where: { actId }, select: { id: true } } },
    });
    // One lead contribution per session and person — the first role
    const chosen = new Map<string, (typeof leads)[number]>();
    for (const c of leads) if (!chosen.has(`${c.sessionId}:${c.personId}`)) chosen.set(`${c.sessionId}:${c.personId}`, c);
    const undo: PhotoActUndo = { createdActIds: [], links: [] };
    const acts: { contributionId: string; contributionActId: string }[] = [];
    for (const c of chosen.values()) {
      let contributionActId = c.intensityActs[0]?.id;
      if (!contributionActId) {
        contributionActId = (await tx.contributionAct.create({ data: { contributionId: c.id, actId }, select: { id: true } })).id;
        undo.createdActIds.push(contributionActId);
      }
      acts.push({ contributionId: c.id, contributionActId });
      const mine = media.filter((m) => m.sessionId === c.sessionId).map((m) => m.id);
      const had = new Set(
        (await tx.contributionActMedia.findMany({ where: { contributionActId, mediaItemId: { in: mine } }, select: { mediaItemId: true } })).map(
          (r) => r.mediaItemId,
        ),
      );
      const add = mine.filter((m) => !had.has(m));
      if (add.length) {
        const id = contributionActId;
        await tx.contributionActMedia.createMany({ data: add.map((mediaItemId) => ({ contributionActId: id, mediaItemId })), skipDuplicates: true });
        undo.links.push(...add.map((mediaItemId) => ({ contributionActId: id, mediaItemId })));
      }
    }
    return { undo, acts, sessionIds, skipped: sessionIds.length * people.length - chosen.size };
  }
}

// ─── An actlet on photos (2026-11-29) ───────────────────────────────────────

/** What marking an actlet on photos created or replaced — enough to take it back */
export type PhotoActletUndo = {
  act: PhotoActUndo;
  /** Actlet ticks this step added */
  ticks: { contributionActId: string; actletId: string }[];
  /** Marks this step added */
  marks: { contributionActId: string; mediaItemId: string; actletId: string }[];
  /** Marks of the same group it replaced (one of a group per photo) */
  replaced: { contributionActId: string; mediaItemId: string; actletId: string }[];
};

/**
 * An actlet seen on photos: its act is applied as `applyActToPhotos` does
 * (ticked and linked where missing), then the actlet is ticked on each of
 * those acts and marked on the photos — replacing another actlet of its group
 * on the same photo. The undo names only what this step changed.
 */
export async function applyActletToPhotos(personIds: string[], actletId: string, mediaItemIds: string[]) {
  return prisma.$transaction(async (tx) => {
    const actlet = await tx.intensityActlet.findUniqueOrThrow({ where: { id: actletId }, select: { actId: true, groupId: true, group: { select: { isSide: true, isRegion: true } } } });
    const r = await applyActToPhotosInTx(tx, personIds, actlet.actId, mediaItemIds);
    const undo: PhotoActletUndo = { act: r.undo, ticks: [], marks: [], replaced: [] };
    const media = await tx.mediaItem.findMany({ where: { id: { in: mediaItemIds } }, select: { id: true } });
    const ids = media.map((m) => m.id);
    for (const { contributionActId } of r.acts) {
      const ticked = await tx.contributionActActlet.findUnique({ where: { contributionActId_actletId: { contributionActId, actletId } } });
      if (!ticked) {
        await tx.contributionActActlet.create({ data: { contributionActId, actletId } });
        undo.ticks.push({ contributionActId, actletId });
      }
      // The photos of this act among those in hand (another session's are not its evidence)
      const evidence = await tx.contributionActMedia.findMany({ where: { contributionActId, mediaItemId: { in: ids } }, select: { mediaItemId: true } });
      for (const { mediaItemId } of evidence) {
        // A side group allows both on one photo ("both"); the viewer switches sides itself
        // One of a group per photo — not for sides nor the Region (several, the highest counts)
        if (actlet.groupId && !actlet.group?.isSide && !actlet.group?.isRegion) {
          const others = await tx.contributionActMediaActlet.findMany({
            where: { contributionActId, mediaItemId, actletId: { not: actletId }, actlet: { groupId: actlet.groupId } },
            select: { actletId: true },
          });
          for (const o of others) {
            await tx.contributionActMediaActlet.delete({ where: { contributionActId_mediaItemId_actletId: { contributionActId, mediaItemId, actletId: o.actletId } } });
            undo.replaced.push({ contributionActId, mediaItemId, actletId: o.actletId });
          }
        }
        const had = await tx.contributionActMediaActlet.findUnique({ where: { contributionActId_mediaItemId_actletId: { contributionActId, mediaItemId, actletId } } });
        if (!had) {
          await tx.contributionActMediaActlet.create({ data: { contributionActId, mediaItemId, actletId } });
          undo.marks.push({ contributionActId, mediaItemId, actletId });
        }
      }
    }
    return { undo, sessionIds: r.sessionIds, skipped: r.skipped };
  });
}

// ─── A final state on photos (2026-12-02): act + actlets in one step ─────────

/** One person's part: the act, and exactly the actlets of it to carry on the photos */
/** `men`: the men taking part by M-position (2026-12-03) — empty or absent: all of the session's */
/**
 * `exposure` / `details` (2026-12-04): the presentation on the photos — absent:
 * left as it is; null: not said. Setting it marks it checked.
 */
export type PhotoStateEntry = { personId: string; actId: string; actletIds: string[]; men?: number[]; exposure?: number | null; details?: number | null };

/** What setting a final state changed — enough to take it back */
export type PhotoStateUndo = {
  acts: PhotoActUndo[];
  ticks: { contributionActId: string; actletId: string }[];
  added: { contributionActId: string; mediaItemId: string; actletId: string }[];
  /** The men an evidence photo named before (2026-12-03) */
  men?: { contributionActId: string; mediaItemId: string; men: number[] }[];
  /** The presentation an evidence photo had before (2026-12-04) */
  shown?: { contributionActId: string; mediaItemId: string; exposure: number | null; details: number | null; exposureChecked: boolean }[];
  /** Actlet ticks taken off because the card took their last mark (2026-12-04) — the act stays */
  unticked?: { contributionActId: string; actletId: string }[];
  removed: { contributionActId: string; mediaItemId: string; actletId: string }[];
};

/**
 * Sets what the picker's detail card says (2026-12-02, grilling round 3): for
 * each entry the act is ticked and the photos linked where missing (as
 * `applyActToPhotos`), then the photos carry exactly the given actlets of that
 * act — missing ones ticked and marked, others of the act taken off. One
 * transaction; the undo names every change.
 */
export async function setPhotoActState(entries: PhotoStateEntry[], mediaItemIds: string[]) {
  return prisma.$transaction(async (tx) => {
    const undo: PhotoStateUndo = { acts: [], ticks: [], added: [], removed: [], men: [], shown: [], unticked: [] };
    const sessionIds = new Set<string>();
    for (const e of entries) {
      const r = await applyActToPhotosInTx(tx, [e.personId], e.actId, mediaItemIds);
      undo.acts.push(r.undo);
      r.sessionIds.forEach((id) => sessionIds.add(id));
      const own = await tx.intensityActlet.findMany({ where: { actId: e.actId }, select: { id: true } });
      const target = new Set(e.actletIds.filter((id) => own.some((x) => x.id === id)));
      for (const { contributionActId } of r.acts) {
        for (const actletId of target) {
          const ticked = await tx.contributionActActlet.findUnique({ where: { contributionActId_actletId: { contributionActId, actletId } } });
          if (!ticked) {
            await tx.contributionActActlet.create({ data: { contributionActId, actletId } });
            undo.ticks.push({ contributionActId, actletId });
          }
        }
        const evidence = await tx.contributionActMedia.findMany({
          where: { contributionActId, mediaItemId: { in: mediaItemIds } },
          select: { mediaItemId: true, men: true, exposure: true, details: true, exposureChecked: true },
        });
        const men = [...new Set(e.men ?? [])].filter((n) => Number.isInteger(n) && n > 0).sort((a, b) => a - b);
        const said = e.exposure !== undefined || e.details !== undefined;
        const exposure = e.exposure === undefined ? undefined : clampGrade(e.exposure, EXPOSURE_GRADES.length);
        const details = e.details === undefined ? undefined : clampGrade(e.details, DETAILS_SIZES.length);
        for (const { mediaItemId, men: before, ...was } of evidence) {
          if (before.join() !== men.join()) {
            await tx.contributionActMedia.update({ where: { contributionActId_mediaItemId: { contributionActId, mediaItemId } }, data: { men } });
            undo.men!.push({ contributionActId, mediaItemId, men: before });
          }
          // The presentation as said — and looked at (2026-12-04)
          if (said) {
            const next = { exposure: exposure === undefined ? was.exposure : exposure, details: details === undefined ? was.details : details, exposureChecked: true };
            if (next.exposure !== was.exposure || next.details !== was.details || !was.exposureChecked) {
              await tx.contributionActMedia.update({ where: { contributionActId_mediaItemId: { contributionActId, mediaItemId } }, data: next });
              undo.shown!.push({ contributionActId, mediaItemId, ...was });
            }
          }
          const marks = await tx.contributionActMediaActlet.findMany({ where: { contributionActId, mediaItemId }, select: { actletId: true } });
          const had = new Set(marks.map((m) => m.actletId));
          for (const m of marks) {
            if (target.has(m.actletId)) continue;
            await tx.contributionActMediaActlet.delete({ where: { contributionActId_mediaItemId_actletId: { contributionActId, mediaItemId, actletId: m.actletId } } });
            undo.removed.push({ contributionActId, mediaItemId, actletId: m.actletId });
          }
          const add = [...target].filter((id) => !had.has(id)).map((actletId) => ({ contributionActId, mediaItemId, actletId }));
          if (add.length) {
            await tx.contributionActMediaActlet.createMany({ data: add, skipDuplicates: true });
            undo.added.push(...add);
          }
        }
      }
    }
    // An actlet the card took off its last photo is no longer ticked — else it would count on, marked nowhere (2026-12-04)
    for (const r of new Map(undo.removed.map((m) => [`${m.contributionActId}:${m.actletId}`, m])).values()) {
      const left = await tx.contributionActMediaActlet.count({ where: { contributionActId: r.contributionActId, actletId: r.actletId } });
      if (left > 0) continue;
      const gone = await tx.contributionActActlet.deleteMany({ where: { contributionActId: r.contributionActId, actletId: r.actletId } });
      if (gone.count) undo.unticked!.push({ contributionActId: r.contributionActId, actletId: r.actletId });
    }
    return { undo, sessionIds: [...sessionIds] };
  });
}

/** Takes a `setPhotoActState` back: its marks go, removed ones return, its ticks go, then each act's own undo */
export async function undoSetPhotoActState(undo: PhotoStateUndo) {
  await prisma.$transaction(async (tx) => {
    for (const m of undo.added) await tx.contributionActMediaActlet.deleteMany({ where: m });
    // A mark needs its tick: the ticks taken with the last mark come back first
    if (undo.unticked?.length) await tx.contributionActActlet.createMany({ data: undo.unticked, skipDuplicates: true });
    if (undo.removed.length) await tx.contributionActMediaActlet.createMany({ data: undo.removed, skipDuplicates: true });
    for (const t of undo.ticks) await tx.contributionActActlet.deleteMany({ where: t });
    for (const m of undo.men ?? []) await tx.contributionActMedia.updateMany({ where: { contributionActId: m.contributionActId, mediaItemId: m.mediaItemId }, data: { men: m.men } });
    for (const { contributionActId, mediaItemId, ...was } of undo.shown ?? []) await tx.contributionActMedia.updateMany({ where: { contributionActId, mediaItemId }, data: was });
  });
  for (const a of [...undo.acts].reverse()) await undoApplyActToPhotos(a);
}

/** Takes the actlet's mark off photos of these people — the photos stay evidence, the ticks stay */
export async function unmarkActletFromPhotos(personIds: string[], actletId: string, mediaItemIds: string[]) {
  await prisma.contributionActMediaActlet.deleteMany({
    where: {
      actletId,
      mediaItemId: { in: mediaItemIds },
      evidence: { contributionAct: { contribution: { personId: { in: personIds }, roleDefinition: LEAD_ROLE } } },
    },
  });
}

/** Takes an `applyActletToPhotos` back: its marks go, replaced ones return, its ticks go, then the act's own undo */
export async function undoApplyActletToPhotos(undo: PhotoActletUndo) {
  await prisma.$transaction(async (tx) => {
    for (const m of undo.marks) await tx.contributionActMediaActlet.deleteMany({ where: m });
    if (undo.replaced.length) await tx.contributionActMediaActlet.createMany({ data: undo.replaced, skipDuplicates: true });
    for (const t of undo.ticks) await tx.contributionActActlet.deleteMany({ where: t });
  });
  await undoApplyActToPhotos(undo.act);
}

/** Ticks or unticks an actlet on a ticked act (the session panel) — unticking takes its marks off the photos too */
export async function setContributionActActlet(contributionActId: string, actletId: string, ticked: boolean) {
  const [ca, actlet] = await Promise.all([
    prisma.contributionAct.findUniqueOrThrow({ where: { id: contributionActId }, select: { actId: true } }),
    prisma.intensityActlet.findUniqueOrThrow({ where: { id: actletId }, select: { actId: true } }),
  ]);
  if (ca.actId !== actlet.actId) throw new Error("That actlet belongs to another act.");
  if (ticked) {
    await prisma.contributionActActlet.upsert({
      where: { contributionActId_actletId: { contributionActId, actletId } },
      create: { contributionActId, actletId },
      update: {},
    });
  } else {
    await prisma.$transaction([
      prisma.contributionActMediaActlet.deleteMany({ where: { contributionActId, actletId } }),
      prisma.contributionActActlet.deleteMany({ where: { contributionActId, actletId } }),
    ]);
  }
}

/** What `setSignOnPhotos` did, so it can be taken back */
export type PhotoSignUndo = {
  added: { contributionId: string; mediaItemId: string; signId: string }[];
  removed: { contributionId: string; mediaItemId: string; signId: string }[];
  /** Retired extras taken off the session because the sign was placed (2026-11-30) */
  extras: { contributionId: string; extraId: string }[];
};

/**
 * Marks a sign on photos for these people, or takes it off (2026-11-30). A sign
 * is placed only where the person has an act on the photo (evidence) — it lifts
 * those acts. One sign of a group per person and photo: another of the group is
 * replaced. Placing it takes the extras retired into it (or into its group) off
 * the person's session: the session is now told photo by photo. A sign whose
 * acts later leave the photo stays and counts for nothing until one comes back.
 */
export async function setSignOnPhotos(personIds: string[], signId: string, mediaItemIds: string[], on: boolean): Promise<PhotoSignUndo> {
  const undo = await setSignOnPhotosTx(personIds, signId, mediaItemIds, on);
  await recomputeSphereValues(await getMediaSessionIds(mediaItemIds));
  return undo;
}

function setSignOnPhotosTx(personIds: string[], signId: string, mediaItemIds: string[], on: boolean): Promise<PhotoSignUndo> {
  return prisma.$transaction(async (tx) => {
    const sign = await tx.intensitySign.findUniqueOrThrow({ where: { id: signId }, select: { id: true, groupId: true } });
    const kin = sign.groupId
      ? (await tx.intensitySign.findMany({ where: { groupId: sign.groupId }, select: { id: true } })).map((x) => x.id)
      : [sign.id];
    const where = { mediaItemId: { in: mediaItemIds }, contribution: { personId: { in: personIds }, roleDefinition: LEAD_ROLE } };
    if (!on) {
      const removed = await tx.contributionMediaSign.findMany({ where: { ...where, signId }, select: { contributionId: true, mediaItemId: true, signId: true } });
      await tx.contributionMediaSign.deleteMany({ where: { ...where, signId } });
      return { added: [], removed, extras: [] };
    }
    // Where each person has an act on the photo
    const evidence = await tx.contributionActMedia.findMany({
      where: { mediaItemId: { in: mediaItemIds }, contributionAct: { contribution: { personId: { in: personIds }, roleDefinition: LEAD_ROLE } } },
      select: { mediaItemId: true, contributionAct: { select: { contributionId: true } } },
    });
    // …or a photo act (the rating card, ADR-0036 round 6)
    const photoActs = await tx.photoActParticipant.findMany({
      where: { contribution: { personId: { in: personIds }, roleDefinition: LEAD_ROLE }, photoAct: { mediaItemId: { in: mediaItemIds } } },
      select: { contributionId: true, photoAct: { select: { mediaItemId: true } } },
    });
    const pairs = [...new Map([
      ...evidence.map((e) => ({ contributionId: e.contributionAct.contributionId, mediaItemId: e.mediaItemId })),
      ...photoActs.map((p) => ({ contributionId: p.contributionId, mediaItemId: p.photoAct.mediaItemId! })),
    ].map((p) => [`${p.contributionId}:${p.mediaItemId}`, p])).values()];
    if (pairs.length === 0) return { added: [], removed: [], extras: [] };
    const pairWhere = { OR: pairs.map((p) => ({ contributionId: p.contributionId, mediaItemId: p.mediaItemId })) };
    const present = await tx.contributionMediaSign.findMany({
      where: { ...pairWhere, signId: { in: kin } },
      select: { contributionId: true, mediaItemId: true, signId: true },
    });
    const removed = present.filter((x) => x.signId !== signId);
    if (removed.length) await tx.contributionMediaSign.deleteMany({ where: { OR: removed } });
    const has = new Set(present.filter((x) => x.signId === signId).map((x) => `${x.contributionId}:${x.mediaItemId}`));
    const added = pairs.filter((p) => !has.has(`${p.contributionId}:${p.mediaItemId}`)).map((p) => ({ ...p, signId }));
    if (added.length) await tx.contributionMediaSign.createMany({ data: added, skipDuplicates: true });
    // The retired extras of this sign (or its group) leave these sessions — the photos tell it now
    const contributionIds = [...new Set(pairs.map((p) => p.contributionId))];
    const extras = await tx.contributionExtra.findMany({
      where: { contributionId: { in: contributionIds }, extra: { placeAsSignId: { in: kin } } },
      select: { contributionId: true, extraId: true },
    });
    if (extras.length) await tx.contributionExtra.deleteMany({ where: { OR: extras } });
    return { added, removed, extras };
  });
}

/** Takes a `setSignOnPhotos` back */
export async function undoSetSignOnPhotos(undo: PhotoSignUndo) {
  await prisma.$transaction(async (tx) => {
    if (undo.added.length) await tx.contributionMediaSign.deleteMany({ where: { OR: undo.added } });
    if (undo.removed.length) await tx.contributionMediaSign.createMany({ data: undo.removed, skipDuplicates: true });
    if (undo.extras.length) await tx.contributionExtra.createMany({ data: undo.extras, skipDuplicates: true });
  });
  await recomputeSphereValues(await getMediaSessionIds([...undo.added, ...undo.removed].map((x) => x.mediaItemId)));
}

/**
 * The person's standing extras (2026-11-30): extras that apply in every session
 * of theirs — a cultural taboo — inherited on read. Only extras without a group
 * and not Max: a grouped choice and Max belong to a session.
 */
export async function setPersonStandingExtras(personId: string, extraIds: string[]) {
  const ids = [...new Set(extraIds)];
  await prisma.$transaction(async (tx) => {
    if (ids.length) {
      const bad = await tx.intensityExtra.count({ where: { id: { in: ids }, OR: [{ isMax: true }, { groupId: { not: null } }, { placeAsSignId: { not: null } }] } });
      if (bad) throw new Error("Only an extra without a group (not Max, not retired) can stand for a person.");
    }
    await tx.personIntensityExtra.deleteMany({ where: { personId, extraId: { notIn: ids } } });
    if (ids.length) await tx.personIntensityExtra.createMany({ data: ids.map((extraId) => ({ personId, extraId })), skipDuplicates: true });
  });
  await recomputeSphereValuesOfPerson(personId);
}

/** A person's intensity traits (ADR-0036 round 6, S7): her standing extras with the reason she carries each */
export async function getPersonTraits(personId: string): Promise<{ extraId: string; name: string; points: number; reason: string | null }[]> {
  const rows = await prisma.personIntensityExtra.findMany({
    where: { personId },
    select: { extraId: true, reason: true, extra: { select: { name: true, points: true, sortOrder: true } } },
  });
  return rows
    .sort((a, b) => a.extra.sortOrder - b.extra.sortOrder || a.extra.name.localeCompare(b.extra.name))
    .map((r) => ({ extraId: r.extraId, name: r.extra.name, points: r.extra.points, reason: r.reason }));
}

/** The extras a person can carry as a trait: free ones — not Max, not grouped, not retired into a sign */
export async function getTraitOptions(): Promise<{ id: string; name: string; points: number }[]> {
  return prisma.intensityExtra.findMany({
    where: { isMax: false, groupId: null, placeAsSignId: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, points: true },
  });
}

/** Sets her traits with their reasons (Edit person); the values of her sessions follow */
export async function setPersonTraits(personId: string, traits: { extraId: string; reason: string | null }[]): Promise<void> {
  const ids = [...new Set(traits.map((t) => t.extraId))];
  const before = await prisma.personIntensityExtra.findMany({ where: { personId }, select: { extraId: true, reason: true } });
  await setPersonStandingExtras(personId, ids);
  for (const t of traits) {
    const reason = t.reason?.trim() || null;
    if (before.find((b) => b.extraId === t.extraId)?.reason === reason) continue;
    await prisma.personIntensityExtra.update({ where: { personId_extraId: { personId, extraId: t.extraId } }, data: { reason } });
  }
}

/** Switches a standing extra of the person off for one session, or back on */
export async function setStandingExtraOff(contributionId: string, extraId: string, off: boolean) {
  if (off) {
    await prisma.contributionStandingExtraOff.upsert({
      where: { contributionId_extraId: { contributionId, extraId } },
      create: { contributionId, extraId },
      update: {},
    });
  } else {
    await prisma.contributionStandingExtraOff.deleteMany({ where: { contributionId, extraId } });
  }
  await recomputeSphereValues(await sessionsOfContributions([contributionId]));
}

/** Takes photos back as evidence for an act of these people — the tick stays */
export async function unlinkActFromPhotos(personIds: string[], actId: string, mediaItemIds: string[]) {
  await prisma.contributionActMedia.deleteMany({
    where: {
      mediaItemId: { in: mediaItemIds },
      contributionAct: { actId, contribution: { personId: { in: personIds }, roleDefinition: LEAD_ROLE } },
    },
  });
}

/** Evidence links taken off, as they were — with their actlet marks — so they can be put back */
/** `exposure` / `details` / `men` (2026-12-04): what the link said, put back with it */
export type EvidenceUndo = {
  links: {
    contributionActId: string;
    mediaItemId: string;
    actletIds: string[];
    isAnchor: boolean;
    exposure?: number | null;
    details?: number | null;
    exposureChecked?: boolean;
    men?: number[];
  }[];
};

/**
 * Takes exact evidence links off (the Intensity Atlas, 2026-11-29): a photo
 * that does not belong to the act, for the people it was linked for. The
 * ticks stay; the photo's actlet marks for the act go with it (cascade) and
 * come back with the undo.
 */
export async function removeEvidenceLinks(links: { contributionActId: string; mediaItemId: string }[]): Promise<{ undo: EvidenceUndo; sessionIds: string[] }> {
  if (links.length === 0) return { undo: { links: [] }, sessionIds: [] };
  return prisma.$transaction(async (tx) => {
    const where = { OR: links.map((l) => ({ contributionActId: l.contributionActId, mediaItemId: l.mediaItemId })) };
    const rows = await tx.contributionActMedia.findMany({
      where,
      select: { contributionActId: true, mediaItemId: true, isAnchor: true, exposure: true, details: true, exposureChecked: true, men: true, actlets: { select: { actletId: true } }, mediaItem: { select: { sessionId: true } } },
    });
    await tx.contributionActMedia.deleteMany({ where });
    return {
      undo: {
        links: rows.map((r) => ({
          contributionActId: r.contributionActId,
          mediaItemId: r.mediaItemId,
          actletIds: r.actlets.map((x) => x.actletId),
          isAnchor: r.isAnchor,
          exposure: r.exposure,
          details: r.details,
          exposureChecked: r.exposureChecked,
          men: r.men,
        })),
      },
      sessionIds: [...new Set(rows.map((r) => r.mediaItem.sessionId))],
    };
  });
}

/** Puts `removeEvidenceLinks` back: the links whose tick is still there, with the marks whose actlet still exists */
export async function restoreEvidenceLinks(undo: EvidenceUndo): Promise<{ sessionIds: string[] }> {
  if (undo.links.length === 0) return { sessionIds: [] };
  return prisma.$transaction(async (tx) => {
    const ticks = new Set(
      (await tx.contributionAct.findMany({ where: { id: { in: [...new Set(undo.links.map((l) => l.contributionActId))] } }, select: { id: true } })).map((t) => t.id),
    );
    const links = undo.links.filter((l) => ticks.has(l.contributionActId));
    await tx.contributionActMedia.createMany({
      data: links.map((l) => ({
        contributionActId: l.contributionActId,
        mediaItemId: l.mediaItemId,
        isAnchor: l.isAnchor,
        exposure: l.exposure ?? null,
        details: l.details ?? null,
        exposureChecked: l.exposureChecked ?? true,
        men: l.men ?? [],
      })),
      skipDuplicates: true,
    });
    const actlets = new Set(
      (await tx.intensityActlet.findMany({ where: { id: { in: [...new Set(links.flatMap((l) => l.actletIds))] } }, select: { id: true } })).map((x) => x.id),
    );
    const marks = links.flatMap((l) => l.actletIds.filter((id) => actlets.has(id)).map((actletId) => ({ contributionActId: l.contributionActId, mediaItemId: l.mediaItemId, actletId })));
    if (marks.length) {
      // A mark needs its actlet ticked on the act
      await tx.contributionActActlet.createMany({
        data: [...new Map(marks.map((m) => [`${m.contributionActId}:${m.actletId}`, { contributionActId: m.contributionActId, actletId: m.actletId }])).values()],
        skipDuplicates: true,
      });
      await tx.contributionActMediaActlet.createMany({ data: marks, skipDuplicates: true });
    }
    const media = await tx.mediaItem.findMany({ where: { id: { in: links.map((l) => l.mediaItemId) } }, distinct: ["sessionId"], select: { sessionId: true } });
    return { sessionIds: media.map((m) => m.sessionId) };
  });
}

/** The most anchors a band (an act with exactly these marks) holds */
export const ANCHORS_PER_BAND = 3;

/**
 * Makes a photo a reference of its band, or no longer (the Intensity Atlas,
 * 2026-11-29): its evidence links for the act. The band is the act with
 * exactly the photo's marks; it holds at most three anchors (a photo counted
 * once). Kept on the link — it goes with it.
 */
export async function setEvidenceAnchor(links: { contributionActId: string; mediaItemId: string }[], on: boolean): Promise<{ sessionIds: string[] }> {
  if (links.length === 0) return { sessionIds: [] };
  return prisma.$transaction(async (tx) => {
    const where = { OR: links.map((l) => ({ contributionActId: l.contributionActId, mediaItemId: l.mediaItemId })) };
    const rows = await tx.contributionActMedia.findMany({
      where,
      select: { mediaItemId: true, actlets: { select: { actletId: true } }, contributionAct: { select: { actId: true } }, mediaItem: { select: { sessionId: true } } },
    });
    if (rows.length === 0) throw new Error("The photo is no longer evidence of the act.");
    if (on) {
      const comboOf = (ids: { actletId: string }[]) => ids.map((x) => x.actletId).sort().join("+");
      const actIds = [...new Set(rows.map((r) => r.contributionAct.actId))];
      if (actIds.length !== 1 || new Set(rows.map((r) => comboOf(r.actlets))).size !== 1) throw new Error("Anchor one band at a time.");
      const combo = comboOf(rows[0]!.actlets);
      const anchored = await tx.contributionActMedia.findMany({
        where: { isAnchor: true, contributionAct: { actId: actIds[0] } },
        select: { mediaItemId: true, actlets: { select: { actletId: true } } },
      });
      const photos = new Set(anchored.filter((a) => comboOf(a.actlets) === combo).map((a) => a.mediaItemId));
      for (const r of rows) photos.add(r.mediaItemId);
      if (photos.size > ANCHORS_PER_BAND) throw new Error(`A band holds up to ${ANCHORS_PER_BAND} anchors — take one off first.`);
    }
    await tx.contributionActMedia.updateMany({ where, data: { isAnchor: on } });
    return { sessionIds: [...new Set(rows.map((r) => r.mediaItem.sessionId))] };
  });
}

/** Takes an `applyActToPhotos` back: its links go, then the acts it ticked — unless they have photos again */
export async function undoApplyActToPhotos(undo: PhotoActUndo) {
  await prisma.$transaction(async (tx) => {
    for (const l of undo.links) {
      await tx.contributionActMedia.deleteMany({ where: { contributionActId: l.contributionActId, mediaItemId: l.mediaItemId } });
    }
    if (undo.createdActIds.length) {
      await tx.contributionAct.deleteMany({ where: { id: { in: undo.createdActIds }, media: { none: {} } } });
    }
  });
}

/** The sessions of these photos */
export async function getMediaSessionIds(mediaItemIds: string[]): Promise<string[]> {
  const rows = await prisma.mediaItem.findMany({ where: { id: { in: mediaItemIds } }, distinct: ["sessionId"], select: { sessionId: true } });
  return rows.map((r) => r.sessionId);
}

/** The one session these ticked acts share — refuses a mix */
export async function getContributionActsSessionId(contributionActIds: string[]): Promise<string> {
  const rows = await prisma.contributionAct.findMany({
    where: { id: { in: contributionActIds } },
    select: { contribution: { select: { sessionId: true } } },
  });
  const sessions = new Set(rows.map((r) => r.contribution.sessionId));
  if (rows.length !== new Set(contributionActIds).size || sessions.size !== 1) throw new Error("Acts must share one session.");
  return [...sessions][0]!;
}

/** The one session these contributions share — refuses a mix */
export async function getContributionsSessionId(contributionIds: string[]): Promise<string> {
  const rows = await prisma.sessionContribution.findMany({ where: { id: { in: contributionIds } }, select: { sessionId: true } });
  const sessions = new Set(rows.map((r) => r.sessionId));
  if (rows.length !== new Set(contributionIds).size || sessions.size !== 1) throw new Error("Contributions must share one session.");
  return [...sessions][0]!;
}

/** Ticks or unticks an act for a person in a session */
export async function setContributionAct(contributionId: string, actId: string, ticked: boolean) {
  if (ticked) {
    await prisma.contributionAct.upsert({
      where: { contributionId_actId: { contributionId, actId } },
      create: { contributionId, actId },
      update: {},
    });
  } else {
    await prisma.contributionAct.deleteMany({ where: { contributionId, actId } });
  }
}

/** A short note on one act as this person did it here; empty removes it */
export async function setContributionActNote(contributionActId: string, note: string) {
  await prisma.contributionAct.update({ where: { id: contributionActId }, data: { notes: note.trim() || null } });
}

/**
 * Sets the extras one act carries. Stored as its departures from the person's
 * session extras: ADD what they lack, DROP what it does without — so a later
 * change to the session extras still reaches the act wherever it agreed.
 */
export async function setContributionActExtras(contributionActId: string, extraIds: string[]) {
  await prisma.$transaction(async (tx) => {
    const ids = await checkExtras(tx, extraIds);
    const act = await tx.contributionAct.findUniqueOrThrow({
      where: { id: contributionActId },
      select: {
        contribution: {
          select: {
            intensityExtras: { select: { extraId: true } },
            standingExtrasOff: { select: { extraId: true } },
            person: { select: { intensityStandingExtras: { select: { extraId: true } } } },
          },
        },
      },
    });
    // Inherited: the session's extras and the person's standing ones (2026-11-30) — an act may drop those too
    const inherited = sessionExtraIds(
      act.contribution.intensityExtras.map((e) => e.extraId),
      act.contribution.person.intensityStandingExtras.map((e) => e.extraId),
      act.contribution.standingExtrasOff.map((e) => e.extraId),
    );
    const rows = overridesFor(inherited, ids).map((o) => ({ contributionActId, ...o }));
    await tx.contributionActExtra.deleteMany({ where: { contributionActId } });
    if (rows.length) await tx.contributionActExtra.createMany({ data: rows });
  });
}

/** An act's own extras, found by the person's contribution and the act (the viewer knows no act row ids) */
export async function setContributionActExtrasByAct(contributionId: string, actId: string, extraIds: string[]) {
  const row = await prisma.contributionAct.findUniqueOrThrow({ where: { contributionId_actId: { contributionId, actId } }, select: { id: true } });
  await setContributionActExtras(row.id, extraIds);
}

/**
 * Session merge: carries one contribution's intensity onto another for the same
 * person and role. Acts the target lacks move over with their departures,
 * notes and photos; where both ticked an act, the target's stays (taking the
 * other's note if it has none, and its photos). Extras the target lacks are added
 * unless the target already chose one in that group.
 */
export async function mergeContributionIntensityInTx(tx: TxClient, fromId: string, toId: string) {
  const [from, to] = await Promise.all([
    tx.sessionContribution.findUniqueOrThrow({
      where: { id: fromId },
      select: {
        intensityExtras: { select: { extraId: true, extra: { select: { groupId: true } } } },
        intensityActs: { select: { id: true, actId: true, notes: true } },
      },
    }),
    tx.sessionContribution.findUniqueOrThrow({
      where: { id: toId },
      select: {
        intensityExtras: { select: { extraId: true, extra: { select: { groupId: true } } } },
        intensityActs: { select: { id: true, actId: true, notes: true } },
      },
    }),
  ]);

  const toActs = new Map(to.intensityActs.map((a) => [a.actId, a]));
  for (const a of from.intensityActs) {
    const there = toActs.get(a.actId);
    if (!there) {
      await tx.contributionAct.update({ where: { id: a.id }, data: { contributionId: toId } });
      continue;
    }
    if (!there.notes && a.notes) await tx.contributionAct.update({ where: { id: there.id }, data: { notes: a.notes } });
    // Its photos join the act that stays
    const photos = await tx.contributionActMedia.findMany({ where: { contributionActId: a.id }, select: { mediaItemId: true, isAnchor: true, exposure: true, details: true, exposureChecked: true, men: true } });
    if (photos.length) {
      await tx.contributionActMedia.createMany({
        data: photos.map((p) => ({ contributionActId: there.id, mediaItemId: p.mediaItemId, isAnchor: p.isAnchor, exposure: p.exposure, details: p.details, exposureChecked: p.exposureChecked, men: p.men })),
        skipDuplicates: true,
      });
    }
    // Its actlet ticks and marks too (2026-11-29) — a mark yields where the photo already has one of its group
    await tx.$executeRaw`INSERT INTO "ContributionActActlet" ("contributionActId", "actletId")
      SELECT ${there.id}, t."actletId" FROM "ContributionActActlet" t WHERE t."contributionActId" = ${a.id}
      ON CONFLICT DO NOTHING`;
    await tx.$executeRaw`INSERT INTO "ContributionActMediaActlet" ("contributionActId", "mediaItemId", "actletId")
      SELECT ${there.id}, m."mediaItemId", m."actletId" FROM "ContributionActMediaActlet" m JOIN "IntensityActlet" il ON il.id = m."actletId"
      WHERE m."contributionActId" = ${a.id} AND NOT EXISTS (
        SELECT 1 FROM "ContributionActMediaActlet" k JOIN "IntensityActlet" kl ON kl.id = k."actletId"
        WHERE k."contributionActId" = ${there.id} AND k."mediaItemId" = m."mediaItemId" AND il."groupId" IS NOT NULL AND kl."groupId" = il."groupId"
          AND NOT EXISTS (SELECT 1 FROM "IntensityActletGroup" sg WHERE sg.id = il."groupId" AND (sg."isSide" OR sg."isRegion")))
      ON CONFLICT DO NOTHING`;
  }

  const toExtras = new Set(to.intensityExtras.map((e) => e.extraId));
  const toGroups = new Set(to.intensityExtras.map((e) => e.extra.groupId).filter(Boolean));
  const add = from.intensityExtras.filter(
    (e) => !toExtras.has(e.extraId) && !(e.extra.groupId && toGroups.has(e.extra.groupId)),
  );
  if (add.length) {
    await tx.contributionExtra.createMany({ data: add.map((e) => ({ contributionId: toId, extraId: e.extraId })) });
  }

  // Signs on photos (2026-11-30) join the contribution that stays — one of a group per photo, its own win
  await tx.$executeRaw`INSERT INTO "ContributionMediaSign" ("contributionId", "mediaItemId", "signId")
    SELECT ${toId}, m."mediaItemId", m."signId" FROM "ContributionMediaSign" m JOIN "IntensitySign" sg ON sg.id = m."signId"
    WHERE m."contributionId" = ${fromId} AND NOT EXISTS (
      SELECT 1 FROM "ContributionMediaSign" k JOIN "IntensitySign" ks ON ks.id = k."signId"
      WHERE k."contributionId" = ${toId} AND k."mediaItemId" = m."mediaItemId" AND sg."groupId" IS NOT NULL AND ks."groupId" = sg."groupId")
    ON CONFLICT DO NOTHING`;
  // A standing extra switched off for either stays off
  await tx.$executeRaw`INSERT INTO "ContributionStandingExtraOff" ("contributionId", "extraId")
    SELECT ${toId}, o."extraId" FROM "ContributionStandingExtraOff" o WHERE o."contributionId" = ${fromId}
    ON CONFLICT DO NOTHING`;
}

export async function getContributionActSessionId(contributionActId: string): Promise<string> {
  const a = await prisma.contributionAct.findUniqueOrThrow({
    where: { id: contributionActId },
    select: { contribution: { select: { sessionId: true } } },
  });
  return a.contribution.sessionId;
}

/** A person's intensity across their sessions — peaks, mean, first times, the course (slice 3) */
export async function getPersonIntensity(personId: string) {
  const [contributions, acts, extras, max, standing, signs] = await Promise.all([
    prisma.sessionContribution.findMany({
      where: { personId, roleDefinition: LEAD_ROLE },
      select: {
        session: {
          select: {
            id: true,
            name: true,
            date: true,
            datePrecision: true,
            menOnCamera: true,
            men: { select: { position: true, relationExtraId: true } },
          },
        },
        intensityExtras: { select: { extraId: true } },
        standingExtrasOff: { select: { extraId: true } },
        intensitySigns: { select: { mediaItemId: true, signId: true } },
        intensityActs: {
          select: {
            actId: true,
            extras: { select: { extraId: true, mode: true } },
            actlets: { select: { actletId: true } },
            media: { select: { mediaItemId: true, men: true, exposure: true, details: true, actlets: { select: { actletId: true } } } },
          },
        },
      },
    }),
    prisma.intensityAct.findMany({
      select: {
        id: true,
        level: true,
        scenarioId: true,
        actlets: { select: { id: true, points: true, name: true, group: { select: { isPartner: true, isRegion: true } } } },
        ladder: { select: { presentation: true, presentationMatrix: true } },
      },
    }),
    prisma.intensityExtra.findMany({
      select: {
        id: true,
        points: true,
        groupId: true,
        isMax: true,
        scenariosOff: { select: { scenarioId: true } },
        group: { select: { scenariosOff: { select: { scenarioId: true } } } },
      },
    }),
    getIntensityMax(),
    prisma.personIntensityExtra.findMany({ where: { personId }, select: { extraId: true } }),
    prisma.intensitySign.findMany({ select: { id: true, points: true } }),
  ]);
  const actletPoints = new Map(acts.flatMap((a) => a.actlets.map((x) => [x.id, x.points] as const)));
  const signPointsOf = new Map(signs.map((x) => [x.id, x.points] as const));
  const extraPoints = new Map(extras.map((e) => [e.id, e.points] as const));
  // Each act's presentation matrix (2026-12-04): its ladder's, where the ladder has presentation
  // The Region's actlets (2026-12-04): of those marked together the highest counts
  const regionIds = new Set(acts.flatMap((a) => a.actlets.filter((x) => x.group?.isRegion).map((x) => x.id)));
  const matrixOf = new Map(acts.map((a) => [a.id, a.ladder?.presentation ? parseMatrix(a.ladder.presentationMatrix) : null] as const));
  // Her relations to other women (2026-12-03), and where they did the same act on the same photo
  const rels = await prisma.personRelationship.findMany({
    where: { OR: [{ personId }, { toPersonId: personId }], role: { intensityExtraId: { not: null } } },
    select: { personId: true, toPersonId: true, role: { select: { intensityExtraId: true } } },
  });
  const relOf = new Map<string, string[]>();
  for (const x of rels) {
    const other = x.personId === personId ? x.toPersonId : x.personId;
    if (other && other !== personId) relOf.set(other, [...(relOf.get(other) ?? []), x.role.intensityExtraId!]);
  }
  const herMedia = contributions.flatMap((c) => c.intensityActs.flatMap((a) => a.media.map((m) => m.mediaItemId)));
  const together = new Map<string, string[]>();
  if (relOf.size && herMedia.length) {
    const rows = await prisma.contributionActMedia.findMany({
      where: { mediaItemId: { in: herMedia }, contributionAct: { contribution: { personId: { in: [...relOf.keys()] }, roleDefinition: LEAD_ROLE } } },
      select: { mediaItemId: true, contributionAct: { select: { actId: true, contribution: { select: { personId: true } } } } },
    });
    for (const x of rows) {
      const key = `${x.contributionAct.actId}:${x.mediaItemId}`;
      together.set(key, [...(together.get(key) ?? []), ...(relOf.get(x.contributionAct.contribution.personId) ?? [])]);
    }
  }
  const manActlets = new Set(acts.flatMap((a) => a.actlets.filter((x) => x.group?.isPartner && x.name === "Man").map((x) => x.id)));
  const standingIds = standing.map((x) => x.extraId);
  return summarizePersonIntensity(
    contributions
      .filter((c) => c.intensityActs.length > 0 || c.intensityExtras.length > 0)
      .map((c) => ({
        sessionId: c.session.id,
        sessionName: c.session.name,
        date: c.session.date,
        precision: c.session.datePrecision,
        // The session's extras and the person's standing ones not switched off here (2026-11-30)
        extraIds: sessionExtraIds(
          c.intensityExtras.map((e) => e.extraId),
          standingIds,
          c.standingExtrasOff.map((e) => e.extraId),
        ),
        acts: c.intensityActs.map((a) => ({
          actId: a.actId,
          overrides: a.extras,
          bonus: actletBonus(
            a.actlets.map((t) => t.actletId),
            a.media.map((m) => m.actlets.map((x) => x.actletId)),
            actletPoints,
            // The signs marked on each photo for the person (2026-11-30)
            // … and the men's relation where a man takes part (2026-12-03)
            a.media.map(
              (m) =>
                signPoints(c.intensitySigns.filter((x) => x.mediaItemId === m.mediaItemId).map((x) => x.signId), signPointsOf) +
                relationPoints([
                  ...menRelationCandidates(
                    m.actlets.some((x) => manActlets.has(x.actletId)),
                    m.men,
                    c.session.men,
                    c.session.menOnCamera ?? 0,
                    (id) => extraPoints.get(id),
                  ),
                  ...(together.get(`${a.actId}:${m.mediaItemId}`) ?? []).map((id) => extraPoints.get(id)).filter((x): x is number => x !== undefined),
                ]) +
                // … and its presentation there: Exposure × Details through the ladder's matrix (2026-12-04)
                presentationPoints(matrixOf.get(a.actId), m.exposure, m.details),
            ),
            regionIds,
          ),
        })),
      })),
    {
      acts: new Map(acts.map((a) => [a.id, { level: a.level, scenarioId: a.scenarioId }])),
      // Where each does not count: its group's scenarios, or its own without a group; Max counts everywhere
      extras: new Map(
        extras.map(({ scenariosOff, group, ...e }) => [
          e.id,
          { ...e, offIn: e.isMax ? [] : (group ?? { scenariosOff }).scenariosOff.map((o) => o.scenarioId) },
        ]),
      ),
      max,
    },
  );
}

/** A person's evidence photos per act, oldest session first — the showcase on their Intensity tab (3b) */
export async function getPersonActEvidence(personId: string) {
  const rows = await prisma.contributionActMedia.findMany({
    where: { contributionAct: { contribution: { personId } } },
    select: {
      contributionAct: { select: { actId: true } },
      actlets: { select: { actletId: true } },
      mediaItem: {
        select: {
          id: true,
          variants: true,
          fileRef: true,
          focalX: true,
          focalY: true,
          session: { select: { id: true, date: true } },
        },
      },
    },
    orderBy: [{ mediaItem: { session: { date: { sort: "asc", nulls: "last" } } } }, { createdAt: "asc" }],
  });
  const byAct: Record<
    string,
    { id: string; thumbUrl: string; focalX: number | null; focalY: number | null; sessionId: string; actletIds: string[] }[]
  > = {};
  for (const r of rows) {
    const urls = buildPhotoUrls((r.mediaItem.variants ?? {}) as PhotoVariants, r.mediaItem.fileRef);
    (byAct[r.contributionAct.actId] ??= []).push({
      id: r.mediaItem.id,
      thumbUrl: urls.gallery_512 ?? urls.profile_256 ?? urls.original,
      focalX: r.mediaItem.focalX,
      focalY: r.mediaItem.focalY,
      sessionId: r.mediaItem.session.id,
      // The actlets the photo shows the act with (2026-11-29), in a stable order
      actletIds: r.actlets.map((x) => x.actletId).sort(),
    });
  }
  return byAct;
}

export type PersonActEvidence = Awaited<ReturnType<typeof getPersonActEvidence>>;

/**
 * Exposure to check (2026-12-04, round 4): photo acts whose Exposure was carried
 * over from a Pose actlet and not looked at yet — the Atlas work list. Setting it
 * in the card, or confirming here, checks it.
 */
export async function getExposureToCheck() {
  const rows = await prisma.contributionActMedia.findMany({
    where: { exposureChecked: false },
    orderBy: [{ contributionAct: { contribution: { session: { date: "desc" } } } }, { createdAt: "asc" }],
    select: {
      contributionActId: true,
      mediaItemId: true,
      exposure: true,
      details: true,
      mediaItem: { select: { variants: true, fileRef: true, focalX: true, focalY: true } },
      contributionAct: {
        select: {
          act: { select: { name: true, exposureAnchors: true, ladder: { select: { exposureAnchors: true } } } },
          contribution: {
            select: {
              session: { select: { id: true, name: true, date: true, datePrecision: true } },
              person: { select: { id: true, icgId: true, aliases: { where: { isCommon: true }, take: 1, select: { name: true } } } },
            },
          },
        },
      },
    },
  });
  return rows.map((r) => {
    const urls = buildPhotoUrls((r.mediaItem.variants ?? {}) as PhotoVariants, r.mediaItem.fileRef);
    const { act, contribution: c } = r.contributionAct;
    const anchors = parseAnchors(act.exposureAnchors) ?? parseAnchors(act.ladder?.exposureAnchors);
    return {
      contributionActId: r.contributionActId,
      mediaItemId: r.mediaItemId,
      thumbUrl: urls.gallery_512 ?? urls.profile_256 ?? urls.original,
      focalX: r.mediaItem.focalX,
      focalY: r.mediaItem.focalY,
      exposure: r.exposure,
      details: r.details,
      anchor: r.exposure !== null ? (anchors?.[r.exposure] ?? null) : null,
      act: act.name,
      personId: c.person.id,
      person: `${c.person.aliases[0]?.name ?? c.person.icgId} (${c.person.icgId})`,
      sessionId: c.session.id,
      sessionName: c.session.name,
      date: c.session.date,
      datePrecision: c.session.datePrecision,
    };
  });
}

export type ExposureToCheck = Awaited<ReturnType<typeof getExposureToCheck>>;

/** Confirms the carried-over Exposure as it is (2026-12-04) */
export async function confirmExposure(links: { contributionActId: string; mediaItemId: string }[]) {
  for (const l of links) await prisma.contributionActMedia.updateMany({ where: l, data: { exposureChecked: true } });
}
