// Intensity spheres (ADR-0036 round 6, 2026-12-06): the rules that live outside the step table. Pure — shared by
// the services, the rating card and (from S2 on) the value calculation and its SQL mirror.

export const SPHERES = ["DISPLAY", "USE", "SEXUAL", "ABUSE"] as const;
export type Sphere = (typeof SPHERES)[number];

export const PHOTO_ACT_ROLES = ["SELF", "RECEIVES", "GIVES", "BOTH"] as const;
export type PhotoActRoleName = (typeof PHOTO_ACT_ROLES)[number];

export const OPENINGS = ["PUSSY", "ANUS", "MOUTH"] as const;
export type Opening = (typeof OPENINGS)[number];

/** Where a port sits on a person's block in the node view (S6, 2026-12-16): receiving left, giving right, dual below */
export const PORT_SIDES = ["LEFT", "RIGHT", "BOTTOM"] as const;
export type PortSide = (typeof PORT_SIDES)[number];

/** "Several at once": two or more people in the counter role, staggered (2 → +1 · 3–4 → +1.5 · 5+ → +2) */
export function severalPoints(counterRole: number): number {
  if (counterRole >= 5) return 2;
  if (counterRole >= 3) return 1.5;
  if (counterRole >= 2) return 1;
  return 0;
}

/** A second man in the same opening (DVP / DAP) carries the stretch on top of the person: +2 per extra man */
export const SAME_OPENING_POINTS = 2;
/** A deep mouth inside a multi-penetration (pure Oral keeps its Deep +1) */
export const MOUTH_DEEP_POINTS = 0.5;
/** The anus filled by anything in a penetration */
export const PENETRATION_ANUS_POINTS = 1.5;

/** The value a step gives a role; null where the role does not exist on it */
export type StepValues = { valueSelf: number | null; valueReceives: number | null; valueGives: number | null };
export function stepValueFor(step: StepValues, role: PhotoActRoleName): number | null {
  if (role === "SELF") return step.valueSelf;
  if (role === "RECEIVES") return step.valueReceives;
  if (role === "GIVES") return step.valueGives;
  if (step.valueReceives == null || step.valueGives == null) return null;
  return Math.max(step.valueReceives, step.valueGives);
}

/** The roles a step offers to these people: alone only herself; with others what its cells allow */
export function rolesOpen(
  step: StepValues & { bothAllowed: boolean; needsOthers: boolean },
  others: number,
  opts: { selfWithOthers?: boolean } = {},
): PhotoActRoleName[] {
  if (others === 0) return step.needsOthers || step.valueSelf == null ? [] : ["SELF"];
  const out: PhotoActRoleName[] = [];
  if (opts.selfWithOthers && step.valueSelf != null) out.push("SELF");
  if (step.valueReceives != null) out.push("RECEIVES");
  if (step.valueGives != null) out.push("GIVES");
  if (step.bothAllowed && step.valueReceives != null && step.valueGives != null) out.push("BOTH");
  return out;
}

/** A preset's ready combination, stored on IntensityPreset.payload */
export type PresetPayload = {
  /** [modifier name, option name] */
  options: [string, string][];
  /** The role of each chosen woman, in the order chosen */
  roles: PhotoActRoleName[];
  /** [opening, index of the chosen man (0 = the first) | object name (or an old filling name)] */
  fills: [Opening, number | string][];
  mouthDeep: boolean;
  // Recorded in the card (S4c fix 2026-12-07) — absent: the preset leaves the card's own as it is
  /** Exposure grade 0–3 / Details size 0–6; null = the default (Clear, M) */
  exposure?: number | null;
  details?: number | null;
  /** The abuse frame by [strand name, step code]; null = off */
  abuse?: { strand: string; step: string; dehumanising: boolean } | null;
  /** Each woman's own options (Climax), by her place in the order chosen */
  personOptions?: [string, string][][];
  /** Each woman's own place step (Finish) by code, by her place in the order chosen */
  places?: (string | null)[];
  /** The object by name (strands whose means is an object); null = none */
  object?: string | null;
  /** A woman with a strap-on (2026-12-08): [opening, her place in the order chosen, the object by name] */
  strapOns?: [Opening, number, string][];
  /** The sentences (2026-12-09), by names: [actor, target, site, action, with what | null, extras "Group:option"[]] — people as
   * "W1", "W2" … (women in the order chosen) or "M1", "M2" … (the men in the order chosen) */
  contacts?: PresetContact[];
};
export type PresetContact = [actor: string, target: string, site: string, action: string, withWhat: string | null, extras: string[]];

export function parsePresetPayload(raw: unknown): PresetPayload {
  const p = (raw && typeof raw === "object" ? raw : {}) as Partial<PresetPayload>;
  return {
    options: Array.isArray(p.options) ? (p.options.filter((x) => Array.isArray(x) && x.length === 2) as [string, string][]) : [],
    roles: Array.isArray(p.roles) ? (p.roles.filter((r) => (PHOTO_ACT_ROLES as readonly string[]).includes(r)) as PhotoActRoleName[]) : [],
    fills: Array.isArray(p.fills) ? (p.fills.filter((f) => Array.isArray(f) && (OPENINGS as readonly string[]).includes(f[0])) as [Opening, number | string][]) : [],
    mouthDeep: p.mouthDeep === true,
    ...(p.exposure !== undefined && { exposure: typeof p.exposure === "number" ? p.exposure : null }),
    ...(p.details !== undefined && { details: typeof p.details === "number" ? p.details : null }),
    ...(p.abuse !== undefined && {
      abuse: p.abuse && typeof p.abuse.strand === "string" && typeof p.abuse.step === "string" ? { strand: p.abuse.strand, step: p.abuse.step, dehumanising: p.abuse.dehumanising === true } : null,
    }),
    ...(Array.isArray(p.personOptions) && {
      personOptions: p.personOptions.map((list) => (Array.isArray(list) ? list.filter((x) => Array.isArray(x) && x.length === 2 && x.every((y) => typeof y === "string")) : [])),
    }),
    ...(Array.isArray(p.places) && { places: p.places.map((x) => (typeof x === "string" ? x : null)) }),
    ...(p.object !== undefined && { object: typeof p.object === "string" ? p.object : null }),
    ...(Array.isArray(p.contacts) && {
      contacts: p.contacts.filter((x): x is PresetContact =>
        Array.isArray(x) && x.length === 6 && [x[0], x[1], x[2], x[3]].every((v) => typeof v === "string") && (x[4] === null || typeof x[4] === "string") && Array.isArray(x[5]) && x[5].every((v) => typeof v === "string")),
    }),
    ...(Array.isArray(p.strapOns) && {
      strapOns: p.strapOns.filter((x): x is [Opening, number, string] => Array.isArray(x) && (OPENINGS as readonly unknown[]).includes(x[0]) && Number.isInteger(x[1]) && typeof x[2] === "string"),
    }),
  };
}

/** Modifiers a sentence strand says in its sentences instead (2026-12-09) — on a strand that reads sentences they
 * are not offered and count nothing; the catalogue shows them as such (2026-12-11) */
export const REPLACED_BY_CONTACTS = new Set(["Region", "Means", "Throat", "Depth", "2nd opening", "Several objects", "Condom", "Rough", "In turn", "Expelling", "Target", "Deep", "From"]);
/** Does this modifier count on its strand? Not when the strand reads sentences and the sentences say it */
export const replacedBySentences = (strand: { usesContacts: boolean }, modifier: { name: string }) => strand.usesContacts && REPLACED_BY_CONTACTS.has(modifier.name);
