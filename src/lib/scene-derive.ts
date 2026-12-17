// The scene-description model's derivation (S2a, 2026-12-14 — plan ~/.claude/plans/be-my-senior-software-parallel-stallman.md;
// absorbs the test-bench prototype). A photo is described by SENTENCES port → port (what enters or touches → the
// receiving port; who leads; grade, depth, result), interpretations on the PEOPLE (aroused, mood, abuse) and photo
// properties (focus, Exposure × Details, public). Frames cascade session → Szene → photo. The acts — strand, step,
// roles, men — are DERIVED; the cache writer (S2b) stores them as PhotoAct rows. Pure.
//
// The rules read the catalogue: an action's family RULE, a port's CLOSENESS and OPENING, the means port. Port and
// object names appear only where the catalogue has no field for it yet: the penis (its means penetrates), the face
// (a fluid's step).

/** A person in a sentence: a woman by contribution id, a man by M-position, someone not in the picture */
export type PersonRef = { w: string } | { m: number } | { someone: true } | { men: number };
export type Role = "SELF" | "RECEIVES" | "GIVES" | "BOTH";
export type Lead = "SOURCE" | "TARGET" | "BOTH";
export type RuleKind = "SHOW" | "CONTACT" | "INSERT" | "MANIPULATE" | "FLUID" | "AUDIENCE" | "CONTROL" | "NONE";

/** What the derivation reads of the catalogue */
export type DeriveCatalogue = {
  ports: Record<string, { name: string; closeness: "NONE" | "INTIMATE" | "GENITAL"; opening: "PUSSY" | "ANUS" | "MOUTH" | null }>;
  /** an action and the rule of its family (null: no family — recorded, nothing derived) */
  actions: Record<string, { name: string; rule: RuleKind | null; brings?: string | null }>;
  /** "portId|actionId" where the port × verb has points — a Control verb loads the body there (S5) */
  loads?: ReadonlySet<string>;
  /** person marks: the abuse frame each brings (S5) */
  marks?: Record<string, { brings: string | null }>;
  /** a sentence's result that brings an abuse frame (2026-12-15: "marks" → B2) */
  resultFrames?: Record<string, string>;
  /** the verbs' options by id: their group and name (2026-12-16 — Amount at ejaculates → Finish · Amount) */
  extras?: Record<string, { group: string; name: string }>;
  objects: Record<string, { name: string }>;
  /** the steps by id: their strand and code, and whether the step has a receive value */
  steps: Record<string, { strand: string; code: string; sortOrder: number; canReceive: boolean; value?: number | null }>;
  /** per strand name: whether a step code has a receive value ("in front of someone" turns a self-act into receiving only there) */
  canReceive: (strand: string, code: string | null) => boolean;
  /** played role pairs: which side leads */
  playedRoles: Record<string, { leads: "A" | "B" | null }>;
};

export type Sentence = {
  id: string;
  /** null: nobody — an object that sits */
  from: PersonRef | null;
  fromSiteId: string | null;
  objectId: string | null;
  size: string | null;
  fluid: string | null;
  to: PersonRef;
  toSiteId: string;
  actionId: string;
  leads: Lead | null;
  depth: string | null;
  manners: string[];
  result: string | null;
  gradeStepId: string | null;
  extraOptionIds: string[];
  sits: boolean;
};

export type DescriptionPersonFacts = {
  ref: PersonRef; aroused: boolean; visibleSigns: boolean; moodId: string | null; abuseStepId: string | null;
  /** person marks (2026-12-15): set on this photo, and the Szene's switched off here */
  markIds?: string[]; marksOff?: string[];
};

/** One description as stored (a photo's, or a Szene's) */
export type StoredDescription = {
  sentences: Sentence[];
  persons: DescriptionPersonFacts[];
  focus: { w: string; siteId: string } | null;
  exposure: number | null;
  details: number | null;
  publicId: string | null;
  /** the Szene's "sits" sentences switched off here */
  sitsOff: string[];
};

