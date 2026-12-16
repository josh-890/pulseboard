// The spheres catalogue as a file (ADR-0036 round 6, S4d — grilled 2026-12-07): everything by names, so it moves
// between tenants — strands by sphere and name, steps by code, modifiers and options by name, a modifier's range by
// step codes and what it needs by [modifier, option], presets by name. The order in the file is the order.
// An import adds and changes, it never deletes; it is previewed first. Pure — shared by the service and its tests.
import { OPENINGS, parsePresetPayload, SPHERES, type Opening, type PresetPayload, type Sphere } from "@/lib/intensity-spheres";
import { OBJECT_KINDS, parseObjectScale, type ObjectKind, type ObjectScale } from "@/lib/intensity-objects";
import { parseConnectionBonus, type ConnectionBonus } from "@/lib/contact-value";

export const SPHERES_FILE_KIND = "pulseboard.intensity-spheres";
export const SPHERES_FILE_VERSION = 1;

type Limits = { minMen: number | null; minWomen: number | null; exactWomen: number | null; minOthers: number | null; maxOthers: number | null };
export type FileStep = {
  code: string; name: string; description: string | null;
  valueSelf: number | null; valueReceives: number | null; valueGives: number | null;
  manBonus: number; bothAllowed: boolean; needsOthers: boolean;
  /** The anal premium at the step and "the step already is the size" (2026-12-09); absent in older files → none */
  anusPoints: number | null; includesSize: boolean;
  /** On an abuse step: added on top of the act (2026-12-10); absent in older files → 0 */
  frameSurcharge: number;
  /** The value of the sphere boundary it starts */
  boundary: number | null;
};
export type FileOption = {
  name: string; hint: string | null; points: number; pointsReceiver: number | null; pointsGiver: number | null; pointsGiverMan: number | null;
  needsMen: boolean; isDefault: boolean;
};
export type FileModifier = {
  name: string; hint: string | null; kind: "TOGGLE" | "ONE" | "MULTI";
  load: boolean; giverOnly: boolean; perPerson: boolean; required: boolean; isTbd: boolean;
  /** The step codes it applies on; empty = all (2026-12-08 — older files: fromStep / toStep, read into this) */
  steps: string[];
  /** When it is offered, by names (older files: requires / requiresOpening, read into this) */
  when: FileCondition[];
  options: FileOption[];
};
/** A condition by names: one of these options of a modifier · one of these openings filled · a man present */
export type FileCondition = { option: string; of: string[] } | { opening: Opening[] } | { man: true } | { site: string[] };
export type FilePreset = {
  name: string; aliases: string[]; step: string | null;
  /** What it means, in words (2026-12-10); absent in older files → none */
  description?: string | null;
  payload: PresetPayload;
  limits: Limits;
};
export type FileStrand = {
  sphere: Sphere; name: string; hint: string | null; kind: "STEPS" | "OPENINGS" | "PLACES";
  matrix: number[][] | null; exposureAnchors: string[] | null;
  limits: { minWomen: number | null; maxWomen: number | null; minMen: number | null; minOthers: number | null };
  steps: FileStep[]; modifiers: FileModifier[]; presets: FilePreset[];
  /** Absent in older files: left as it is */
  objectPicker?: boolean;
  anusPoints?: number | null;
  /** [Exposure, Details] an act that names none gets — absent in older files: left as it is */
  matrixDefault?: [number, number];
  /** The strand reads sentences (2026-12-09) — absent in older files: left as it is */
  usesContacts?: boolean;
};
/** The contact model's catalogue (2026-12-09), by names */
export type FileContacts = {
  sites: {
    name: string; owner: "WOMAN" | "MAN" | "BOTH"; opening: Opening | null; area: string; description: string | null;
    /** The scene-description port (S1, 2026-12-14) — absent in older files: left as it is */
    closeness?: "NONE" | "INTIMATE" | "GENITAL"; depthReach?: string[]; fluids?: string[];
    /** S2c — absent in older files: left as it is */
    focusPoints?: number | null;
    /** Depth grades (2026-12-15) — absent in older files: left as they are */
    depthPoints?: number[]; depthAnchor?: string | null;
    /** S6 node view (2026-12-16) — absent in older files: left as it is */
    side?: "LEFT" | "RIGHT" | "BOTTOM";
  }[];
  /** Action families (S1) — absent in older files: left as they are */
  families?: { name: string; description: string | null; rule: "SHOW" | "CONTACT" | "INSERT" | "MANIPULATE" | "FLUID" | "AUDIENCE" | "CONTROL" | "NONE";
    /** the "+" details (2026-12-15) — absent in older files: left as they are */
    details?: string[] }[];
  /** Moods (S2c) with what they add per strand (by name), at steps by code — absent in older files: left as they are */
  moods?: { name: string; description: string | null; points: { strand: string; points: number | null; steps: string[] }[] }[];
  /** Sentence names (S4b) by names — absent in older files: left as they are */
  sentenceNames?: { name: string; aliases: string[]; action: string; with: string[]; sizes: string[]; object: string | null; at: string[]; leads: "SOURCE" | "TARGET" | "BOTH" | null; otherPerson: boolean | null; depth: string | null; description: string | null;
    /** its grades (2026-12-15) — absent in older files: none */
    grades?: { strand: string; codes: string[] } }[];
  /** Pose names (2026-12-15): tags as "Group · tag" — absent in older files: left as they are */
  poses?: { name: string; aliases: string[]; tags: string[]; description: string | null }[];
  /** Played role pairs (S2a) — absent in older files: left as they are */
  playedRoles?: { sideA: string; sideB: string; leads: "A" | "B" | null; description: string | null }[];
  actions: {
    name: string; description: string | null; fills: boolean; instruments: string[];
    /** S1 — absent in older files: left as they are */
    family?: string | null; manners?: string[]; means?: { site: string; sizes: string[] }[];
    /** S4b — told from the other side: stored as this verb at these ports, with this depth */
    inverseOf?: string | null; inverseAt?: string[]; inverseDepth?: string | null;
    /** 2026-12-15 — absent in older files: left as they are */
    detailsOn?: string[]; detailsOff?: string[];
    sites: { site: string; points: number; pointsGiver: number | null }[];
    extras: { name: string; hint?: string | null; sites: string[]; withWhat: string[]; steps?: { strand: string; codes: string[] }; options: { name: string; hint?: string | null; points: number; pointsGiver: number | null }[] }[];
  }[];
  bonus: ConnectionBonus;
};
export type FileObject = {
  name: string; aliases: string[]; kind: ObjectKind; group: string | null;
  diameterCm: number; lengthCm: number | null; form: number; texture: number; weird: number;
  openings: Opening[]; isGeneric: boolean; hint: string | null;
};
export type SpheresFile = {
  kind: typeof SPHERES_FILE_KIND;
  version: number;
  boundaries: { sphere: Sphere; value: number; title: string; description: string | null }[];
  fillings: { name: string; loadPoints: number }[];
  strands: FileStrand[];
  /** The object catalogue (2026-12-07) — absent in older files */
  objectGroups?: string[];
  /** [group, its parent] (2026-12-08) — absent: the groups keep their places */
  objectGroupParents?: [string, string][];
  objects?: FileObject[];
  objectScale?: ObjectScale;
  /** Sites, actions, extras, connection bonuses (2026-12-09) — absent in older files */
  contacts?: FileContacts;
};

