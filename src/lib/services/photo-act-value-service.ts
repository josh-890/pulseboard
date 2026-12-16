import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { intensityCap } from "@/lib/intensity";
import { parseConditions } from "@/lib/modifier-conditions";
import { getIntensityMax } from "@/lib/services/intensity-catalog-service";
import { abuseFrameValue, counterRoleOf, photoActValue, valueContextOf, type DescriptionPoints, type ValueStrand } from "@/lib/photo-act-value";
import type { PhotoActRoleName } from "@/lib/intensity-spheres";
import { describeLoad, objectLoad, OBJECT_SCALE_KEY, parseObjectScale, type IntensityObjectLike, type ObjectScale } from "@/lib/intensity-objects";
import { CONNECTION_BONUS_KEY, contactCatalogOf, fillsHerOpening, parseConnectionBonus, photoConnections, type ContactCatalog } from "@/lib/contact-value";

// Values of photo acts (ADR-0036 round 6, S2): per woman per act, then her session value (the highest act; the Max
// extra sets Max), a set's value per woman (acts on its photos, plus photo-less acts of its sessions) and a person's
// peak. Signs on the photo and the session's extras (her own, standing traits not switched off, the relation of the
// men in the act) are added; an extra off in the act's sphere does not count. Relation between women from the
// Connections follows with the views (S5).

export type PhotoActValueRow = {
  photoActId: string;
  mediaItemId: string | null;
  strandId: string;
  role: PhotoActRoleName;
  value: number;
  parts: string[];
};
export type ContributionSphereValues = {
  contributionId: string;
  personId: string;
  acts: PhotoActValueRow[];
  /** The highest act, or Max with the Max extra; null without acts */
  sessionValue: number | null;
};

type Db = Prisma.TransactionClient | typeof prisma;

type ValueCatalogue = {
  strands: Map<string, ValueStrand & { sphere: string }>;
  fillings: Map<string, number>;
  objects: Map<string, IntensityObjectLike & { name: string }>;
  scale: ObjectScale;
  contacts: ContactCatalog;
  description: DescriptionPoints;
};