/** What a Szene and its session lay down for a photo */
export type SceneFrames = {
  /** the Szene description: its "sits" sentences are taken onto the photo */
  sceneDescription: Pick<StoredDescription, "sentences"> | null;
  publicId: string | null;
  sessionPublicId: string | null;
  /** her mood by contribution id */
  moods: Record<string, string>;
  /** her person marks by contribution id (2026-12-15) */
  marks?: Record<string, string[]>;
  absent: PersonRef[];
  /** A holds side A of the pair towards B */
  played: { roleId: string; a: PersonRef; b: PersonRef }[];
};

/** A description with its frames applied — what the rules read */
export type ResolvedDescription = {
  sentences: Sentence[];
  persons: DescriptionPersonFacts[];
  focus: StoredDescription["focus"];
  exposure: number | null;
  details: number | null;
  publicId: string | null;
  notes: string[];
};

export type DerivedAct = {
  strand: string;
  stepCode: string | null;
  /** per woman (contribution id) her role */
  roles: Record<string, Role>;
  men: number[];
  sentences: Sentence[];
  /** women the arousal surcharge applies to on this act */
  arousal: string[];
  /** per woman her mood (mood id), when she has one */
  moods: Record<string, string>;
  /** per woman her abuse step id */
  abuse: Record<string, string>;
  /** per woman her person marks (2026-12-15) */
  marks?: Record<string, string[]>;
  /** modifier options the description implies, as "Modifier|Option" (2026-12-15: Finish · Passed on) */
  options?: string[];
  /** per woman, the options that are hers (2026-12-15: Penetration · In a group) */
  personOptions?: Record<string, string[]>;
  /** men waiting their turn at her (2026-12-16 — "waits"): with the act's own men, how many take her one after another */
  inTurn?: number | null;
  /** the focus port, when this act's sentences touch it */
  focus: { w: string; siteId: string } | null;
  exposure: number | null;
  details: number | null;
  publicId: string | null;
  notes: string[];
};

/** The families' strands (S2 decisions): Nähe is valued on today's Stimulation steps St1–St3 */
export const STRAND = {
  show: "Showing herself",
  openings: "Openings",
  onTheBody: "On the body",
  oral: "Oral",
  penetration: "Penetration",
  finish: "Finish",
  bodyFunction: "Body function",
  /** the Nähe strand (St1 Touching · St2 Kissing · St3 Petting) — "Stimulation" until the S5 clean-up renamed it */
  naehe: "Caressing",
} as const;
/** The arousal surcharge applies here — not on oral, penetration, finish (lust is in their value) */
/** A strand's name as the rules read it: the old name of the Nähe strand reads as the new one */
export const strandNameOf = (name: string) => (name === "Stimulation" ? STRAND.naehe : name);
export const AROUSAL_STRANDS: ReadonlySet<string> = new Set([STRAND.show, STRAND.naehe, STRAND.onTheBody, STRAND.openings]);
export const AROUSAL_SURCHARGE = 0.5;
const DEFAULT_STEP: Record<string, string | null> = { [STRAND.show]: "D4", [STRAND.openings]: "O1", [STRAND.onTheBody]: "A1", [STRAND.oral]: "Or", [STRAND.penetration]: null };
const NAEHE_RANK = { St1: 1, St2: 2, St3: 3 } as const;
type NaeheStep = keyof typeof NAEHE_RANK;

const isW = (r: PersonRef | null): r is { w: string } => !!r && "w" in r;
const isM = (r: PersonRef | null): r is { m: number } => !!r && "m" in r;
export const sameRef = (a: PersonRef | null, b: PersonRef | null) =>
  (isW(a) && isW(b) && a.w === b.w) || (isM(a) && isM(b) && a.m === b.m);
const refKey = (r: PersonRef) => (isW(r) ? `w:${r.w}` : isM(r) ? `m:${r.m}` : "someone");

// ── the cascade ─────────────────────────────────────────────────────────────────

/**
 * A photo's description with its frames: the Szene's "sits" sentences (unless switched off), the public frame photo →
 * Szene → session, her mood photo → Szene, who leads by a played role where the arrow says nothing. A Szene's own
 * description resolves with the same frames (it simply has no "sits" to take over).
 */