// ── Reading a file ────────────────────────────────────────────────────────────
class FileError extends Error {}
const fail = (where: string, what: string): never => {
  throw new FileError(`${where}: ${what}`);
};
/** [Exposure 0–3, Details 0–6] */
const matrixDefaultOf = (v: unknown, where: string): [number, number] =>
  Array.isArray(v) && v.length === 2 && Number.isInteger(v[0]) && Number.isInteger(v[1]) && v[0] >= 0 && v[0] <= 3 && v[1] >= 0 && v[1] <= 6
    ? [v[0] as number, v[1] as number]
    : fail(where, "matrixDefault must be [Exposure 0–3, Details 0–6]");
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const str = (o: Record<string, unknown>, k: string, where: string): string => {
  const v = o[k];
  if (typeof v !== "string" || !v.trim()) return fail(where, `${k} must be a text`);
  return v.trim();
};
const optStr = (o: Record<string, unknown>, k: string): string | null => (typeof o[k] === "string" && (o[k] as string).trim() ? (o[k] as string).trim() : null);
const num = (o: Record<string, unknown>, k: string, where: string): number => {
  const v = o[k];
  if (typeof v !== "number" || !Number.isFinite(v)) return fail(where, `${k} must be a number`);
  return v;
};
const optNum = (o: Record<string, unknown>, k: string, where: string): number | null => (o[k] == null ? null : num(o, k, where));
const bool = (o: Record<string, unknown>, k: string): boolean => o[k] === true;
const arr = (o: Record<string, unknown>, k: string, where: string): unknown[] => {
  const v = o[k] ?? [];
  if (!Array.isArray(v)) return fail(where, `${k} must be a list`);
  return v;
};
const oneOf = <T extends string>(o: Record<string, unknown>, k: string, allowed: readonly T[], where: string): T => {
  const v = o[k];
  if (typeof v !== "string" || !(allowed as readonly string[]).includes(v)) return fail(where, `${k} must be one of ${allowed.join(", ")}`);
  return v as T;
};
const unique = (names: string[], where: string, what: string) => {
  const seen = new Set<string>();
  for (const n of names) {
    if (seen.has(n)) fail(where, `${what} “${n}” appears twice`);
    seen.add(n);
  }
};

