// The value of a photo act for one woman (ADR-0036 round 6, S2). Pure — the services feed it the catalogue rows,
// the act and what lies around it (signs on the photo, extras of the session); the SQL mirror for the filters
// follows with the views. Every value is a step plus modifiers; there are no floors.
import {
  MOUTH_DEEP_POINTS,
  PENETRATION_ANUS_POINTS,
  SAME_OPENING_POINTS,
  severalPoints,
  stepValueFor,
  type Opening,
  type PhotoActRoleName,
} from "@/lib/intensity-spheres";
import { modifierApplies, type ModifierCondition } from "@/lib/modifier-conditions";
import { contactValue, type ContactCatalog, type ContactLike } from "@/lib/contact-value";
import { describeLoad, objectLoad, objectLoadForRegion, type IntensityObjectLike, type ObjectScale } from "@/lib/intensity-objects";

export type ValueStep = {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
  valueSelf: number | null;
  valueReceives: number | null;
  valueGives: number | null;
  manBonus: number;
  /** The anal premium at this step: added when a sentence touches her anus (2026-12-09) */
  anusPoints?: number | null;
  /** The step already is the size: the load of what fills an opening does not count */
  includesSize?: boolean;
};
export type ValueOption = {
  id: string;
  name: string;
  points: number;
  pointsGiver: number | null;
  pointsReceiver: number | null;
  pointsGiverMan: number | null;
};
export type ValueModifier = {
  id: string;
  name: string;
  kind: "TOGGLE" | "ONE" | "MULTI";
  load: boolean;
  giverOnly: boolean;
  /** The steps it applies on (empty = all) and when it is offered (2026-12-08) */
  stepIds: string[];
  conditions: ModifierCondition[];
  options: ValueOption[];
};
export type ValueStrand = {
  /** Its id and name — the scene description's mood points and arousal surcharge read them (S2b) */
  id?: string;
  name?: string;
  kind: "STEPS" | "OPENINGS" | "PLACES";
  matrix: number[][] | null;
  /** The pair an act that names none gets; absent → Clear × M */
  matrixDefault?: { exposure: number; details: number };
  steps: ValueStep[];
  modifiers: ValueModifier[];
  /** The means is a catalogue object (its load by the act's region) */
  objectPicker?: boolean;
  /** A filled anus (Penetration); null → PENETRATION_ANUS_POINTS */
  anusPoints?: number | null;
  /** The strand reads the act's contacts instead of Region / objects / fills (2026-12-09) */
  usesContacts?: boolean;
};

export type ValueAct = {
  stepId: string | null;
  /** M-positions of the men in the act */
  men: number[];
  optionIds: string[];
  /** What fills each opening: a man, an object — or a woman of the act with an object (a strap-on, 2026-12-08) */
  fills: { opening: Opening; manPosition: number | null; fillingId: string | null; objectId?: string | null; contributionId?: string | null }[];
  /** The object used (strands with objectPicker) */
  objectId?: string | null;
  exposure: number | null;
  details: number | null;
  /** The Abuse frame: its step's value for her role (receives, or herself when self-inflicted) */
  /** The frame for this person: SELF its self value, GIVES its gives value (the one who does it), else receives —
   * see abuseFrameValue (2026-12-13) */
  abuse: { value: number; dehumanising: boolean; /** the frame step's anal premium */ anusPoints?: number | null; /** added on top of the act (2026-12-10) */ surcharge?: number } | null;
  mouthDeep: boolean;
  /** The sentences — who · action · where · with what (strands with usesContacts) */
  contacts?: ContactLike[];
  /** Several partners one after another: how many */
  inTurn?: number | null;
  /** From the description (S2b): the focus port this act touches (her focus value), the public frame */
  focus?: { contributionId: string; siteId: string } | null;
  publicId?: string | null;
  /** A described photo (2026-12-15): openings / partners at once counted across the photo — "none" here, or her counts
   *  on her strongest opening act */
  connections?: "none" | { openings: number; partners: number };
};