export function resolveDescription(d: StoredDescription, f: SceneFrames, cat: DeriveCatalogue): ResolvedDescription {
  const notes: string[] = [];
  const own = new Set(d.sentences.map((s) => s.id));
  const sits = (f.sceneDescription?.sentences ?? []).filter((s) => s.sits && !own.has(s.id) && !d.sitsOff.includes(s.id));
  const sentences = [...d.sentences, ...sits].map((s) => {
    if (s.leads || !s.from) return s;
    // a played role leads where the arrow says nothing: Dom → Sub
    for (const p of f.played) {
      const side = cat.playedRoles[p.roleId]?.leads;
      if (!side) continue;
      const leader = side === "A" ? p.a : p.b, other = side === "A" ? p.b : p.a;
      if (sameRef(s.from, leader) && sameRef(s.to, other)) return { ...s, leads: "SOURCE" as const };
      if (sameRef(s.from, other) && sameRef(s.to, leader)) return { ...s, leads: "TARGET" as const };
    }
    return s;
  });
  for (const s of sentences) for (const r of [s.from, s.to]) if (r && f.absent.some((a) => sameRef(a, r))) notes.push(`${refKey(r)} is absent in this Szene`);
  // her mood: the photo's, else the Szene's
  const persons = [...d.persons];
  for (const [w, moodId] of Object.entries(f.moods)) {
    const p = persons.find((x) => isW(x.ref) && x.ref.w === w);
    if (!p) persons.push({ ref: { w }, aroused: false, visibleSigns: false, moodId, abuseStepId: null });
    else if (!p.moodId) persons[persons.indexOf(p)] = { ...p, moodId };
  }
  // her marks: the Szene's (unless switched off here) and the photo's own
  for (const [w, ids] of Object.entries(f.marks ?? {})) {
    const i = persons.findIndex((x) => isW(x.ref) && x.ref.w === w);
    const p = i >= 0 ? persons[i]! : { ref: { w }, aroused: false, visibleSigns: false, moodId: null, abuseStepId: null };
    const merged = [...new Set([...ids.filter((id) => !(p.marksOff ?? []).includes(id)), ...(p.markIds ?? [])])];
    if (i >= 0) persons[i] = { ...p, markIds: merged }; else if (merged.length) persons.push({ ...p, markIds: merged });
  }
  return {
    sentences, persons, focus: d.focus, exposure: d.exposure, details: d.details,
    publicId: d.publicId ?? f.publicId ?? f.sessionPublicId, notes: [...new Set(notes)],
  };
}

// ── the rules ───────────────────────────────────────────────────────────────────

const port = (cat: DeriveCatalogue, id: string | null) => (id ? cat.ports[id] : undefined);
const isPenis = (cat: DeriveCatalogue, s: Sentence) => port(cat, s.fromSiteId)?.name === "Penis" || cat.objects[s.objectId ?? ""]?.name === "Penis";
/** what enters a lower opening as a penis does: the penis, or a worn object (a strap-on) */
const penetrates = (cat: DeriveCatalogue, s: Sentence) => isPenis(cat, s) || (!!s.objectId && s.manners.includes("worn"));
const byMouth = (cat: DeriveCatalogue, s: Sentence) => port(cat, s.fromSiteId)?.opening === "MOUTH";
const lowerOpening = (cat: DeriveCatalogue, id: string) => {
  const o = port(cat, id)?.opening;
  return o === "PUSSY" || o === "ANUS";
};
/** alike ends: mouth ↔ mouth (a kiss), the same port on both (pussy ↔ pussy) — mutual */
const alike = (cat: DeriveCatalogue, s: Sentence) =>
  !!s.fromSiteId && (s.fromSiteId === s.toSiteId || (byMouth(cat, s) && port(cat, s.toSiteId)?.opening === "MOUTH"));

/** The Nähe step: the higher of the means (hand → Berühren, mouth → Küssen) and the port (intimate → Petting) */
export function naeheStep(cat: DeriveCatalogue, s: Sentence): NaeheStep {
  if (port(cat, s.toSiteId)?.closeness === "INTIMATE") return "St3";
  return byMouth(cat, s) ? "St2" : "St1";
}

