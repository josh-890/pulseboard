import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import {
  abuseRank,
  deriveActs,
  strandNameOf,
  resolveDescription,
  type DeriveCatalogue,
  type DerivedAct,
  type PersonRef,
  type ResolvedDescription,
  type RuleKind,
  type SceneFrames,
  type Sentence,
  type StoredDescription,
} from "@/lib/scene-derive";
import { recomputeSphereValues } from "@/lib/services/photo-act-value-service";

// The scene description's cache (S2b, 2026-12-14 — plan ~/.claude/plans/be-my-senior-software-parallel-stallman.md):
// a description (of a photo, or of a Szene) is the SOURCE; its acts are derived (src/lib/scene-derive.ts) and written
// as PhotoAct rows with descriptionId — a cache every reader reads as before. Writing a description's cache replaces
// its derived acts and, on a photo, any hand-made acts left on it ("described or old, never mixed"); the values are
// recomputed after. A catalogue change that alters the derivation marks descriptions stale: previewRederive shows
// before → after, rederive writes.

type Db = Prisma.TransactionClient | typeof prisma;

/** The catalogue as the derivation and the writer read it */
export type SceneCatalogue = DeriveCatalogue & {
  strandId: Map<string, string>;
  /** "strand|code" → step id */
  stepId: Map<string, string>;
  /** a BODY object by lower-case name — the means' load at an opening (2 fingers, fist, penis …) */
  bodyObject: Map<string, string>;
  stepSort: Map<string, number>;
  /** "strand|modifier|option" → modifier option id (the options a description implies) */
  optionId: Map<string, string>;
};

export async function loadSceneCatalogue(db: Db = prisma): Promise<SceneCatalogue> {
  const [sites, actions, objects, strands, roles, loads, marks] = await Promise.all([
    db.intensitySite.findMany({ select: { id: true, name: true, closeness: true, opening: true } }),
    db.intensityAction.findMany({ select: { id: true, name: true, bringsAbuseStepId: true, family: { select: { rule: true } } } }),
    db.intensityObject.findMany({ select: { id: true, name: true, kind: true } }),
    db.intensityStrand.findMany({ select: { id: true, name: true, steps: { select: { id: true, code: true, sortOrder: true, valueReceives: true } } } }),
    db.intensityPlayedRole.findMany({ select: { id: true, leads: true } }),
    db.intensitySiteAction.findMany({ where: { points: { not: 0 } }, select: { siteId: true, actionId: true } }),
    db.intensityMark.findMany({ select: { id: true, bringsAbuseStepId: true } }),
  ]);
  const modifiers = await db.intensityModifier.findMany({ select: { name: true, strand: { select: { name: true } }, options: { select: { id: true, name: true } } } });
  // the verbs' options by name (2026-12-16 — the derivation reads "Amount" off a sentence into the Finish modifier)
  const extraOptions = await db.intensityActionExtraOption.findMany({ select: { id: true, name: true, group: { select: { name: true } } } });
  const steps: DeriveCatalogue["steps"] = {};
  const stepId = new Map<string, string>(), stepSort = new Map<string, number>();
  for (const s0 of strands) for (const t of s0.steps) {
    const s = { ...s0, name: strandNameOf(s0.name) };
    steps[t.id] = { strand: s.name, code: t.code, sortOrder: t.sortOrder, canReceive: t.valueReceives != null, value: t.valueReceives };
    stepId.set(`${s.name}|${t.code}`, t.id);
    stepSort.set(t.id, t.sortOrder);
  }
  return {
    ports: Object.fromEntries(sites.map((s) => [s.id, { name: s.name, closeness: s.closeness, opening: s.opening === "PUSSY" || s.opening === "ANUS" || s.opening === "MOUTH" ? s.opening : null }])),
    actions: Object.fromEntries(actions.map((a) => [a.id, { name: a.name, rule: (a.family?.rule ?? null) as RuleKind | null, brings: a.bringsAbuseStepId }])),
    loads: new Set(loads.map((l) => `${l.siteId}|${l.actionId}`)),
    marks: Object.fromEntries(marks.map((m) => [m.id, { brings: m.bringsAbuseStepId }])),
    extras: Object.fromEntries(extraOptions.map((o) => [o.id, { group: o.group.name, name: o.name }])),
    // a sentence's result "marks" (welts, discolouring) brings B2 Marks
    resultFrames: Object.fromEntries(strands.flatMap((st) => st.steps.filter((t) => t.code === "B2").map((t) => ["marks", t.id] as const))),
    objects: Object.fromEntries(objects.map((o) => [o.id, { name: o.name }])),
    steps,
    canReceive: (strand, code) => {
      const id = code ? stepId.get(`${strand}|${code}`) : undefined;
      return id ? steps[id]!.canReceive : true;
    },
    playedRoles: Object.fromEntries(roles.map((r) => [r.id, { leads: r.leads === "A" || r.leads === "B" ? r.leads : null }])),
    strandId: new Map(strands.map((s) => [strandNameOf(s.name), s.id])),
    stepId,
    bodyObject: new Map(objects.filter((o) => o.kind === "BODY").map((o) => [o.name.toLowerCase(), o.id])),
    stepSort,
    optionId: new Map(modifiers.flatMap((m) => m.options.map((o) => [`${strandNameOf(m.strand.name)}|${m.name}|${o.name}`, o.id] as const))),
  };
}