async function loadStrands(db: Db = prisma): Promise<ValueCatalogue> {
  const [rows, fillings, objects, scaleRow, sites, actions, siteActions, bonusRow, moodPoints, focusSites, publicGrades, marks] = await Promise.all([
    db.intensityStrand.findMany({
      include: {
        steps: { select: { id: true, code: true, name: true, sortOrder: true, valueSelf: true, valueReceives: true, valueGives: true, manBonus: true, anusPoints: true, includesSize: true } },
        modifiers: { include: { options: { select: { id: true, name: true, points: true, pointsGiver: true, pointsReceiver: true, pointsGiverMan: true } } } },
      },
    }),
    db.intensityFilling.findMany({ select: { id: true, loadPoints: true } }),
    db.intensityObject.findMany({ select: { id: true, name: true, kind: true, diameterCm: true, form: true, texture: true, weird: true } }),
    db.setting.findUnique({ where: { key: OBJECT_SCALE_KEY } }),
    db.intensitySite.findMany({ select: { id: true, name: true, opening: true, depthReach: true, depthPoints: true } }),
    db.intensityAction.findMany({ select: { id: true, name: true, fills: true, extraGroups: { select: { options: { select: { id: true, name: true, points: true, pointsGiver: true } } } } } }),
    db.intensitySiteAction.findMany({ select: { siteId: true, actionId: true, points: true, pointsGiver: true, matrix: true } }),
    db.setting.findUnique({ where: { key: CONNECTION_BONUS_KEY } }),
    db.intensityMoodPoints.findMany({ select: { moodId: true, strandId: true, points: true, stepIds: true, mood: { select: { name: true } } } }),
    db.intensitySite.findMany({ where: { focusPoints: { not: null } }, select: { id: true, name: true, focusPoints: true } }),
    db.intensityExtra.findMany({ select: { id: true, name: true, points: true } }),
    db.intensityMark.findMany({ select: { id: true, name: true, points: { select: { strandId: true, siteId: true, pointsSelf: true, pointsReceives: true, pointsGives: true } } } }),
  ]);
  const markOf = new Map(marks.map((m) => [m.id, { name: m.name, rows: m.points.map((r) => ({ strandId: r.strandId, siteId: r.siteId, self: r.pointsSelf ?? 0, receives: r.pointsReceives ?? 0, gives: r.pointsGives ?? 0 })) }]));
  const moodKey = new Map(moodPoints.map((m) => [`${m.moodId}|${m.strandId}`, m]));
  const focusOf = new Map(focusSites.map((x) => [x.id, x]));
  const publicOf = new Map(publicGrades.map((x) => [x.id, x]));
  const description: DescriptionPoints = {
    mood: (moodId, strandId, stepId) => {
      const m = moodKey.get(`${moodId}|${strandId}`);
      if (!m || m.points == null || (m.stepIds.length && (!stepId || !m.stepIds.includes(stepId)))) return null;
      return { name: m.mood.name, points: m.points };
    },
    focus: (siteId) => { const f = focusOf.get(siteId); return f?.focusPoints != null ? { name: f.name, points: f.focusPoints } : null; },
    public: (id) => { const x = publicOf.get(id); return x ? { name: x.name, points: x.points } : null; },
    mark: (id) => markOf.get(id) ?? null,
  };
  const strands = new Map(rows.map((s) => [s.id, {
    id: s.id,
    name: s.name,
    sphere: s.sphere,
    kind: s.kind,
    matrix: Array.isArray(s.matrix) ? (s.matrix as number[][]) : null,
    matrixDefault: { exposure: s.defaultExposure, details: s.defaultDetails },
    steps: s.steps,
    modifiers: s.modifiers.map((m) => ({ id: m.id, name: m.name, kind: m.kind, load: m.load, giverOnly: m.giverOnly, stepIds: m.stepIds, conditions: parseConditions(m.conditions), options: m.options })),
    objectPicker: s.objectPicker,
    anusPoints: s.anusPoints,
    usesContacts: s.usesContacts,
  }]));
  const scale = parseObjectScale(scaleRow?.value);
  const objectMap = new Map(objects.map((o) => [o.id, o]));
  const contacts = contactCatalogOf(
    { sites, actions, siteActions, bonus: parseConnectionBonus(bonusRow?.value) },
    (id, opening) => {
      const o = objectMap.get(id);
      if (!o) return { points: 0, label: "object" };
      const l = objectLoad(o, opening, scale);
      return { points: l.points, label: `${o.name} (${describeLoad(o, opening, l, scale)})` };
    },
    (id) => objectMap.get(id)?.name ?? "object",
    (id) => objectMap.get(id)?.kind === "BODY",
  );
  return {
    strands,
    fillings: new Map(fillings.map((f) => [f.id, f.loadPoints])),
    objects: objectMap,
    scale,
    contacts,
    description,
  };
}

/** A stored contact as the engine reads it */
export function contactLikeOf(c: {
  actorContributionId: string | null; actorManPosition: number | null; targetContributionId: string | null; targetManPosition: number | null;
  siteId: string; actionId: string; objectId: string | null; instrument: string | null; extraOptionIds: string[]; depth?: string | null;
}) {
  const ref = (w: string | null, m: number | null) => (w ? { woman: w } : { man: m ?? 0 });
  return {
    actor: ref(c.actorContributionId, c.actorManPosition), target: ref(c.targetContributionId, c.targetManPosition),
    siteId: c.siteId, actionId: c.actionId, objectId: c.objectId, instrument: c.instrument, extraOptionIds: c.extraOptionIds, depth: c.depth ?? null,
  };
}