/** A fluid's family and step: where it lands (and what becomes of it) */
function fluidStep(cat: DeriveCatalogue, s: Sentence): { strand: string; step: string } {
  const swallowed = s.result === "swallowed";
  const to = port(cat, s.toSiteId);
  if (s.fluid === "cum") {
    const step = swallowed ? "F5" : lowerOpening(cat, s.toSiteId) ? "F4" : to?.opening === "MOUTH" ? "F3" : to?.name === "Face" ? "F2" : "F1";
    return { strand: STRAND.finish, step };
  }
  // her own urine, let go — no target but herself
  if (sameRef(s.from, s.to) && s.fromSiteId && s.fromSiteId === s.toSiteId) return { strand: STRAND.bodyFunction, step: "K1" };
  const step = swallowed ? "K5" : to?.opening === "MOUTH" ? "K4" : to?.name === "Face" ? "K3" : "K2";
  return { strand: STRAND.bodyFunction, step };
}

/** The strand a sentence derives into, or why none */
export function strandOf(cat: DeriveCatalogue, s: Sentence): { strand: string } | { gap: string } | { audience: true } | { frame: true } {
  const a = cat.actions[s.actionId];
  if (!a) return { gap: "an action the catalogue does not have" };
  switch (a.rule) {
    case "SHOW":
      return { strand: STRAND.show };
    case "CONTACT": {
      // a tender touch or kiss: at a genital port the hand plays (On the body), the mouth is Oral; elsewhere closeness
      if (port(cat, s.toSiteId)?.closeness === "GENITAL") return { strand: byMouth(cat, s) ? STRAND.oral : STRAND.onTheBody };
      return { strand: STRAND.naehe };
    }
    case "INSERT":
      if (lowerOpening(cat, s.toSiteId) && penetrates(cat, s)) return { strand: STRAND.penetration };
      // a penis in her mouth: she leads → oral (a blowjob); he leads → openings (a facefuck)
      if (isPenis(cat, s) && port(cat, s.toSiteId)?.opening === "MOUTH") return { strand: s.leads === "TARGET" ? STRAND.oral : STRAND.openings };
      return { strand: STRAND.openings };
    case "MANIPULATE":
      return { strand: STRAND.onTheBody };
    case "FLUID":
      return { strand: fluidStep(cat, s).strand };
    case "AUDIENCE":
      return { audience: true };
    case "CONTROL":
      // restrained, held (S5): where it loads the body (the port × verb has points) On the body, else only its frame
      return cat.loads?.has(`${s.toSiteId}|${s.actionId}`) ? { strand: STRAND.onTheBody } : { frame: true };
    case "NONE":
      return { gap: `${a.name}: its family derives nothing yet` };
    default:
      return { gap: `${a.name}: no family` };
  }
}

/**
 * Roles from the arrows (decided 2026-12-14):
 * 1 a filled pussy or anus → she receives (leading there is only a manner — riding)
 * 2 a penis in her mouth: she leads → she gives (blowjob), he leads → she receives (facefuck)
 * 3 otherwise the means end gives, the port end receives; alike ends are mutual; both ends one woman → herself
 */
export function rolesOf(cat: DeriveCatalogue, sentences: Sentence[]): Record<string, Role> {
  const flags: Record<string, { self: boolean; gives: boolean; receives: boolean }> = {};
  const f = (w: string) => (flags[w] ??= { self: false, gives: false, receives: false });
  for (const s of sentences) {
    if (isW(s.from) && isW(s.to) && s.from.w === s.to.w) { f(s.from.w).self = true; continue; }
    // a fluid flows one way: the one it lands on receives; passing it on (cum swap, felching) is no giving and no kiss
    if (cat.actions[s.actionId]?.rule === "FLUID") { if (isW(s.to)) f(s.to.w).receives = true; continue; }
    if (alike(cat, s)) {
      for (const r of [s.from, s.to]) if (isW(r)) { f(r.w).gives = true; f(r.w).receives = true; }
      continue;
    }
    if (isPenis(cat, s) && port(cat, s.toSiteId)?.opening === "MOUTH" && s.leads === "TARGET") {
      if (isW(s.to)) f(s.to.w).gives = true;
      continue;
    }
    if (isW(s.from)) f(s.from.w).gives = true;
    if (isW(s.to)) f(s.to.w).receives = true;
  }
  const out: Record<string, Role> = {};
  for (const [w, x] of Object.entries(flags)) out[w] = x.gives && x.receives ? "BOTH" : x.receives ? "RECEIVES" : x.gives ? "GIVES" : "SELF";
  return out;
}