const ref = (w: string | null, m: number | null, someone = false): PersonRef | null => (w ? { w } : m != null ? { m } : someone ? { someone: true } : null);

const SENTENCE_SELECT = {
  id: true, fromContributionId: true, fromManPosition: true, fromSomeone: true, fromMenCount: true, toMenCount: true, fromSiteId: true, objectId: true, size: true, fluid: true,
  toContributionId: true, toManPosition: true, toSiteId: true, actionId: true, leads: true, depth: true, manners: true, result: true,
  gradeStepId: true, extraOptionIds: true, sits: true,
} as const;
type SentenceRow = Prisma.DescriptionSentenceGetPayload<{ select: typeof SENTENCE_SELECT }>;

function sentenceOf(r: SentenceRow): Sentence {
  return {
    id: r.id, from: r.fromMenCount != null ? { men: r.fromMenCount } : ref(r.fromContributionId, r.fromManPosition, r.fromSomeone), fromSiteId: r.fromSiteId, objectId: r.objectId, size: r.size, fluid: r.fluid,
    to: r.toMenCount != null ? { men: r.toMenCount } : ref(r.toContributionId, r.toManPosition) ?? { someone: true }, toSiteId: r.toSiteId, actionId: r.actionId, leads: r.leads, depth: r.depth,
    manners: r.manners, result: r.result, gradeStepId: r.gradeStepId, extraOptionIds: r.extraOptionIds, sits: r.sits,
  };
}

const DESCRIPTION_INCLUDE = {
  sentences: { orderBy: { sortOrder: "asc" }, select: SENTENCE_SELECT },
  persons: true,
} as const;
type DescriptionRow = Prisma.PhotoDescriptionGetPayload<{ include: typeof DESCRIPTION_INCLUDE }>;

function storedOf(d: DescriptionRow): StoredDescription {
  return {
    sentences: d.sentences.map(sentenceOf),
    persons: d.persons.map((p) => ({ ref: ref(p.contributionId, p.manPosition) ?? { someone: true }, aroused: p.aroused, visibleSigns: p.visibleSigns, moodId: p.moodId, abuseStepId: p.abuseStepId, markIds: p.markIds, marksOff: p.marksOff })),
    focus: d.focusContributionId && d.focusSiteId ? { w: d.focusContributionId, siteId: d.focusSiteId } : null,
    exposure: d.exposure, details: d.details, publicId: d.publicId, sitsOff: d.sitsOff,
  };
}

/** The Szene a description belongs to: its own (a Szene description), the photo's assignment, else Szene 1 (if made) */
async function sceneFor(db: Db, d: { sessionId: string; mediaItemId: string | null; sceneId: string | null }): Promise<string | null> {
  if (d.sceneId) return d.sceneId;
  if (d.mediaItemId) {
    const a = await db.sceneAssignment.findUnique({ where: { mediaItemId: d.mediaItemId }, select: { sceneId: true } });
    if (a) return a.sceneId;
  }
  return (await db.sessionScene.findUnique({ where: { sessionId_number: { sessionId: d.sessionId, number: 1 } }, select: { id: true } }))?.id ?? null;
}