export type ValueFor = {
  role: PhotoActRoleName;
  /** Whose value — the contacts count by her (strands with usesContacts) */
  contributionId?: string;
  /** The place step of a PLACES strand, when it is hers */
  placeStepId?: string | null;
  /** Her own modifiers (Climax) */
  optionIds?: string[];
  /** People in the counter role: those she has the act with, not those beside her in her role */
  counterRole: number;
  /** Signs on the photo for her, summed */
  signPoints?: number;
  /** Extras of the session that count here (relation, location, first time, standing traits), summed */
  extraPoints?: number;
  /** From the description (S2b): she is aroused (the surcharge where it applies), her mood */
  aroused?: boolean;
  moodId?: string | null;
  /** her person marks (2026-12-15) */
  markIds?: string[];
};

/** Clear × M — the pair a strand starts with */
export const MATRIX_DEFAULT = { exposure: 1, details: 3 } as const;

export type ActValue = { value: number; parts: string[]; valid: boolean };

/** The loads an act reads from the catalogue: an object in an opening (or by region) */
export type ValueContext = {
  cap: number;
  fillingPoints: (fillingId: string) => number;
  /** An object in an opening → points and a line */
  objectInOpening?: (objectId: string, opening: Opening) => { points: number; label: string };
  /** An object by the act's chosen Region option names */
  objectByRegion?: (objectId: string, regionNames: string[]) => { points: number; label: string };
  /** The contact model's catalogue (strands with usesContacts) */
  contacts?: ContactCatalog;
  /** The scene description's points (S2b): a mood in a strand at a step, a port as the focus, a public grade — null: none */
  description?: DescriptionPoints;
};

/** The scene description's catalogue points the engine reads (S2b, 2026-12-14) */
export type DescriptionPoints = {
  mood: (moodId: string, strandId: string, stepId: string | null) => { name: string; points: number } | null;
  /** a person mark's rows: on a strand, or at a port of hers; points by role (2026-12-15) */
  mark?: (markId: string) => { name: string; rows: { strandId: string | null; siteId: string | null; self: number; receives: number; gives: number }[] } | null;
  focus: (siteId: string) => { name: string; points: number } | null;
  public: (extraId: string) => { name: string; points: number } | null;
};
/** The arousal surcharge (decided 2026-12-14): +0.5 on her act in these strands, every role — lust is already in the others */
export const AROUSAL_POINTS = 0.5;
export const AROUSAL_STRAND_NAMES: ReadonlySet<string> = new Set(["Showing herself", "Caressing", "Stimulation", "On the body", "Openings"]);

const fmt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const sgn = (v: number) => (v > 0 ? `+${fmt(v)}` : v < 0 ? `−${fmt(-v)}` : "±0");

export function optionPoints(o: ValueOption, role: PhotoActRoleName, hasMen: boolean): number {
  if (role === "GIVES") return hasMen && o.pointsGiverMan != null ? o.pointsGiverMan : (o.pointsGiver ?? o.points);
  if (role === "RECEIVES") return o.pointsReceiver ?? o.points;
  return o.points;
}

/** The modifiers that count for her on this act: applicability by step range, condition and role; MULTI = the highest */
function modifierParts(strand: ValueStrand, step: ValueStep | null, chosen: Set<string>, role: PhotoActRoleName, men: number, filled: Set<Opening>, sites?: Set<string>) {
  const hasMen = men > 0;
  const out: { name: string; points: number }[] = [];
  for (const m of strand.modifiers) {
    if (!modifierApplies(m, { stepId: step?.id ?? null, chosen, filled, men, sites })) continue;
    if (m.load && role === "GIVES") continue;
    if (m.giverOnly && role !== "GIVES" && role !== "BOTH") continue;
    const hits = m.options.filter((o) => chosen.has(o.id));
    if (!hits.length) continue;
    const ptsRole: PhotoActRoleName = role === "BOTH" ? (m.giverOnly ? "GIVES" : "RECEIVES") : role;
    let best = hits[0]!, bestPts = optionPoints(best, ptsRole, hasMen);
    for (const o of hits.slice(1)) { const p = optionPoints(o, ptsRole, hasMen); if (p > bestPts) { best = o; bestPts = p; } }
    if (bestPts) out.push({ name: best.name, points: bestPts });
  }
  return out;
}

/** A sentence of the act at her anus — any action, by anyone (her own included) */
function touchesHerAnus(act: ValueAct, woman: string, ctx: ValueContext): boolean {
  return (act.contacts ?? []).some((c) => "woman" in c.target && c.target.woman === woman && ctx.contacts?.sites.get(c.siteId)?.opening === "ANUS");
}