/** The highest step of the sentences' grades in a strand, by the catalogue's order */
function highestGrade(cat: DeriveCatalogue, strand: string, sentences: Sentence[]): string | null {
  const steps = sentences.map((s) => (s.gradeStepId ? cat.steps[s.gradeStepId] : undefined)).filter((x) => x && x.strand === strand);
  return steps.length ? steps.sort((a, b) => a!.sortOrder - b!.sortOrder).at(-1)!.code : null;
}

/** The acts a resolved description yields: one per strand present */
/** How much of a fluid, weakest first (2026-12-16) — nothing chosen: a few drops */
const AMOUNTS = ["covered", "drenched"];

/** The first position of a group's men (2026-12-16): M-positions from here on stand for "men × n" */
export const GROUP_BASE = 1000;

/** A group of nameless men ("men × n", 2026-12-16) fanned out into n men at positions GROUP_BASE + 1 …, so the
 * derivation counts them as any men (several, In a group, who watches). An insert by the group is one man in, the others
 * waiting their turn ("waits") — not n at once in one opening; every other verb (ejaculates …) each of them. A group as
 * the target: each of them takes it. */
export function expandGroups(d: ResolvedDescription, cat: DeriveCatalogue): ResolvedDescription {
  if (!d.sentences.some((s) => (s.from && "men" in s.from) || "men" in s.to)) return d;
  const actions = Object.entries(cat.actions);
  const waits = actions.find(([, a]) => a.name === "waits")?.[0] ?? actions.find(([, a]) => a.rule === "AUDIENCE")?.[0] ?? null;
  const sentences: Sentence[] = [];
  for (const s of d.sentences) {
    const group = s.from && "men" in s.from ? s.from.men : null;
    const target = "men" in s.to ? s.to.men : null;
    if (group == null && target == null) { sentences.push(s); continue; }
    const n = Math.max(1, group ?? target ?? 1);
    const insert = cat.actions[s.actionId]?.rule === "INSERT";
    for (let k = 1; k <= n; k++) {
      const m = { m: GROUP_BASE + k };
      const id = `${s.id}#${k}`;
      if (group == null) sentences.push({ ...s, id, to: m });
      else if (k === 1 || !insert) sentences.push({ ...s, id, from: m });
      else if (waits) sentences.push({ ...s, id, from: m, fromSiteId: null, objectId: null, actionId: waits, extraOptionIds: [], manners: [] });
    }
  }
  return { ...d, sentences };
}