/** Reads and checks a file; throws a message that names the place */
export function parseSpheresFile(raw: unknown): SpheresFile {
  try {
    if (!isObj(raw) || raw.kind !== SPHERES_FILE_KIND) fail("File", "not a spheres catalogue export");
    const f = raw as Record<string, unknown>;
    if (f.version !== SPHERES_FILE_VERSION) fail("File", `version ${String(f.version)} is not supported`);
    const boundaries = arr(f, "boundaries", "File").map((b, i) => {
      const w = `Boundary ${i + 1}`;
      if (!isObj(b)) return fail(w, "not an entry");
      return { sphere: oneOf(b, "sphere", SPHERES, w), value: num(b, "value", w), title: str(b, "title", w), description: optStr(b, "description") };
    });
    const fillings = arr(f, "fillings", "File").map((x, i) => {
      const w = `Filling ${i + 1}`;
      if (!isObj(x)) return fail(w, "not an entry");
      return { name: str(x, "name", w), loadPoints: num(x, "loadPoints", w) };
    });
    unique(fillings.map((x) => x.name), "Fillings", "the filling");
    const strands = arr(f, "strands", "File").map((x, i): FileStrand => {
      if (!isObj(x)) return fail(`Strand ${i + 1}`, "not an entry");
      const w = `Strand ${typeof x.name === "string" ? x.name : i + 1}`;
      const lim = isObj(x.limits) ? x.limits : {};
      const matrix = x.matrix == null ? null : x.matrix;
      if (matrix !== null && !(Array.isArray(matrix) && matrix.length === 4 && matrix.every((r) => Array.isArray(r) && r.length === 7 && r.every((v) => typeof v === "number")))) fail(w, "matrix must be 4 × 7 numbers");
      const anchors = x.exposureAnchors == null ? null : x.exposureAnchors;
      if (anchors !== null && !(Array.isArray(anchors) && anchors.length === 4 && anchors.every((a) => typeof a === "string"))) fail(w, "exposureAnchors must be 4 texts");
      const steps = arr(x, "steps", w).map((s, j): FileStep => {
        const ws = `${w} · step ${j + 1}`;
        if (!isObj(s)) return fail(ws, "not an entry");
        return {
          code: str(s, "code", ws), name: str(s, "name", ws), description: optStr(s, "description"),
          valueSelf: optNum(s, "valueSelf", ws), valueReceives: optNum(s, "valueReceives", ws), valueGives: optNum(s, "valueGives", ws),
          manBonus: s.manBonus == null ? 0 : num(s, "manBonus", ws), bothAllowed: s.bothAllowed !== false, needsOthers: bool(s, "needsOthers"),
          anusPoints: optNum(s, "anusPoints", ws), includesSize: bool(s, "includesSize"),
          frameSurcharge: s.frameSurcharge == null ? 0 : num(s, "frameSurcharge", ws),
          boundary: optNum(s, "boundary", ws),
        };
      });
      unique(steps.map((s) => s.code), w, "the step code");
      const modifiers = arr(x, "modifiers", w).map((m, j): FileModifier => {
        if (!isObj(m)) return fail(`${w} · modifier ${j + 1}`, "not an entry");
        const wm = `${w} · ${typeof m.name === "string" ? m.name : `modifier ${j + 1}`}`;
        const options = arr(m, "options", wm).map((o, k): FileOption => {
          const wo = `${wm} · option ${k + 1}`;
          if (!isObj(o)) return fail(wo, "not an entry");
          return {
            name: str(o, "name", wo), hint: optStr(o, "hint"), points: num(o, "points", wo),
            pointsReceiver: optNum(o, "pointsReceiver", wo), pointsGiver: optNum(o, "pointsGiver", wo), pointsGiverMan: optNum(o, "pointsGiverMan", wo),
            needsMen: bool(o, "needsMen"), isDefault: bool(o, "isDefault"),
          };
        });
        unique(options.map((o) => o.name), wm, "the option");
        // the steps: a list of codes, or an older file's range
        let stepCodes: string[];
        if (m.steps !== undefined) stepCodes = arr(m, "steps", wm).map((c) => (typeof c === "string" ? c : fail(wm, "steps must be codes")));
        else {
          const fromStep = optStr(m, "fromStep"), toStep = optStr(m, "toStep");
          const a = fromStep ? steps.findIndex((s) => s.code === fromStep) : 0, b = toStep ? steps.findIndex((s) => s.code === toStep) : steps.length - 1;
          stepCodes = fromStep || toStep ? steps.slice(Math.max(0, a), b + 1).map((s) => s.code) : [];
        }
        for (const c of stepCodes) if (!steps.some((s) => s.code === c)) fail(wm, `step ${c} is not in the strand`);
        // the conditions: a list, or an older file's "requires" / "requiresOpening"
        let when: FileCondition[];
        if (m.when !== undefined) {
          when = arr(m, "when", wm).map((c): FileCondition => {
            if (!isObj(c)) return fail(wm, "a condition is not an entry");
            if (typeof c.option === "string" && Array.isArray(c.of) && c.of.length && c.of.every((v) => typeof v === "string")) return { option: c.option, of: c.of as string[] };
            if (Array.isArray(c.opening) && c.opening.length && c.opening.every((v) => (OPENINGS as readonly unknown[]).includes(v))) return { opening: c.opening as Opening[] };
            if (c.man === true) return { man: true };
            if (Array.isArray(c.site) && c.site.length && c.site.every((v) => typeof v === "string")) return { site: c.site as string[] };
            return fail(wm, "a condition is not understood");
          });
        } else {
          const req = m.requires;
          when = [];
          if (Array.isArray(req) && req.length === 2 && req.every((r) => typeof r === "string")) when.push({ option: req[0] as string, of: [req[1] as string] });
          if (m.requiresOpening != null) when.push({ opening: [oneOf(m, "requiresOpening", OPENINGS, wm)] });
        }
        return {
          name: str(m, "name", wm), hint: optStr(m, "hint"), kind: oneOf(m, "kind", ["TOGGLE", "ONE", "MULTI"] as const, wm),
          load: bool(m, "load"), giverOnly: bool(m, "giverOnly"), perPerson: bool(m, "perPerson"), required: bool(m, "required"), isTbd: bool(m, "isTbd"),
          steps: stepCodes, when, options,
        };
      });
      unique(modifiers.map((m) => m.name), w, "the modifier");
      for (const m of modifiers) for (const c of m.when) {
        if (!("option" in c)) continue;
        const other = modifiers.find((o) => o.name === c.option && o.name !== m.name);
        if (!other || c.of.some((x) => !other.options.some((p) => p.name === x))) fail(`${w} · ${m.name}`, `it needs ${c.option} · ${c.of.join(" or ")}, which the strand does not have`);
      }
      const presets = arr(x, "presets", w).map((p, j): FilePreset => {
        const wp = `${w} · preset ${j + 1}`;
        if (!isObj(p)) return fail(wp, "not an entry");
        const pl = isObj(p.payload) ? p.payload : {};
        const pll = isObj(p.limits) ? p.limits : {};
        const step = optStr(p, "step");
        if (step && !steps.some((s) => s.code === step)) fail(wp, `step ${step} is not in the strand`);
        return {
          name: str(p, "name", wp),
          aliases: arr(p, "aliases", wp).filter((a): a is string => typeof a === "string"),
          ...(p.description !== undefined && { description: optStr(p, "description") }),
          step,
          payload: parsePresetPayload(pl),
          limits: { minMen: optNum(pll, "minMen", wp), minWomen: optNum(pll, "minWomen", wp), exactWomen: optNum(pll, "exactWomen", wp), minOthers: optNum(pll, "minOthers", wp), maxOthers: optNum(pll, "maxOthers", wp) },
        };
      });
      return {
        sphere: oneOf(x, "sphere", SPHERES, w), name: str(x, "name", w), hint: optStr(x, "hint"), kind: oneOf(x, "kind", ["STEPS", "OPENINGS", "PLACES"] as const, w),
        matrix: matrix as number[][] | null, exposureAnchors: anchors as string[] | null,
        limits: { minWomen: optNum(lim, "minWomen", w), maxWomen: optNum(lim, "maxWomen", w), minMen: optNum(lim, "minMen", w), minOthers: optNum(lim, "minOthers", w) },
        steps, modifiers, presets,
        ...(x.objectPicker !== undefined && { objectPicker: bool(x, "objectPicker") }),
        ...(x.anusPoints !== undefined && { anusPoints: optNum(x, "anusPoints", w) }),
        ...(x.matrixDefault !== undefined && { matrixDefault: matrixDefaultOf(x.matrixDefault, w) }),
        ...(x.usesContacts !== undefined && { usesContacts: bool(x, "usesContacts") }),
      };
    });
    unique(strands.map((s) => `${s.sphere} ${s.name}`), "File", "the strand");
    unique(strands.flatMap((s) => s.presets.map((p) => p.name)), "File", "the preset");
    const objectGroups = f.objectGroups === undefined ? undefined : arr(f, "objectGroups", "File").map((g, i) => (typeof g === "string" && g.trim() ? g.trim() : fail(`Object group ${i + 1}`, "must be a text")));
    if (objectGroups) unique(objectGroups, "Object groups", "the group");
    const objectGroupParents = f.objectGroupParents === undefined ? undefined : arr(f, "objectGroupParents", "File").map((x, i): [string, string] => {
      const ok = Array.isArray(x) && x.length === 2 && x.every((v) => typeof v === "string" && (objectGroups ?? []).includes(v));
      return ok ? [x[0] as string, x[1] as string] : fail(`Object group parent ${i + 1}`, "must name two groups of the file");
    });
    const objects = f.objects === undefined ? undefined : arr(f, "objects", "File").map((x, i): FileObject => {
      if (!isObj(x)) return fail(`Object ${i + 1}`, "not an entry");
      const w = `Object ${typeof x.name === "string" ? x.name : i + 1}`;
      const grade = (k: string, lo: number, hi: number) => { const v = num(x, k, w); return Number.isInteger(v) && v >= lo && v <= hi ? v : fail(w, `${k} must be ${lo}–${hi}`); };
      const openings = arr(x, "openings", w).filter((o): o is Opening => (OPENINGS as readonly string[]).includes(o as string));
      const group = optStr(x, "group");
      if (group && !(objectGroups ?? []).includes(group)) fail(w, `its group “${group}” is not in the file`);
      return {
        name: str(x, "name", w), aliases: arr(x, "aliases", w).filter((a): a is string => typeof a === "string"), kind: oneOf(x, "kind", OBJECT_KINDS, w), group,
        diameterCm: num(x, "diameterCm", w), lengthCm: optNum(x, "lengthCm", w), form: grade("form", 1, 5), texture: grade("texture", 1, 5), weird: grade("weird", 0, 3),
        openings: openings.length ? openings : [...OPENINGS], isGeneric: bool(x, "isGeneric"), hint: optStr(x, "hint"),
      };
    });
    if (objects) unique(objects.map((o) => o.name), "Objects", "the object");
    const objectScale = f.objectScale === undefined ? undefined : parseObjectScale(JSON.stringify(f.objectScale));
    const contacts = f.contacts === undefined ? undefined : readContacts(f.contacts);
    if (contacts) {
      // the steps an extra or a mood is limited to must be the file's (S2c)
      const check = (where: string, strand: string, codes: string[]) => {
        const st = strands.find((x) => x.name === strand);
        if (!st) fail(where, `the strand “${strand}” is not in the file`);
        for (const c of codes) if (!st!.steps.some((y) => y.code === c)) fail(where, `step ${c} is not in “${strand}”`);
      };
      for (const a of contacts.actions) for (const e of a.extras) if (e.steps) check(`Action ${a.name} · ${e.name}`, e.steps.strand, e.steps.codes);
      for (const m of contacts.moods ?? []) for (const p of m.points) check(`Mood ${m.name}`, p.strand, p.steps);
    }
    return {
      kind: SPHERES_FILE_KIND, version: SPHERES_FILE_VERSION, boundaries, fillings, strands,
      ...(objectGroups && { objectGroups }), ...(objectGroupParents && { objectGroupParents }), ...(objects && { objects }), ...(objectScale && { objectScale }), ...(contacts && { contacts }),
    };
  } catch (e) {
    if (e instanceof FileError) throw e;
    throw new FileError(`File: ${e instanceof Error ? e.message : "cannot be read"}`);
  }
}