export function photoActValue(
  strand: ValueStrand,
  act: ValueAct,
  who: ValueFor,
  ctx: ValueContext,
): ActValue {
  const parts: string[] = [];
  const hasMen = act.men.length > 0;
  let lv = 0;
  let step: ValueStep | null = null;
  let valid = true;

  if (strand.kind === "OPENINGS" && strand.usesContacts) {
    // the contacts decide (2026-12-09): a partner in a pussy or anus; the loads and connections come from them below
    step = act.stepId ? (strand.steps.find((s) => s.id === act.stepId) ?? null) : (strand.steps[0] ?? null);
    const lowerOpening = (siteId: string) => { const o = ctx.contacts?.sites.get(siteId)?.opening; return o === "PUSSY" || o === "ANUS"; };
    const partner = (act.contacts ?? []).some((c) => ctx.contacts?.actions.get(c.actionId)?.fills && lowerOpening(c.siteId)
      && !("woman" in c.actor && "woman" in c.target && c.actor.woman === c.target.woman));
    const base = who.role === "GIVES" ? (step?.valueGives ?? null) : (step?.valueReceives ?? null);
    if (!partner || base == null) return { value: 0, parts: [partner ? "no value for this role" : "no partner in pussy or anus"], valid: false };
    lv = base;
    parts.push(`${step!.code} ${step!.name}${who.role === "GIVES" ? " gives" : ""} ${fmt(base)}`);
  } else if (strand.kind === "OPENINGS") {
    // Every opening carries what fills it
    const fillsOf = (o: Opening) => act.fills.filter((f) => f.opening === o);
    // a partner: a man, or a woman of the act with a strap-on
    const isPartner = (f: ValueAct["fills"][number]) => f.manPosition != null || f.contributionId != null;
    const lowerPartners = [...fillsOf("PUSSY"), ...fillsOf("ANUS")].filter(isPartner);
    step = act.stepId ? (strand.steps.find((s) => s.id === act.stepId) ?? null) : (strand.steps[0] ?? null);
    if (who.role === "GIVES") {
      // she penetrates with a strap-on: her own value, none of the loads (2026-12-08)
      const give = step?.valueGives ?? null;
      if (give == null || !lowerPartners.length) return { value: 0, parts: ["no value for the one who gives"], valid: false };
      lv = give;
      parts.push(`${step!.code} ${step!.name} gives ${fmt(give)}`);
    } else {
    const base = step?.valueReceives ?? null;
    if (!lowerPartners.length || base == null) return { value: 0, parts: ["no partner in pussy or anus"], valid: false };
    lv = base;
    parts.push(`${step!.code} ${step!.name} ${fmt(base)}`);
    if (fillsOf("ANUS").length) {
      const p = strand.anusPoints ?? PENETRATION_ANUS_POINTS;
      if (p) { lv += p; parts.push(`Anus ${sgn(p)}`); }
    }
    for (const o of ["PUSSY", "ANUS"] as const) {
      const partners = fillsOf(o).filter(isPartner).length;
      if (partners >= 2) { const p = SAME_OPENING_POINTS * (partners - 1); lv += p; parts.push(`same opening (${o.toLowerCase()}) ${sgn(p)}`); }
      for (const f of fillsOf(o)) {
        if (f.objectId && ctx.objectInOpening) { const l = ctx.objectInOpening(f.objectId, o); lv += l.points; parts.push(`${l.label} in the ${o.toLowerCase()} ${sgn(l.points)}`); }
        else if (f.fillingId) { const p = ctx.fillingPoints(f.fillingId); lv += p; parts.push(`filling in the ${o.toLowerCase()} ${sgn(p)}`); }
      }
    }
    const partnersIn = new Set(act.fills.flatMap((f) => (f.manPosition != null ? [`m${f.manPosition}`] : f.contributionId ? [`w${f.contributionId}`] : [])));
    const sev = severalPoints(partnersIn.size);
    if (sev) { lv += sev; parts.push(`several (${partnersIn.size}) ${sgn(sev)}`); }
    if (act.mouthDeep && fillsOf("MOUTH").some((f) => f.manPosition != null)) { lv += MOUTH_DEEP_POINTS; parts.push(`deep mouth ${sgn(MOUTH_DEEP_POINTS)}`); }
    }
  } else {
    const stepId = strand.kind === "PLACES" && who.placeStepId ? who.placeStepId : act.stepId;
    step = strand.steps.find((s) => s.id === stepId) ?? null;
    const base = step ? stepValueFor(step, who.role) : null;
    if (step == null || base == null) { valid = false; parts.push("no value for this role"); }
    else {
      lv = base;
      parts.push(`${step.code} ${step.name}${who.role !== "SELF" ? " " + who.role.toLowerCase() : ""} ${fmt(base)}`);
      if (who.role !== "SELF" && hasMen && step.manBonus) { lv += step.manBonus; parts.push(`man ${sgn(step.manBonus)}`); }
      // A strand that reads sentences counts "several" by the partners on her sites (the connection bonus) — never twice
      if (who.role !== "SELF" && !strand.usesContacts) { const sev = severalPoints(who.counterRole); if (sev) { lv += sev; parts.push(`several (${who.counterRole}) ${sgn(sev)}`); } }
    }
  }

  // the sentences (2026-12-09): her sites, what she does to others, the connections
  if (strand.usesContacts && ctx.contacts && who.contributionId) {
    const cv = contactValue(act.contacts ?? [], who.contributionId, ctx.contacts, act.inTurn ?? null, { noLoad: step?.includesSize === true, connections: act.connections });
    lv += cv.points;
    parts.push(...cv.parts);
    // the anal premium of the step: high where the anus in the picture is a step of its own, 0 where it is shown anyway
    if (step?.anusPoints && who.role !== "GIVES" && touchesHerAnus(act, who.contributionId, ctx)) { lv += step.anusPoints; parts.push(`anus at ${step.code} ${sgn(step.anusPoints)}`); }
  }

  const chosen = new Set([...act.optionIds, ...(who.optionIds ?? [])]);
  const filled = strand.usesContacts
    ? new Set((act.contacts ?? []).flatMap((c) => {
        const o = ctx.contacts?.sites.get(c.siteId)?.opening;
        return o && ctx.contacts?.actions.get(c.actionId)?.fills && "woman" in c.target && c.target.woman === who.contributionId ? [o] : [];
      }))
    : new Set(act.fills.map((f) => f.opening));
  const herSites = new Set((act.contacts ?? []).flatMap((c) => ("woman" in c.target && c.target.woman === who.contributionId ? [c.siteId] : [])));
  for (const m of modifierParts(strand, step, chosen, who.role, act.men.length, filled, herSites)) { lv += m.points; parts.push(`${m.name} ${sgn(m.points)}`); }

  // The object (a load on her body: not for the giver) — by the region chosen
  if (strand.objectPicker && act.objectId && ctx.objectByRegion && who.role !== "GIVES") {
    const region = strand.modifiers.find((m) => m.name === "Region");
    const names = region ? region.options.filter((o) => chosen.has(o.id)).map((o) => o.name) : [];
    const l = ctx.objectByRegion(act.objectId, names);
    if (l.points) lv += l.points;
    parts.push(`${l.label} ${sgn(l.points)}`);
  }

  if (strand.matrix && who.role !== "GIVES") {
    const def = strand.matrixDefault ?? MATRIX_DEFAULT;
    const cell = strand.matrix[act.exposure ?? def.exposure]?.[act.details ?? def.details] ?? 0;
    if (cell) { lv += cell; parts.push(`presentation ${sgn(cell)}`); }
  }
  // the scene description (S2b, 2026-12-14): focus (not for the giver), aroused, mood, public
  if (act.focus && who.role !== "GIVES" && who.contributionId === act.focus.contributionId) {
    const f = ctx.description?.focus(act.focus.siteId);
    if (f?.points) { lv += f.points; parts.push(`focus ${f.name} ${sgn(f.points)}`); }
  }
  if (who.aroused && strand.name && AROUSAL_STRAND_NAMES.has(strand.name)) { lv += AROUSAL_POINTS; parts.push(`aroused ${sgn(AROUSAL_POINTS)}`); }
  // her person marks (2026-12-15): on her acts in a strand, or on her acts that touch a port of hers
  for (const id of who.markIds ?? []) {
    const m = ctx.description?.mark?.(id);
    if (!m) continue;
    const hers = new Set((act.contacts ?? []).filter((c) => "woman" in c.target && c.target.woman === who.contributionId).map((c) => c.siteId));
    let pts = 0;
    for (const r of m.rows) {
      if (r.strandId ? r.strandId !== strand.id : !(r.siteId && hers.has(r.siteId))) continue;
      pts = Math.max(pts, who.role === "SELF" ? r.self : who.role === "GIVES" ? r.gives : r.receives);
    }
    if (pts) { lv += pts; parts.push(`${m.name} ${sgn(pts)}`); }
  }
  if (who.moodId && strand.id) {
    const m = ctx.description?.mood(who.moodId, strand.id, step?.id ?? null);
    if (m?.points) { lv += m.points; parts.push(`${m.name} ${sgn(m.points)}`); }
  }
  if (act.publicId) {
    const pu = ctx.description?.public(act.publicId);
    if (pu?.points) { lv += pu.points; parts.push(`${pu.name} ${sgn(pu.points)}`); }
  }
  if (who.signPoints) { lv += who.signPoints; parts.push(`signs ${sgn(who.signPoints)}`); }
  if (who.extraPoints) { lv += who.extraPoints; parts.push(`extras ${sgn(who.extraPoints)}`); }

  let value = Math.max(0, Math.min(ctx.cap, lv));
  if (act.abuse) {
    const anal = act.abuse.anusPoints && who.role !== "GIVES" && who.contributionId && touchesHerAnus(act, who.contributionId, ctx) ? act.abuse.anusPoints : 0;
    const av = Math.min(ctx.cap, act.abuse.value + (act.abuse.dehumanising ? 0.5 : 0) + anal);
    parts.push(`abuse frame ${fmt(av)}${anal ? ` (anus ${sgn(anal)})` : ""}`);
    // the frame as a surcharge (2026-12-10): it lifts the act to its level AND adds on top of the act — the higher counts
    const z = act.abuse.surcharge ?? 0;
    const onTop = z ? Math.min(ctx.cap, Math.max(0, lv) + z) : 0;
    if (z && onTop > av) parts.push(`frame surcharge ${sgn(z)}`);
    value = Math.max(value, av, onTop);
  }
  // catalogue values go in tenths (2026-12-07): round off what adding them leaves (0.1 + 0.2)
  return { value: Math.round(value * 10) / 10, parts, valid };
}