export function deriveActs(d0: ResolvedDescription, cat: DeriveCatalogue): DerivedAct[] {
  const d = expandGroups(d0, cat);
  const byStrand = new Map<string, Sentence[]>();
  const gaps: string[] = [];
  const watchers = new Map<string, number[]>();
  const waiting = new Map<string, Set<number>>();
  const frameOnly: Sentence[] = [];
  for (const s of d.sentences) {
    const r = strandOf(cat, s);
    if ("frame" in r) { frameOnly.push(s); continue; }
    if ("audience" in r) {
      if (isW(s.to)) watchers.set(s.to.w, [...(watchers.get(s.to.w) ?? []), ...(isM(s.from) ? [s.from.m] : [])]);
      // waiting his turn (2026-12-16): he counts for the act that has one of them in her — in turn
      if (isW(s.to) && isM(s.from) && cat.actions[s.actionId]?.name === "waits") waiting.set(s.to.w, new Set([...(waiting.get(s.to.w) ?? []), s.from.m]));
      continue;
    }
    if ("gap" in r) { gaps.push(r.gap); continue; }
    byStrand.set(r.strand, [...(byStrand.get(r.strand) ?? []), s]);
  }
  const personOf = (w: string) => d.persons.find((p) => isW(p.ref) && p.ref.w === w);
  const abuseOf = abuseFrames(d, cat);
  // only a frame (tied, nothing else of hers derives): a carrier act — Showing herself at D1 — holds it (S5)
  const carried = new Set([...byStrand.values()].flat().flatMap((s) => [s.from, s.to]).filter(isW).map((r) => r.w));
  const bare = frameOnly.filter((s) => isW(s.to) && !carried.has(s.to.w));
  if (bare.length) byStrand.set(STRAND.show, [...(byStrand.get(STRAND.show) ?? []), ...bare]);

  const out: DerivedAct[] = [];
  for (const [strand, sentences] of byStrand) {
    const roles = rolesOf(cat, sentences);
    const men = new Set(sentences.flatMap((s) => [s.from, s.to]).filter(isM).map((m) => m.m));
    const notes = [...d.notes];
    let stepCode = DEFAULT_STEP[strand] ?? null;
    if (strand === STRAND.show) {
      const g = highestGrade(cat, strand, sentences);
      const carrier = sentences.every((s) => cat.actions[s.actionId]?.rule === "CONTROL");
      if (g) stepCode = g;
      else if (carrier) {
        stepCode = "D1";
        notes.push("only a frame → carried by Showing herself D1");
        // it carries her frame only — the one who ties gets no act from it; she receives only where D1 has a receive value
        for (const [w, role] of Object.entries(roles)) {
          if (!sentences.some((s) => isW(s.to) && s.to.w === w)) delete roles[w];
          else if (role !== "SELF" && !cat.canReceive(strand, stepCode)) roles[w] = "SELF";
        }
      }
      else notes.push("show without a grade → D4");
    } else if (strand === STRAND.naehe) {
      stepCode = sentences.map((s) => naeheStep(cat, s)).sort((a, b) => NAEHE_RANK[a] - NAEHE_RANK[b]).at(-1)!;
    } else if (strand === STRAND.finish || strand === STRAND.bodyFunction) {
      stepCode = sentences.map((s) => fluidStep(cat, s).step).sort().at(-1)!;
    } else if (strand !== STRAND.penetration) {
      stepCode = highestGrade(cat, strand, sentences) ?? stepCode;
    }
    // in front of someone: her self-acts count as receiving where the step has a receive value
    for (const [w, role] of Object.entries(roles)) {
      const by = watchers.get(w);
      if (role !== "SELF" || !by) continue;
      if (cat.canReceive(strand, stepCode)) { roles[w] = "RECEIVES"; for (const m of by) men.add(m); notes.push("in front of someone (watched)"); }
      else notes.push("watched, but the step has no receive value: herself");
    }
    const women = Object.keys(roles);
    const touched = new Set(sentences.flatMap((s) => [isW(s.to) ? `${s.to.w}|${s.toSiteId}` : "", isW(s.from) && s.fromSiteId ? `${s.from.w}|${s.fromSiteId}` : ""]));
    const moods: Record<string, string> = {}, abuse: Record<string, string> = {}, marks: Record<string, string[]> = {};
    for (const w of women) {
      const p = personOf(w);
      if (p?.moodId) moods[w] = p.moodId;
      if (p?.markIds?.length) marks[w] = p.markIds;
      const a = abuseOf(w);
      if (a) abuse[w] = a;
    }
    // implied modifier options (2026-12-15): cum passed on from a woman (cum swap, felching) or a result "passed on" →
    // Finish · Passed on; on Penetration a woman with at least two people on the photo who share no sentence with her
    // (another couple beside her — an orgy) → In a group
    const options: string[] = [];
    if (strand === STRAND.finish && sentences.some((s) => cat.actions[s.actionId]?.rule === "FLUID" && (s.result === "passed on" || (s.fluid === "cum" && isW(s.from) && !isPenis(cat, s) && !sameRef(s.from, s.to))))) options.push("Passed on|Passed on");
    // cum inside her anus (an anal creampie) → Finish · Region · Anus (the modifier's steps say where it counts)
    if (strand === STRAND.finish && sentences.some((s) => cat.actions[s.actionId]?.rule === "FLUID" && port(cat, s.toSiteId)?.opening === "ANUS")) options.push("Region|Anus");
    // how much (2026-12-16): the strongest Amount on its fluid sentences → Finish · Amount (covered · drenched)
    if (strand === STRAND.finish) {
      const amounts = sentences.filter((s) => cat.actions[s.actionId]?.rule === "FLUID").flatMap((s) => s.extraOptionIds.map((x) => cat.extras?.[x]).filter((e): e is { group: string; name: string } => e?.group === "Amount").map((e) => e.name));
      const best = AMOUNTS.filter((a) => amounts.includes(a)).at(-1);
      if (best) options.push(`Amount|${best}`);
    }
    const personOptions: Record<string, string[]> = {};
    if (strand === STRAND.penetration) {
      const everyone = new Set(d.sentences.flatMap((s) => [s.from, s.to]).filter((r): r is { w: string } | { m: number } => isW(r) || isM(r)).map(refKey));
      for (const w of Object.keys(roles)) {
        const near = new Set(d.sentences.filter((s) => sameRef(s.from, { w }) || sameRef(s.to, { w })).flatMap((s) => [s.from, s.to]).filter((r): r is { w: string } | { m: number } => isW(r) || isM(r)).map(refKey));
        if ([...everyone].filter((k) => !near.has(k) && k !== `w:${w}`).length >= 2) personOptions[w] = ["In a group|In a group"];
      }
    }
    // in turn: the act that has a man in her, with the men waiting at her (Penetration, Oral, Openings)
    let inTurn: number | null = null;
    if (strand === STRAND.penetration || strand === STRAND.oral || strand === STRAND.openings) {
      for (const w of Object.keys(roles)) {
        const wait = waiting.get(w);
        if (!wait?.size || !men.size) continue;
        const all = new Set([...men, ...wait]);
        if (all.size >= 2) inTurn = Math.max(inTurn ?? 0, all.size);
      }
    }
    out.push({
      strand, stepCode, roles, men: [...men].sort((a, b) => a - b), sentences, options, personOptions, inTurn,
      arousal: AROUSAL_STRANDS.has(strand) ? women.filter((w) => personOf(w)?.aroused) : [],
      moods, abuse, marks,
      // the focus counts on her acts that touch the port, and on her Show act always — the picture centres on it (2026-12-14)
      focus: d.focus && (touched.has(`${d.focus.w}|${d.focus.siteId}`) || (strand === STRAND.show && d.focus.w in roles)) ? d.focus : null,
      exposure: d.exposure, details: d.details, publicId: d.publicId,
      notes: [...new Set(notes)],
    });
  }
  if (gaps.length) out.push({ strand: "—", stepCode: null, roles: {}, men: [], sentences: [], arousal: [], moods: {}, abuse: {}, focus: null, exposure: null, details: null, publicId: null, notes: [...new Set(gaps)] });
  return out;
}