function readContacts(raw: unknown): FileContacts {
  if (!isObj(raw)) return fail("Contacts", "not an entry");
  const sites = arr(raw, "sites", "Contacts").map((x, i): FileContacts["sites"][number] => {
    if (!isObj(x)) return fail(`Site ${i + 1}`, "not an entry");
    const w = `Site ${typeof x.name === "string" ? x.name : i + 1}`;
    const opening = optStr(x, "opening");
    if (opening && !(OPENINGS as readonly string[]).includes(opening)) fail(w, `opening must be one of ${OPENINGS.join(", ")}`);
    return {
      name: str(x, "name", w), owner: oneOf(x, "owner", ["WOMAN", "MAN", "BOTH"] as const, w), opening: (opening as Opening | null) ?? null, area: str(x, "area", w), description: optStr(x, "description"),
      ...(x.closeness !== undefined && { closeness: oneOf(x, "closeness", ["NONE", "INTIMATE", "GENITAL"] as const, w) }),
      ...(x.depthReach !== undefined && { depthReach: arr(x, "depthReach", w).filter((v): v is string => typeof v === "string") }),
      ...(x.fluids !== undefined && { fluids: arr(x, "fluids", w).filter((v): v is string => typeof v === "string") }),
      ...(x.focusPoints !== undefined && { focusPoints: optNum(x, "focusPoints", w) }),
      ...(x.depthPoints !== undefined && { depthPoints: arr(x, "depthPoints", w).map((v) => (typeof v === "number" ? v : fail(w, "depthPoints must be numbers"))) }),
      ...(x.depthAnchor !== undefined && { depthAnchor: optStr(x, "depthAnchor") }),
      ...(x.side !== undefined && { side: oneOf(x, "side", ["LEFT", "RIGHT", "BOTTOM"] as const, w) }),
    };
  });
  unique(sites.map((s) => s.name), "Contacts", "the site");
  const known = new Set(sites.map((s) => s.name));
  const texts = (o: Record<string, unknown>, k: string, w: string) => arr(o, k, w).filter((v): v is string => typeof v === "string");
  const families = raw.families === undefined ? undefined : arr(raw, "families", "Contacts").map((x, i): NonNullable<FileContacts["families"]>[number] => {
    if (!isObj(x)) return fail(`Family ${i + 1}`, "not an entry");
    const w = `Family ${typeof x.name === "string" ? x.name : i + 1}`;
    return { name: str(x, "name", w), description: optStr(x, "description"), rule: oneOf(x, "rule", ["SHOW", "CONTACT", "INSERT", "MANIPULATE", "FLUID", "AUDIENCE", "CONTROL", "NONE"] as const, w),
      ...(x.details !== undefined && { details: texts(x, "details", w) }) };
  });
  if (families) unique(families.map((f) => f.name), "Contacts", "the family");
  const actions = arr(raw, "actions", "Contacts").map((x, i): FileContacts["actions"][number] => {
    if (!isObj(x)) return fail(`Action ${i + 1}`, "not an entry");
    const w = `Action ${typeof x.name === "string" ? x.name : i + 1}`;
    const at = arr(x, "sites", w).map((y, k) => {
      if (!isObj(y)) return fail(`${w} site ${k + 1}`, "not an entry");
      const site = str(y, "site", w);
      if (!known.has(site)) fail(w, `the site “${site}” is not in the file`);
      return { site, points: num(y, "points", w), pointsGiver: optNum(y, "pointsGiver", w) };
    });
    unique(at.map((s) => s.site), w, "the site");
    const extras = arr(x, "extras", w).map((y, k) => {
      if (!isObj(y)) return fail(`${w} extra ${k + 1}`, "not an entry");
      const wg = `${w} · ${typeof y.name === "string" ? y.name : k + 1}`;
      const gs = texts(y, "sites", wg);
      for (const s of gs) if (!at.some((a) => a.site === s)) fail(wg, `“${s}” is not a site of the action`);
      const options = arr(y, "options", wg).map((o, n) => (isObj(o) ? { name: str(o, "name", wg), ...(o.hint !== undefined && { hint: optStr(o, "hint") }), points: num(o, "points", wg), pointsGiver: optNum(o, "pointsGiver", wg) } : fail(`${wg} option ${n + 1}`, "not an entry")));
      if (!options.length) fail(wg, "needs an option");
      unique(options.map((o) => o.name), wg, "the option");
      let steps: { strand: string; codes: string[] } | undefined;
      if (y.steps != null) {
        if (!isObj(y.steps)) return fail(wg, "steps must be { strand, codes }");
        steps = { strand: str(y.steps, "strand", wg), codes: texts(y.steps, "codes", wg) };
      }
      return { name: str(y, "name", wg), ...(y.hint !== undefined && { hint: optStr(y, "hint") }), sites: gs, withWhat: texts(y, "withWhat", wg), ...(steps && { steps }), options };
    });
    unique(extras.map((e) => e.name), w, "the extra");
    const family = x.family === undefined ? undefined : optStr(x, "family");
    if (family && families && !families.some((f) => f.name === family)) fail(w, `the family “${family}” is not in the file`);
    const means = x.means === undefined ? undefined : arr(x, "means", w).map((y, k) => {
      if (!isObj(y)) return fail(`${w} means ${k + 1}`, "not an entry");
      const site = str(y, "site", w);
      if (!known.has(site)) fail(w, `the port “${site}” is not in the file`);
      return { site, sizes: texts(y, "sizes", w) };
    });
    const inverseAt = x.inverseAt === undefined ? undefined : texts(x, "inverseAt", w);
    for (const n of inverseAt ?? []) if (!known.has(n)) fail(w, `the port “${n}” is not in the file`);
    return {
      ...(x.inverseOf !== undefined && { inverseOf: optStr(x, "inverseOf") }), ...(inverseAt && { inverseAt }), ...(x.inverseDepth !== undefined && { inverseDepth: optStr(x, "inverseDepth") }),
      ...(x.detailsOn !== undefined && { detailsOn: texts(x, "detailsOn", w) }), ...(x.detailsOff !== undefined && { detailsOff: texts(x, "detailsOff", w) }),
      name: str(x, "name", w), description: optStr(x, "description"), fills: bool(x, "fills"), instruments: texts(x, "instruments", w),
      ...(family !== undefined && { family }), ...(x.manners !== undefined && { manners: texts(x, "manners", w) }), ...(means && { means }),
      sites: at, extras,
    };
  });
  unique(actions.map((a) => a.name), "Contacts", "the action");
  for (const a of actions) if (a.inverseOf && !actions.some((b) => b.name === a.inverseOf)) fail(`Action ${a.name}`, `its canonical verb “${a.inverseOf}” is not in the file`);
  const sentenceNames = raw.sentenceNames === undefined ? undefined : arr(raw, "sentenceNames", "Contacts").map((x, i): NonNullable<FileContacts["sentenceNames"]>[number] => {
    if (!isObj(x)) return fail(`Name ${i + 1}`, "not an entry");
    const w = `Name ${typeof x.name === "string" ? x.name : i + 1}`;
    const action = str(x, "action", w);
    if (!actions.some((a) => a.name === action)) fail(w, `the verb “${action}” is not in the file`);
    const ports = (k: string) => { const v = texts(x, k, w); for (const n of v) if (!known.has(n)) fail(w, `the port “${n}” is not in the file`); return v; };
    const leads = optStr(x, "leads");
    if (leads !== null && !["SOURCE", "TARGET", "BOTH"].includes(leads)) fail(w, "leads must be SOURCE, TARGET, BOTH or null");
    return {
      name: str(x, "name", w), aliases: texts(x, "aliases", w), action, with: ports("with"), sizes: texts(x, "sizes", w), object: optStr(x, "object"), at: ports("at"),
      leads: leads as "SOURCE" | "TARGET" | "BOTH" | null, otherPerson: typeof x.otherPerson === "boolean" ? x.otherPerson : null, depth: optStr(x, "depth"), description: optStr(x, "description"),
      ...(isObj(x.grades) && { grades: { strand: str(x.grades, "strand", w), codes: texts(x.grades, "codes", w) } }),
    };
  });
  if (sentenceNames) unique(sentenceNames.map((n) => n.name), "Contacts", "the name");
  const poses = raw.poses === undefined ? undefined : arr(raw, "poses", "Contacts").map((x, i): NonNullable<FileContacts["poses"]>[number] => {
    if (!isObj(x)) return fail(`Pose ${i + 1}`, "not an entry");
    const w = `Pose ${typeof x.name === "string" ? x.name : i + 1}`;
    const tags = texts(x, "tags", w);
    for (const t of tags) if (!t.includes(" · ")) fail(w, `the tag “${t}” must read “Group · tag”`);
    return { name: str(x, "name", w), aliases: texts(x, "aliases", w), tags, description: optStr(x, "description") };
  });
  if (poses) unique(poses.map((n) => n.name), "Contacts", "the pose");
  const moods = raw.moods === undefined ? undefined : arr(raw, "moods", "Contacts").map((x, i): NonNullable<FileContacts["moods"]>[number] => {
    if (!isObj(x)) return fail(`Mood ${i + 1}`, "not an entry");
    const w = `Mood ${typeof x.name === "string" ? x.name : i + 1}`;
    const points = arr(x, "points", w).map((y, k) => (isObj(y) ? { strand: str(y, "strand", w), points: optNum(y, "points", w), steps: texts(y, "steps", w) } : fail(`${w} points ${k + 1}`, "not an entry")));
    unique(points.map((p) => p.strand), w, "the strand");
    return { name: str(x, "name", w), description: optStr(x, "description"), points };
  });
  if (moods) unique(moods.map((m) => m.name), "Contacts", "the mood");
  const playedRoles = raw.playedRoles === undefined ? undefined : arr(raw, "playedRoles", "Contacts").map((x, i): NonNullable<FileContacts["playedRoles"]>[number] => {
    if (!isObj(x)) return fail(`Played role ${i + 1}`, "not an entry");
    const w = `Played role ${i + 1}`;
    const leads = optStr(x, "leads");
    if (leads !== null && leads !== "A" && leads !== "B") fail(w, "leads must be A, B or null");
    return { sideA: str(x, "sideA", w), sideB: str(x, "sideB", w), leads: leads as "A" | "B" | null, description: optStr(x, "description") };
  });
  if (playedRoles) unique(playedRoles.map((r) => `${r.sideA} / ${r.sideB}`), "Contacts", "the played role");
  return { sites, ...(families && { families }), ...(moods && { moods }), ...(playedRoles && { playedRoles }), ...(sentenceNames && { sentenceNames }), ...(poses && { poses }), actions, bonus: parseConnectionBonus(JSON.stringify(raw.bonus ?? null)) };
}