async function framesFor(db: Db, d: { sessionId: string; mediaItemId: string | null; sceneId: string | null }): Promise<SceneFrames> {
  const sceneId = await sceneFor(db, d);
  const [session, scene] = await Promise.all([
    db.session.findUniqueOrThrow({ where: { id: d.sessionId }, select: { scenePublicId: true } }),
    sceneId ? db.sessionScene.findUnique({
      where: { id: sceneId },
      include: { absent: true, played: true, moods: true, marks: true, description: { include: { sentences: { where: { sits: true }, select: SENTENCE_SELECT } } } },
    }) : null,
  ]);
  return {
    // a Szene's own description has no "sits" to take over
    sceneDescription: scene?.description && !d.sceneId ? { sentences: scene.description.sentences.map(sentenceOf) } : null,
    publicId: scene?.publicId ?? null,
    sessionPublicId: session.scenePublicId,
    moods: Object.fromEntries((scene?.moods ?? []).map((m) => [m.contributionId, m.moodId])),
    marks: (scene?.marks ?? []).reduce<Record<string, string[]>>((o, m) => ({ ...o, [m.contributionId]: [...(o[m.contributionId] ?? []), m.markId] }), {}),
    absent: (scene?.absent ?? []).flatMap((a) => { const r = ref(a.contributionId, a.manPosition); return r ? [r] : []; }),
    played: (scene?.played ?? []).flatMap((p) => {
      const a = ref(p.aContributionId, p.aManPosition), b = ref(p.bContributionId, p.bManPosition);
      return a && b ? [{ roleId: p.roleId, a, b }] : [];
    }),
  };
}

/** A description resolved and derived — nothing written */
export async function deriveDescription(descriptionId: string, db: Db = prisma, cat?: SceneCatalogue): Promise<{ resolved: ResolvedDescription; acts: DerivedAct[]; row: DescriptionRow }> {
  const c = cat ?? (await loadSceneCatalogue(db));
  const row = await db.photoDescription.findUniqueOrThrow({ where: { id: descriptionId }, include: DESCRIPTION_INCLUDE });
  const resolved = resolveDescription(storedOf(row), await framesFor(db, row), c);
  return { resolved, acts: deriveActs(resolved, c), row };
}

/** The means as a catalogue object for the load at an opening: the object held, else the BODY object of its size or port */
function meansObject(cat: SceneCatalogue, s: Sentence): string | null {
  if (s.objectId) return s.objectId;
  const size = s.size?.toLowerCase();
  if (size) return cat.bodyObject.get(size) ?? (size === "hand" ? cat.bodyObject.get("hand (to the knuckles)") : undefined) ?? null;
  const port = s.fromSiteId ? cat.ports[s.fromSiteId]?.name : undefined;
  if (port === "Penis") return cat.bodyObject.get("penis") ?? null;
  if (port === "Feet") return cat.bodyObject.get("foot") ?? null;
  return null;
}

const OPENINGS = new Set(["PUSSY", "ANUS", "MOUTH"]);

/**
 * Writes a description's cache in the transaction: its derived acts replace the old ones (and, on a photo, hand-made
 * acts left there; on Szene 1's description, hand-made session acts without a photo). Returns what was written and
 * the notes; recompute the session's values after the commit.
 */