/** An abuse step's rank: its frame value (P1 Embarrassed 4 … C0 6 · P3 Objectified 7 · B1 8 · B2 8.5 · P5 Humiliated 9 · C2 9.5 · P6 Degraded 9.5) — the steps live in three strands */
export const abuseRank = (cat: Pick<DeriveCatalogue, "steps">, id: string) => cat.steps[id]?.value ?? cat.steps[id]?.sortOrder ?? -1;

/**
 * Her abuse frame (S5, 2026-12-15): the highest of the one set on her and the ones brought — by a verb done to her (tie →
 * C0, slap → B1 …) and by her person marks (resists → C2). Each power gradient pays once. Equal values: the one set wins.
 */
export function abuseFrames(d: ResolvedDescription, cat: DeriveCatalogue): (w: string) => string | null {
  const brought = new Map<string, string[]>();
  const add = (w: string, id: string | null | undefined) => { if (id) brought.set(w, [...(brought.get(w) ?? []), id]); };
  for (const s of d.sentences) if (isW(s.to)) { add(s.to.w, cat.actions[s.actionId]?.brings); if (s.result) add(s.to.w, cat.resultFrames?.[s.result]); }
  for (const p of d.persons) if (isW(p.ref)) for (const m of p.markIds ?? []) add(p.ref.w, cat.marks?.[m]?.brings);
  const rank = (id: string) => abuseRank(cat, id);
  return (w) => {
    const set = d.persons.find((p) => isW(p.ref) && p.ref.w === w)?.abuseStepId ?? null;
    let best = set;
    for (const id of brought.get(w) ?? []) if (!best || rank(id) > rank(best)) best = id;
    return best;
  };
}

/** Which Szene a photo is in: its assignment, else Szene 1 */
export function sceneOf(mediaItemId: string, assignments: Record<string, string>, defaultSceneId: string): string {
  return assignments[mediaItemId] ?? defaultSceneId;
}