// ── The plan ──────────────────────────────────────────────────────────────────
export type SpheresChange = { kind: "add" | "change"; area: string; what: string; details: string[] };
export type SpheresPlan = { changes: SpheresChange[]; unchanged: number };

const show = (v: unknown): string => (v == null ? "—" : typeof v === "string" ? `“${v}”` : JSON.stringify(v));
/** The fields that differ, as "field old → new" (lists and objects compared as JSON) */
export function fieldChanges<T extends Record<string, unknown>>(before: T, after: T, skip: string[] = []): string[] {
  const out: string[] = [];
  for (const k of Object.keys(after)) {
    if (skip.includes(k)) continue;
    if (JSON.stringify(before[k] ?? null) !== JSON.stringify(after[k] ?? null)) out.push(`${k} ${show(before[k])} → ${show(after[k])}`);
  }
  return out;
}

const SPHERE_NAME: Record<Sphere, string> = { DISPLAY: "Display", USE: "Use", SEXUAL: "Sexual", ABUSE: "Abuse" };

/** What an import would add and change against the current catalogue (never what it would delete — it does not) */
export function planSpheresImport(current: SpheresFile, incoming: SpheresFile): SpheresPlan {
  const changes: SpheresChange[] = [];
  let unchanged = 0;
  const note = (kind: SpheresChange["kind"], area: string, what: string, details: string[] = []) => changes.push({ kind, area, what, details });
  const compare = <T extends Record<string, unknown>>(area: string, what: string, before: T | undefined, after: T, skip: string[] = []) => {
    if (!before) return note("add", area, what);
    const d = fieldChanges(before, after, skip);
    if (d.length) note("change", area, what, d);
    else unchanged++;
  };

  for (const b of incoming.boundaries) {
    compare("Boundaries", `${SPHERE_NAME[b.sphere]} ${b.value} ${b.title}`, current.boundaries.find((x) => x.sphere === b.sphere && x.value === b.value), b);
  }
  for (const f of incoming.fillings) compare("Fillings", f.name, current.fillings.find((x) => x.name === f.name), f);
  for (const g of incoming.objectGroups ?? []) if (!(current.objectGroups ?? []).includes(g)) note("add", "Object groups", g);
  if (incoming.objectGroupParents) {
    const was = new Map((current.objectGroupParents ?? []).map(([g, p]) => [g, p]));
    const now = new Map(incoming.objectGroupParents.map(([g, p]) => [g, p]));
    for (const g of incoming.objectGroups ?? []) {
      const a = was.get(g) ?? null, b = now.get(g) ?? null;
      if (a !== b && (current.objectGroups ?? []).includes(g)) note("change", "Object groups", g, [`parent ${a ?? "—"} → ${b ?? "—"}`]);
    }
  }
  for (const o of incoming.objects ?? []) compare("Objects", o.name, current.objects?.find((x) => x.name === o.name), o);
  if (incoming.objectScale) compare("Object scale", "scale", current.objectScale, incoming.objectScale);
  if (incoming.contacts) {
    const cc = current.contacts;
    for (const s of incoming.contacts.sites) compare("Sites", s.name, cc?.sites.find((x) => x.name === s.name), s);
    for (const f of incoming.contacts.families ?? []) compare("Families", f.name, cc?.families?.find((x) => x.name === f.name), f);
    for (const n of incoming.contacts.sentenceNames ?? []) compare("Names", n.name, cc?.sentenceNames?.find((x) => x.name === n.name), n);
    for (const n of incoming.contacts.poses ?? []) compare("Poses", n.name, cc?.poses?.find((x) => x.name === n.name), n);
    for (const r of incoming.contacts.playedRoles ?? []) {
      compare("Played roles", `${r.sideA} / ${r.sideB}`, cc?.playedRoles?.find((x) => x.sideA === r.sideA && x.sideB === r.sideB), r);
    }
    for (const m of incoming.contacts.moods ?? []) {
      const cm = cc?.moods?.find((x) => x.name === m.name);
      compare("Moods", m.name, cm, m, ["points"]);
      for (const p of m.points) compare("Moods", `${m.name} in ${p.strand}`, cm?.points.find((x) => x.strand === p.strand), p);
    }
    for (const a of incoming.contacts.actions) {
      const ca = cc?.actions.find((x) => x.name === a.name);
      compare("Actions", a.name, ca, a, ["sites", "extras"]);
      for (const s of a.sites) compare("Actions", `${a.name} at ${s.site}`, ca?.sites.find((x) => x.site === s.site), s);
      for (const e of a.extras) {
        const ce = ca?.extras.find((x) => x.name === e.name);
        compare("Actions", `${a.name} · extra ${e.name}`, ce, e, ["options"]);
        for (const o of e.options) compare("Actions", `${a.name} · ${e.name} · ${o.name}`, ce?.options.find((x) => x.name === o.name), o);
      }
    }
    compare("Connection bonus", "bonus", cc?.bonus, incoming.contacts.bonus);
  }
  for (const s of incoming.strands) {
    const area = `${SPHERE_NAME[s.sphere]} · ${s.name}`;
    const cur = current.strands.find((x) => x.sphere === s.sphere && x.name === s.name);
    compare(area, "strand", cur, s, ["steps", "modifiers", "presets"]);
    if (!cur) {
      if (s.steps.length || s.modifiers.length || s.presets.length) {
        changes[changes.length - 1]!.details.push(`${s.steps.length} steps · ${s.modifiers.length} modifiers · ${s.presets.length} presets`);
      }
      continue;
    }
    const stepOrder = (list: FileStep[]) => list.map((x) => x.code).join(" ");
    if (stepOrder(cur.steps.filter((x) => s.steps.some((y) => y.code === x.code))) !== stepOrder(s.steps.filter((x) => cur.steps.some((y) => y.code === x.code)))) {
      note("change", area, "step order", [`${stepOrder(cur.steps)} → ${stepOrder(s.steps)}`]);
    }
    for (const st of s.steps) compare(area, `step ${st.code} ${st.name}`, cur.steps.find((x) => x.code === st.code), st);
    for (const m of s.modifiers) {
      const cm = cur.modifiers.find((x) => x.name === m.name);
      compare(area, `modifier ${m.name}`, cm, m, ["options"]);
      if (!cm) {
        changes[changes.length - 1]!.details.push(`options ${m.options.map((o) => o.name).join(", ") || "—"}`);
        continue;
      }
      for (const o of m.options) compare(area, `${m.name} · ${o.name}`, cm.options.find((x) => x.name === o.name), o);
    }
    for (const p of s.presets) compare(area, `preset ${p.name}`, cur.presets.find((x) => x.name === p.name), p);
  }
  // a preset that moves to another strand shows as added there; name it
  for (const c of changes) {
    if (c.kind !== "add" || !c.what.startsWith("preset ")) continue;
    const name = c.what.slice(7);
    const elsewhere = current.strands.find((s) => s.presets.some((p) => p.name === name));
    if (elsewhere) {
      c.kind = "change";
      c.details.push(`moves from ${SPHERE_NAME[elsewhere.sphere]} · ${elsewhere.name}`);
    }
  }
  return { changes, unchanged };
}