/** Every rated woman of the given sessions with her acts and values */
/** `db`: a transaction sees its own writes (the data scripts' dry runs) */
export async function getSphereValues(sessionIds: string[], db: Db = prisma): Promise<Map<string, ContributionSphereValues[]>> {
  const out = new Map<string, ContributionSphereValues[]>();
  if (!sessionIds.length) return out;
  const [catalogue, max, acts, contributions, men] = await Promise.all([
    loadStrands(db),
    getIntensityMax(),
    db.photoAct.findMany({
      where: { sessionId: { in: sessionIds } },
      include: {
        participants: { include: { options: { select: { optionId: true } } } },
        men: { select: { position: true } },
        options: { select: { optionId: true } },
        fills: { select: { opening: true, manPosition: true, fillingId: true, objectId: true, contributionId: true } },
        contacts: { orderBy: { sortOrder: "asc" } },
        abuseStep: { select: { valueSelf: true, valueReceives: true, valueGives: true, anusPoints: true, frameSurcharge: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    db.sessionContribution.findMany({
      where: { sessionId: { in: sessionIds } },
      select: {
        id: true, sessionId: true, personId: true,
        intensityExtras: { select: { extra: { select: { id: true, points: true, isMax: true, spheresOff: { select: { sphere: true } } } } } },
        standingExtrasOff: { select: { extraId: true } },
        person: { select: { intensityStandingExtras: { select: { extra: { select: { id: true, points: true, spheresOff: { select: { sphere: true } } } } } } } },
      },
    }),
    db.sessionMan.findMany({ where: { sessionId: { in: sessionIds } }, select: { sessionId: true, position: true, relationExtra: { select: { points: true } } } }),
  ]);
  const { strands } = catalogue;
  const cap = intensityCap(max);
  const vctx = { ...valueContextOf(cap, catalogue), contacts: catalogue.contacts, description: catalogue.description };

  const mediaIds = [...new Set(acts.flatMap((a) => (a.mediaItemId ? [a.mediaItemId] : [])))];
  const signs = mediaIds.length
    ? await db.contributionMediaSign.findMany({ where: { mediaItemId: { in: mediaIds } }, select: { contributionId: true, mediaItemId: true, sign: { select: { points: true } } } })
    : [];
  const signPoints = new Map<string, number>();
  for (const s of signs) signPoints.set(`${s.contributionId}:${s.mediaItemId}`, (signPoints.get(`${s.contributionId}:${s.mediaItemId}`) ?? 0) + s.sign.points);
  const relationOf = new Map(men.map((m) => [`${m.sessionId}:${m.position}`, m.relationExtra?.points ?? 0]));
  const contribById = new Map(contributions.map((c) => [c.id, c]));

  const rows = new Map<string, ContributionSphereValues>();
  for (const c of contributions) rows.set(c.id, { contributionId: c.id, personId: c.personId, acts: [], sessionValue: null });

  // The opening rule per person (2026-12-15): on a described photo, openings / partners at once count across all its acts
  // for her, once, on her strongest opening act — a first pass values every act without them, the second adds them there
  const described = acts.filter((a) => a.descriptionId && a.mediaItemId);
  const photoContacts = new Map<string, ReturnType<typeof contactLikeOf>[]>();
  for (const a of described) photoContacts.set(a.mediaItemId!, [...(photoContacts.get(a.mediaItemId!) ?? []), ...a.contacts.map(contactLikeOf)]);
  const strongest = new Map<string, { actId: string; value: number }>();
  const connectionsOf = (a: (typeof acts)[number], w: string): "none" | { openings: number; partners: number } | undefined => {
    if (!a.descriptionId || !a.mediaItemId || !vctx.contacts) return undefined;
    return strongest.get(`${a.mediaItemId}|${w}`)?.actId === a.id ? photoConnections(photoContacts.get(a.mediaItemId) ?? [], w, vctx.contacts) : "none";
  };
  for (const pass of [1, 2] as const) {
  if (pass === 2) for (const r of rows.values()) r.acts = [];
  for (const a of acts) {
    const strand = strands.get(a.strandId);
    if (!strand) continue;
    const menPos = a.men.map((m) => m.position);
    const relation = menPos.length ? Math.max(...menPos.map((p) => relationOf.get(`${a.sessionId}:${p}`) ?? 0)) : 0;
    for (const p of a.participants) {
      const c = contribById.get(p.contributionId);
      if (!c) continue;
      const counts = (x: { spheresOff: { sphere: string }[] }) => !x.spheresOff.some((o) => o.sphere === strand.sphere);
      const own = c.intensityExtras.map((e) => e.extra).filter((e) => !e.isMax && counts(e)).reduce((s, e) => s + e.points, 0);
      const off = new Set(c.standingExtrasOff.map((o) => o.extraId));
      const standing = c.person.intensityStandingExtras.map((e) => e.extra).filter((e) => !off.has(e.id) && counts(e)).reduce((s, e) => s + e.points, 0);
      const abuseValue = a.abuseStep ? abuseFrameValue(a.abuseStep, p.role) : null;
      const v = photoActValue(strand, {
        stepId: a.stepId, men: menPos, optionIds: a.options.map((o) => o.optionId), fills: a.fills, objectId: a.objectId,
        exposure: a.exposure, details: a.details, mouthDeep: a.mouthDeep,
        abuse: abuseValue != null ? { value: abuseValue, dehumanising: a.dehumanising, anusPoints: a.abuseStep?.anusPoints ?? null, surcharge: a.abuseStep?.frameSurcharge ?? 0 } : null,
        contacts: a.contacts.map(contactLikeOf), inTurn: a.inTurn,
        focus: a.focusContributionId && a.focusSiteId ? { contributionId: a.focusContributionId, siteId: a.focusSiteId } : null, publicId: a.publicId,
        connections: pass === 1 ? (a.descriptionId ? "none" : undefined) : connectionsOf(a, p.contributionId),
      }, {
        role: p.role,
        contributionId: p.contributionId,
        placeStepId: p.placeStepId,
        optionIds: p.options.map((o) => o.optionId),
        counterRole: counterRoleOf(p.role, menPos.length, a.participants.filter((o) => o.contributionId !== p.contributionId).map((o) => o.role)),
        signPoints: a.mediaItemId ? (signPoints.get(`${p.contributionId}:${a.mediaItemId}`) ?? 0) : 0,
        extraPoints: own + standing + (p.role !== "SELF" ? relation : 0),
        aroused: p.aroused, moodId: p.moodId, markIds: p.markIds,
      }, vctx);
      const row = rows.get(p.contributionId)!;
      row.acts.push({ photoActId: a.id, mediaItemId: a.mediaItemId, strandId: a.strandId, role: p.role, value: v.value, parts: v.parts });
      if (pass === 1 && a.descriptionId && a.mediaItemId && strand.usesContacts && vctx.contacts && fillsHerOpening(a.contacts.map(contactLikeOf), p.contributionId, vctx.contacts)) {
        const k = `${a.mediaItemId}|${p.contributionId}`;
        const had = strongest.get(k);
        if (!had || v.value > had.value) strongest.set(k, { actId: a.id, value: v.value });
      }
    }
  }
  }
  for (const c of contributions) {
    const row = rows.get(c.id)!;
    const hasMax = c.intensityExtras.some((e) => e.extra.isMax);
    row.sessionValue = hasMax ? max : row.acts.length ? Math.max(...row.acts.map((x) => x.value)) : null;
    if (row.sessionValue == null && !row.acts.length) continue;
    const list = out.get(c.sessionId) ?? [];
    list.push(row);
    out.set(c.sessionId, list);
  }
  return out;
}

/** A set's value per woman: acts on its photos, plus the photo-less acts of its sessions */
export async function getSetSphereValues(setId: string): Promise<{ personId: string; value: number }[]> {
  const [sessions, photos] = await Promise.all([
    prisma.setSession.findMany({ where: { setId }, select: { sessionId: true } }),
    prisma.setMediaItem.findMany({ where: { setId }, select: { mediaItemId: true } }),
  ]);
  const inSet = new Set(photos.map((p) => p.mediaItemId));
  const values = await getSphereValues(sessions.map((s) => s.sessionId));
  const best = new Map<string, number>();
  for (const rows of values.values()) for (const r of rows) for (const a of r.acts) {
    if (a.mediaItemId && !inSet.has(a.mediaItemId)) continue;
    best.set(r.personId, Math.max(best.get(r.personId) ?? 0, a.value));
  }
  return [...best].map(([personId, value]) => ({ personId, value }));
}

/** A person's peak over her sessions, and the session it comes from */
export async function getPersonSpherePeak(personId: string): Promise<{ value: number; sessionId: string } | null> {
  const sessions = await prisma.sessionContribution.findMany({ where: { personId }, select: { sessionId: true } });
  const values = await getSphereValues([...new Set(sessions.map((s) => s.sessionId))]);
  let peak: { value: number; sessionId: string } | null = null;
  for (const [sessionId, rows] of values) for (const r of rows) {
    if (r.personId !== personId || r.sessionValue == null) continue;
    if (!peak || r.sessionValue > peak.value) peak = { value: r.sessionValue, sessionId };
  }
  return peak;
}

/** What the card needs to preview values: each woman's extras per sphere (own + standing − off; Max apart), the men's
 * relation by M-position, the cap and Max */
export type RatingContext = {
  cap: number;
  max: number;
  extras: Record<string, { bySphere: Record<string, number>; hasMax: boolean }>;
  menRelation: Record<number, number>;
};
export async function getRatingContext(sessionId: string): Promise<RatingContext> {
  const [max, contributions, men] = await Promise.all([
    getIntensityMax(),
    prisma.sessionContribution.findMany({
      where: { sessionId },
      select: {
        id: true,
        intensityExtras: { select: { extra: { select: { id: true, points: true, isMax: true, spheresOff: { select: { sphere: true } } } } } },
        standingExtrasOff: { select: { extraId: true } },
        person: { select: { intensityStandingExtras: { select: { extra: { select: { id: true, points: true, spheresOff: { select: { sphere: true } } } } } } } },
      },
    }),
    prisma.sessionMan.findMany({ where: { sessionId }, select: { position: true, relationExtra: { select: { points: true } } } }),
  ]);
  const spheres = ["DISPLAY", "USE", "SEXUAL", "ABUSE"];
  const extras: RatingContext["extras"] = {};
  for (const c of contributions) {
    const off = new Set(c.standingExtrasOff.map((o) => o.extraId));
    const all = [
      ...c.intensityExtras.map((e) => e.extra).filter((e) => !e.isMax),
      ...c.person.intensityStandingExtras.map((e) => e.extra).filter((e) => !off.has(e.id)),
    ];
    extras[c.id] = {
      bySphere: Object.fromEntries(spheres.map((sp) => [sp, all.filter((e) => !e.spheresOff.some((o) => o.sphere === sp)).reduce((s, e) => s + e.points, 0)])),
      hasMax: c.intensityExtras.some((e) => e.extra.isMax),
    };
  }
  return { cap: intensityCap(max), max, extras, menRelation: Object.fromEntries(men.map((m) => [m.position, m.relationExtra?.points ?? 0])) };
}

/**
 * The value cache (ADR-0036 round 6, S5): her value of each photo act, written to `PhotoActParticipant.value` by the
 * one value (photoActValue). Called after every change that moves a value — an act saved or deleted, a sign, her
 * extras or traits, the men's relation — for the sessions touched, and with no argument after a catalogue change
 * (Max, an extra's or a sign's points, strands and steps), which rewrites every session's values.
 */
export async function recomputeSphereValues(sessionIds?: string[]): Promise<number> {
  const ids = sessionIds
    ? [...new Set(sessionIds)]
    : (await prisma.photoAct.findMany({ distinct: ["sessionId"], select: { sessionId: true } })).map((s) => s.sessionId);
  let written = 0;
  for (let i = 0; i < ids.length; i += 200) {
    const values = await getSphereValues(ids.slice(i, i + 200));
    const acts: string[] = [], contributions: string[] = [], vals: number[] = [];
    for (const rows of values.values()) for (const r of rows) for (const a of r.acts) {
      acts.push(a.photoActId);
      contributions.push(r.contributionId);
      vals.push(a.value);
    }
    if (!acts.length) continue;
    written += await prisma.$executeRaw`
      UPDATE "PhotoActParticipant" p SET value = v.value
        FROM unnest(${acts}::text[], ${contributions}::text[], ${vals}::float8[]) AS v(act, contribution, value)
       WHERE p."photoActId" = v.act AND p."contributionId" = v.contribution AND p.value IS DISTINCT FROM v.value`;
  }
  return written;
}

/** The sessions a person takes part in — for her traits */
export async function recomputeSphereValuesOfPerson(personId: string): Promise<void> {
  const rows = await prisma.sessionContribution.findMany({ where: { personId }, select: { sessionId: true } });
  await recomputeSphereValues(rows.map((r) => r.sessionId));
}

/** Each woman's value here from the cache (the sidebar summaries, S5b): her highest act — on a set only acts on its
 * photos or on no photo — or Max with the Max extra; with the act it comes from */
export type SphereSummary = Record<string, { value: number; act: string | null }>;
export async function getSphereSummary(sessionIds: string[], setId?: string): Promise<SphereSummary> {
  if (!sessionIds.length) return {};
  const [rows, maxed, max] = await Promise.all([
    prisma.photoActParticipant.findMany({
      where: {
        value: { not: null },
        photoAct: {
          sessionId: { in: sessionIds },
          ...(setId && { OR: [{ mediaItemId: null }, { mediaItem: { setMediaItems: { some: { setId } } } }] }),
        },
      },
      select: {
        contributionId: true,
        value: true,
        photoAct: { select: { strand: { select: { name: true, sphere: true } }, step: { select: { name: true } }, abuseStep: { select: { name: true } } } },
      },
    }),
    prisma.contributionExtra.findMany({ where: { extra: { isMax: true }, contribution: { sessionId: { in: sessionIds } } }, select: { contributionId: true } }),
    getIntensityMax(),
  ]);
  const out: SphereSummary = {};
  const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
  for (const r of rows) {
    if (out[r.contributionId] && out[r.contributionId]!.value >= r.value!) continue;
    const a = r.photoAct;
    out[r.contributionId] = {
      value: r.value!,
      act: `${title(a.strand.sphere)} · ${a.strand.name}${a.step ? ` · ${a.step.name}` : ""}${a.abuseStep ? ` + ${a.abuseStep.name}` : ""}`,
    };
  }
  for (const m of maxed) out[m.contributionId] = { value: max, act: "Max" };
  return out;
}

/** The gallery in the spheres model (S5b): photo id → each woman's acts there with her cached value; photo-less acts
 * per contribution apart */
export async function getPhotoSphereActs(sessionIds: string[]): Promise<{
  byPhoto: Record<string, { contributionId: string; value: number; act: string }[]>;
  noPhoto: Record<string, { contributionId: string; value: number; act: string }[]>;
}> {
  const byPhoto: Record<string, { contributionId: string; value: number; act: string }[]> = {};
  const noPhoto: Record<string, { contributionId: string; value: number; act: string }[]> = {};
  if (!sessionIds.length) return { byPhoto, noPhoto };
  const rows = await prisma.photoActParticipant.findMany({
    where: { value: { not: null }, photoAct: { sessionId: { in: sessionIds } } },
    select: {
      contributionId: true,
      value: true,
      photoAct: { select: { mediaItemId: true, strand: { select: { name: true, sphere: true } }, step: { select: { name: true } }, abuseStep: { select: { name: true } } } },
    },
  });
  const title = (x: string) => x.charAt(0) + x.slice(1).toLowerCase();
  for (const r of rows) {
    const a = r.photoAct;
    const entry = {
      contributionId: r.contributionId,
      value: r.value!,
      act: `${title(a.strand.sphere)} · ${a.strand.name}${a.step ? ` · ${a.step.name}` : ""}${a.abuseStep ? ` + ${a.abuseStep.name}` : ""}`,
    };
    if (a.mediaItemId) (byPhoto[a.mediaItemId] ??= []).push(entry);
    else (noPhoto[r.contributionId] ??= []).push(entry);
  }
  return { byPhoto, noPhoto };
}
