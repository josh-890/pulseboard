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

export type ValueStep = {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
  valueSelf: number | null;
  valueReceives: number | null;
  valueGives: number | null;
  manBonus: number;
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
  fromStep: number | null;
  toStep: number | null;
  requiresOptionId: string | null;
  options: ValueOption[];
};
export type ValueStrand = {
  kind: "STEPS" | "OPENINGS" | "PLACES";
  matrix: number[][] | null;
  steps: ValueStep[];
  modifiers: ValueModifier[];
};

export type ValueAct = {
  stepId: string | null;
  /** M-positions of the men in the act */
  men: number[];
  optionIds: string[];
  fills: { opening: Opening; manPosition: number | null; fillingId: string | null }[];
  exposure: number | null;
  details: number | null;
  /** The Abuse frame: its step's value for her role (receives, or herself when self-inflicted) */
  abuse: { value: number; dehumanising: boolean } | null;
  mouthDeep: boolean;
};

export type ValueFor = {
  role: PhotoActRoleName;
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
};

export type ActValue = { value: number; parts: string[]; valid: boolean };

const fmt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const sgn = (v: number) => (v > 0 ? `+${fmt(v)}` : v < 0 ? `−${fmt(-v)}` : "±0");

function optionPoints(o: ValueOption, role: PhotoActRoleName, hasMen: boolean): number {
  if (role === "GIVES") return hasMen && o.pointsGiverMan != null ? o.pointsGiverMan : (o.pointsGiver ?? o.points);
  if (role === "RECEIVES") return o.pointsReceiver ?? o.points;
  return o.points;
}

/** The modifiers that count for her on this act: applicability by step range, condition and role; MULTI = the highest */
function modifierParts(strand: ValueStrand, step: ValueStep | null, chosen: Set<string>, role: PhotoActRoleName, hasMen: boolean) {
  const out: { name: string; points: number }[] = [];
  for (const m of strand.modifiers) {
    if (step && m.fromStep != null && step.sortOrder < m.fromStep) continue;
    if (step && m.toStep != null && step.sortOrder > m.toStep) continue;
    if (m.requiresOptionId && !chosen.has(m.requiresOptionId)) continue;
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

export function photoActValue(
  strand: ValueStrand,
  act: ValueAct,
  who: ValueFor,
  ctx: { cap: number; fillingPoints: (fillingId: string) => number },
): ActValue {
  const parts: string[] = [];
  const hasMen = act.men.length > 0;
  let lv = 0;
  let step: ValueStep | null = null;
  let valid = true;

  if (strand.kind === "OPENINGS") {
    // Every opening carries what fills it
    const fillsOf = (o: Opening) => act.fills.filter((f) => f.opening === o);
    const lowerMen = [...fillsOf("PUSSY"), ...fillsOf("ANUS")].filter((f) => f.manPosition != null);
    step = act.stepId ? (strand.steps.find((s) => s.id === act.stepId) ?? null) : (strand.steps[0] ?? null);
    const base = step?.valueReceives ?? null;
    if (!lowerMen.length || base == null) return { value: 0, parts: ["no man in pussy or anus"], valid: false };
    lv = base;
    parts.push(`${step!.code} ${step!.name} ${fmt(base)}`);
    if (fillsOf("ANUS").length) { lv += PENETRATION_ANUS_POINTS; parts.push(`Anus ${sgn(PENETRATION_ANUS_POINTS)}`); }
    for (const o of ["PUSSY", "ANUS"] as const) {
      const men = fillsOf(o).filter((f) => f.manPosition != null).length;
      if (men >= 2) { const p = SAME_OPENING_POINTS * (men - 1); lv += p; parts.push(`same opening (${o.toLowerCase()}) ${sgn(p)}`); }
      for (const f of fillsOf(o)) if (f.fillingId) { const p = ctx.fillingPoints(f.fillingId); lv += p; parts.push(`filling in the ${o.toLowerCase()} ${sgn(p)}`); }
    }
    const menIn = new Set(act.fills.flatMap((f) => (f.manPosition != null ? [f.manPosition] : [])));
    const sev = severalPoints(menIn.size);
    if (sev) { lv += sev; parts.push(`several (${menIn.size}) ${sgn(sev)}`); }
    if (act.mouthDeep && fillsOf("MOUTH").some((f) => f.manPosition != null)) { lv += MOUTH_DEEP_POINTS; parts.push(`deep mouth ${sgn(MOUTH_DEEP_POINTS)}`); }
  } else {
    const stepId = strand.kind === "PLACES" && who.placeStepId ? who.placeStepId : act.stepId;
    step = strand.steps.find((s) => s.id === stepId) ?? null;
    const base = step ? stepValueFor(step, who.role) : null;
    if (step == null || base == null) { valid = false; parts.push("no value for this role"); }
    else {
      lv = base;
      parts.push(`${step.code} ${step.name}${who.role !== "SELF" ? " " + who.role.toLowerCase() : ""} ${fmt(base)}`);
      if (who.role !== "SELF" && hasMen && step.manBonus) { lv += step.manBonus; parts.push(`man ${sgn(step.manBonus)}`); }
      if (who.role !== "SELF") { const sev = severalPoints(who.counterRole); if (sev) { lv += sev; parts.push(`several (${who.counterRole}) ${sgn(sev)}`); } }
    }
  }

  const chosen = new Set([...act.optionIds, ...(who.optionIds ?? [])]);
  for (const m of modifierParts(strand, step, chosen, who.role, hasMen)) { lv += m.points; parts.push(`${m.name} ${sgn(m.points)}`); }

  if (strand.matrix && who.role !== "GIVES") {
    const cell = strand.matrix[act.exposure ?? 1]?.[act.details ?? 3] ?? 0;
    if (cell) { lv += cell; parts.push(`presentation ${sgn(cell)}`); }
  }
  if (who.signPoints) { lv += who.signPoints; parts.push(`signs ${sgn(who.signPoints)}`); }
  if (who.extraPoints) { lv += who.extraPoints; parts.push(`extras ${sgn(who.extraPoints)}`); }

  let value = Math.max(0, Math.min(ctx.cap, lv));
  if (act.abuse) {
    const av = Math.min(ctx.cap, act.abuse.value + (act.abuse.dehumanising ? 0.5 : 0));
    parts.push(`abuse frame ${fmt(av)}`);
    value = Math.max(value, av); // the treatment sets the value, the highest counts
  }
  // catalogue values go in tenths (2026-12-07): round off what adding them leaves (0.1 + 0.2)
  return { value: Math.round(value * 10) / 10, parts, valid };
}

/** Her counter role on an act: the men (her counterpart) and the women whose role differs from hers */
export function counterRoleOf(role: PhotoActRoleName, men: number, otherRoles: PhotoActRoleName[]): number {
  if (role === "SELF") return 0;
  return men + otherRoles.filter((r) => r !== role || role === "BOTH").length;
}