export async function writeDescriptionCacheInTx(tx: Prisma.TransactionClient, descriptionId: string, cat: SceneCatalogue): Promise<{ written: number; notes: string[] }> {
  const { acts, row } = await deriveDescription(descriptionId, tx, cat);
  const notes: string[] = [];
  await tx.photoAct.deleteMany({ where: { descriptionId } });
  if (row.mediaItemId) await tx.photoAct.deleteMany({ where: { mediaItemId: row.mediaItemId, descriptionId: null } });
  else if (row.sceneId) {
    const scene = await tx.sessionScene.findUniqueOrThrow({ where: { id: row.sceneId }, select: { number: true } });
    if (scene.number === 1) await tx.photoAct.deleteMany({ where: { sessionId: row.sessionId, mediaItemId: null, descriptionId: null } });
  }
  let written = 0;
  // the modifier options a description implies (Passed on, In a group) — skipped where the catalogue lacks them
  const optionIdsOf = (strand: string, names: string[] | undefined) =>
    (names ?? []).flatMap((n) => { const id = cat.optionId.get(`${strand}|${n}`); if (!id) notes.push(`no option “${n}” on ${strand}`); return id ? [id] : []; });
  for (const a of acts) {
    if (a.strand === "—") { notes.push(...a.notes); continue; }
    const strandId = cat.strandId.get(a.strand);
    if (!strandId) { notes.push(`no strand “${a.strand}” in the catalogue`); continue; }
    const stepId = a.stepCode ? cat.stepId.get(`${a.strand}|${a.stepCode}`) : null;
    if (a.stepCode && !stepId) { notes.push(`no step ${a.stepCode} in “${a.strand}”`); continue; }
    // the act's frame: the highest of its women's, by the frame's value (S5 — the steps live in three strands)
    const abuse = Object.values(a.abuse).sort((x, y) => abuseRank(cat, y) - abuseRank(cat, x))[0] ?? null;
    const women = Object.entries(a.roles);
    const aroused = new Set(a.arousal);
    const fills = a.sentences.flatMap((s) => {
      const o = cat.ports[s.toSiteId]?.opening;
      const action = cat.actions[s.actionId];
      if (!o || !OPENINGS.has(o) || action?.rule !== "INSERT" || action.name === "expel" || !("w" in s.to)) return [];
      const man = s.from && "m" in s.from ? s.from.m : null;
      const woman = s.from && "w" in s.from && s.from.w !== s.to.w ? s.from.w : null;
      return [{ opening: o as "PUSSY" | "ANUS" | "MOUTH", manPosition: man, objectId: meansObject(cat, s), contributionId: woman }];
    });
    await tx.photoAct.create({
      data: {
        sessionId: row.sessionId, mediaItemId: row.mediaItemId, strandId, stepId: stepId ?? null, descriptionId,
        exposure: a.exposure, details: a.details, exposureChecked: row.exposureChecked,
        abuseStepId: abuse, templateId: row.templateId, inTurn: a.inTurn ?? null, isAnchor: row.anchors.includes(`${a.strand} · ${a.stepCode ?? ""}`.trim()),
        focusContributionId: a.focus?.w ?? null, focusSiteId: a.focus?.siteId ?? null, publicId: a.publicId,
        participants: { create: women.map(([w, role]) => ({
          contributionId: w, role, aroused: aroused.has(w), moodId: a.moods[w] ?? null, markIds: a.marks?.[w] ?? [],
          options: { create: optionIdsOf(a.strand, a.personOptions?.[w]).map((optionId) => ({ optionId })) },
        })) },
        options: { create: optionIdsOf(a.strand, a.options).map((optionId) => ({ optionId })) },
        men: { create: a.men.map((position) => ({ position })) },
        fills: { create: fills },
        contacts: {
          create: a.sentences.flatMap((s, i) => {
            if (!("w" in s.to) && !("m" in s.to)) return [];
            // nobody (an object that sits) or someone unseen: a row without an actor — the value reads it as from someone else
            const actor = s.from && "w" in s.from ? { actorContributionId: s.from.w } : s.from && "m" in s.from ? { actorManPosition: s.from.m } : {};
            const target = "w" in s.to ? { targetContributionId: s.to.w } : { targetManPosition: s.to.m };
            return [{ ...actor, ...target, siteId: s.toSiteId, actionId: s.actionId, objectId: meansObject(cat, s), extraOptionIds: s.extraOptionIds, depth: s.depth, sortOrder: i }];
          }),
        },
      },
    });
    written++;
  }
  await tx.photoDescription.update({ where: { id: descriptionId }, data: { stale: false } });
  return { written, notes: [...new Set(notes)] };
}