/** The abuse frame a person is lifted to (2026-12-13): the one who does it (GIVES) to the frame step's gives value —
 * the perpetrator carries less than the one it is done to; without one, the receive value as before */
export function abuseFrameValue(step: { valueSelf: number | null; valueReceives: number | null; valueGives: number | null }, role: PhotoActRoleName): number | null {
  if (role === "SELF") return step.valueSelf;
  if (role === "GIVES") return step.valueGives ?? step.valueReceives;
  return step.valueReceives;
}

/** Her counter role on an act: the men (her counterpart) and the women whose role differs from hers */
export function counterRoleOf(role: PhotoActRoleName, men: number, otherRoles: PhotoActRoleName[]): number {
  if (role === "SELF") return 0;
  return men + otherRoles.filter((r) => r !== role || role === "BOTH").length;
}

/** The loads an act reads, for the value function — shared with the card (which builds the same from its catalogue) */
export function valueContextOf(
  cap: number,
  c: { fillings: Map<string, number>; objects: Map<string, IntensityObjectLike & { name: string }>; scale: ObjectScale },
): ValueContext {
  return {
    cap,
    fillingPoints: (id) => c.fillings.get(id) ?? 0,
    objectInOpening: (id, opening) => {
      const o = c.objects.get(id);
      if (!o) return { points: 0, label: "object" };
      const l = objectLoad(o, opening, c.scale);
      return { points: l.points, label: `${o.name} (${describeLoad(o, opening, l, c.scale)})` };
    },
    objectByRegion: (id, names) => {
      const o = c.objects.get(id);
      if (!o) return { points: 0, label: "object" };
      const r = objectLoadForRegion(o, names, c.scale);
      return { points: r.points, label: `${o.name} (${describeLoad(o, r.opening, r.load, c.scale)})` };
    },
  };
}