/** Writes the cache of descriptions (each in its own transaction) and recomputes their sessions' values */
export async function writeDescriptionCaches(descriptionIds: string[]): Promise<{ written: number; notes: string[] }> {
  const cat = await loadSceneCatalogue();
  let written = 0;
  const notes: string[] = [];
  const sessions = new Set<string>();
  for (const id of descriptionIds) {
    const r = await prisma.$transaction((tx) => writeDescriptionCacheInTx(tx, id, cat), { timeout: 60_000 });
    written += r.written;
    notes.push(...r.notes);
    const d = await prisma.photoDescription.findUnique({ where: { id }, select: { sessionId: true } });
    if (d) sessions.add(d.sessionId);
  }
  if (sessions.size) await recomputeSphereValues([...sessions]);
  return { written, notes: [...new Set(notes)] };
}

/**
 * Re-derives what a change of frames touches (decided: at once): a photo → its description; a Szene → its description
 * and its photos'; a session → all of them.
 */
export async function descriptionsTouchedBy(scope: { mediaItemId: string } | { sceneId: string } | { sessionId: string }, db: Db = prisma): Promise<string[]> {
  if ("mediaItemId" in scope) return (await db.photoDescription.findMany({ where: { mediaItemId: scope.mediaItemId }, select: { id: true } })).map((d) => d.id);
  if ("sessionId" in scope) return (await db.photoDescription.findMany({ where: { sessionId: scope.sessionId }, select: { id: true } })).map((d) => d.id);
  const scene = await db.sessionScene.findUniqueOrThrow({ where: { id: scope.sceneId }, select: { sessionId: true, number: true } });
  const assigned = (await db.sceneAssignment.findMany({ where: { sceneId: scope.sceneId }, select: { mediaItemId: true } })).map((a) => a.mediaItemId);
  const rows = await db.photoDescription.findMany({
    where: {
      sessionId: scene.sessionId,
      OR: [
        { sceneId: scope.sceneId },
        { mediaItemId: { in: assigned } },
        // Szene 1 holds every photo without an assignment
        ...(scene.number === 1 ? [{ mediaItemId: { not: null }, mediaItem: { sceneAssignment: null } }] : []),
      ],
    },
    select: { id: true },
  });
  return rows.map((d) => d.id);
}

// ── stale: a catalogue change derives differently ─────────────────────────────

/** A catalogue change that alters the derivation (an action's family, a family's rule, a port's closeness / opening) */
export async function markDescriptionsStale(db: Db = prisma): Promise<number> {
  return (await db.photoDescription.updateMany({ where: { stale: false }, data: { stale: true } })).count;
}

export type RederiveChange = { descriptionId: string; mediaItemId: string | null; sessionId: string; before: string[]; after: string[] };

const actKey = (strand: string, step: string | null, roles: [string, string][]) =>
  `${strand}${step ? ` ${step}` : ""} · ${roles.sort().map(([, r]) => r.toLowerCase()).join("/")}`;

/** What re-deriving the stale descriptions (or the given ones) would change: per description its acts before → after */
export async function previewRederive(descriptionIds?: string[]): Promise<RederiveChange[]> {
  const cat = await loadSceneCatalogue();
  const rows = await prisma.photoDescription.findMany({
    where: descriptionIds ? { id: { in: descriptionIds } } : { stale: true },
    select: { id: true, mediaItemId: true, sessionId: true, acts: { select: { strand: { select: { name: true } }, step: { select: { code: true } }, participants: { select: { contributionId: true, role: true } } } } },
  });
  const out: RederiveChange[] = [];
  for (const r of rows) {
    const before = r.acts.map((a) => actKey(a.strand.name, a.step?.code ?? null, a.participants.map((p) => [p.contributionId, p.role]))).sort();
    const { acts } = await deriveDescription(r.id, prisma, cat);
    const after = acts.filter((a) => a.strand !== "—").map((a) => actKey(a.strand, a.stepCode, Object.entries(a.roles))).sort();
    if (JSON.stringify(before) !== JSON.stringify(after)) out.push({ descriptionId: r.id, mediaItemId: r.mediaItemId, sessionId: r.sessionId, before, after });
  }
  return out;
}

/** Re-derives the stale descriptions (or the given ones) */
export async function rederive(descriptionIds?: string[]): Promise<{ written: number; notes: string[] }> {
  const ids = descriptionIds ?? (await prisma.photoDescription.findMany({ where: { stale: true }, select: { id: true } })).map((d) => d.id);
  return writeDescriptionCaches(ids);
}
