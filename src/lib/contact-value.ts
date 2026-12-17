// The contact model's value (2026-12-09): what the sentences of an act — who · action · where (person + site) · with
// what — add to a woman's value on top of the step. Pure. For each of her sites the strongest contact counts (site ×
// action points, its extras, and what fills an opening by its object load); what she does to others counts by the
// giver's points; connections come from a table: another partner / object in the same opening, openings at once or
// several partners at once (the higher of the two — they never stack), in turn.
import type { Opening } from "@/lib/intensity-spheres";

export type PersonRef = { woman: string } | { man: number };
export type ContactLike = {
  actor: PersonRef;
  target: PersonRef;
  siteId: string;
  actionId: string;
  objectId?: string | null;
  instrument?: string | null;
  extraOptionIds: string[];
  /** How deep — a grade of the site (2026-12-15) */
  depth?: string | null;
};

export type ConnectionBonus = {
  /** Each further partner (penis, hand, strap-on) in the same opening */
  sameOpeningPartner: number;
  /** Each further thing of her own in the same opening */
  sameOpeningObject: number;
  /** [openings filled at once, points] — the highest row reached */
  openings: [number, number][];
  /** [partners at once, points] — the highest row reached */
  several: [number, number][];
  inTurn: number;
};
export const DEFAULT_CONNECTION_BONUS: ConnectionBonus = {
  sameOpeningPartner: 2, sameOpeningObject: 0.5, openings: [[2, 1], [3, 2]], several: [[2, 1], [3, 1.5], [5, 2]], inTurn: 0.5,
};
export const CONNECTION_BONUS_KEY = "intensity-connection-bonus";

export function parseConnectionBonus(raw: string | null | undefined): ConnectionBonus {
  try {
    const p = JSON.parse(raw ?? "") as Partial<ConnectionBonus>;
    const d = DEFAULT_CONNECTION_BONUS;
    const rows = (x: unknown, fb: [number, number][]) =>
      Array.isArray(x) && x.every((r) => Array.isArray(r) && r.length === 2 && r.every((v) => typeof v === "number")) ? (x as [number, number][]) : fb;
    const n = (x: unknown, fb: number) => (typeof x === "number" && Number.isFinite(x) ? x : fb);
    return {
      sameOpeningPartner: n(p.sameOpeningPartner, d.sameOpeningPartner), sameOpeningObject: n(p.sameOpeningObject, d.sameOpeningObject),
      openings: rows(p.openings, d.openings), several: rows(p.several, d.several), inTurn: n(p.inTurn, d.inTurn),
    };
  } catch {
    return DEFAULT_CONNECTION_BONUS;
  }
}

/** Two extra groups of an action combined at a port: the option ids of the rows and columns, the points per cell */
export type SiteActionMatrix = { rows: string[]; cols: string[]; cells: (number | null)[][] };

/** A stored matrix, checked — anything malformed reads as none */
export function parseSiteActionMatrix(x: unknown): SiteActionMatrix | null {
  if (!x || typeof x !== "object") return null;
  const m = x as Record<string, unknown>;
  const ids = (v: unknown) => (Array.isArray(v) && v.every((i) => typeof i === "string") ? (v as string[]) : null);
  const rows = ids(m.rows), cols = ids(m.cols);
  if (!rows || !cols || !Array.isArray(m.cells) || m.cells.length !== rows.length) return null;
  const cells = (m.cells as unknown[]).map((r) => (Array.isArray(r) && r.length === cols.length ? r.map((v) => (typeof v === "number" && Number.isFinite(v) ? v : null)) : null));
  return cells.every(Boolean) ? { rows, cols, cells: cells as (number | null)[][] } : null;
}

/** The matrix cell a contact's two options pick, or null */
export function matrixCell(m: SiteActionMatrix | null | undefined, optionIds: string[]): { row: string; col: string; points: number } | null {
  if (!m) return null;
  const row = m.rows.find((r) => optionIds.includes(r)), col = m.cols.find((c) => optionIds.includes(c));
  if (!row || !col) return null;
  const v = m.cells[m.rows.indexOf(row)]?.[m.cols.indexOf(col)];
  return v == null ? null : { row, col, points: v };
}

export type ContactCatalog = {
  sites: Map<string, { name: string; opening: Opening | null; /** depth grade → points (2026-12-15) */ depth?: Map<string, number> }>;
  actions: Map<string, { name: string; fills: boolean }>;
  /** `${siteId}|${actionId}` — matrix: two extra groups combined at this port (2026-12-16, outer × inner labia) */
  siteActions: Map<string, { points: number; pointsGiver: number | null; matrix?: SiteActionMatrix | null }>;
  extraOptions: Map<string, { name: string; points: number; pointsGiver: number | null }>;
  /** An object in an opening → its load points and a short label */
  objectLoad: (objectId: string, opening: Opening) => { points: number; label: string };
  objectName: (objectId: string) => string;
  /** A body part (fingers, a fist, a penis) — not an object between the doer and her (2026-12-13) */
  objectIsBody?: (objectId: string) => boolean;
  bonus: ConnectionBonus;
};

const fmt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const sgn = (v: number) => (v > 0 ? `+${fmt(v)}` : v < 0 ? `−${fmt(-v)}` : "±0");
const isHer = (p: PersonRef, w: string) => "woman" in p && p.woman === w;
const sameRef = (a: PersonRef, b: PersonRef) => ("woman" in a && "woman" in b && a.woman === b.woman) || ("man" in a && "man" in b && a.man === b.man);
const refKey = (p: PersonRef) => ("woman" in p ? `w:${p.woman}` : `m:${p.man}`);
const tableValue = (rows: [number, number][], n: number) => rows.filter(([at]) => n >= at).reduce((best, [, v]) => Math.max(best, v), 0);

/** What the contacts add for this woman: her sites (strongest each), what she does to others, the connections */
/** opts.noLoad: the step already is the size — what fills an opening brings no load (Stretch limit, Beyond limit) */
/** opts.connections (2026-12-15, a described photo): openings / partners at once count per woman across the whole photo
 *  — "none" leaves them out of this act, counts put them here (her strongest opening act) */
export function contactValue(
  contacts: ContactLike[], woman: string, cat: ContactCatalog, inTurn: number | null = null,
  opts: { noLoad?: boolean; connections?: "none" | { openings: number; partners: number } } = {},
): { points: number; parts: string[] } {
  const parts: string[] = [];
  let points = 0;
  const label = (c: ContactLike) => {
    const site = cat.sites.get(c.siteId)?.name ?? "?", action = cat.actions.get(c.actionId)?.name ?? "?";
    const by = "woman" in c.actor ? (c.actor.woman === woman ? "herself" : "a woman") : c.actor.man > 1000 ? "a man of the group" : `M${c.actor.man}`;
    const what = c.objectId ? cat.objectName(c.objectId) : (c.instrument ?? "");
    return `${site} ${action} · ${by}${what ? ` · ${what}` : ""}`;
  };

  // what happens at her sites — the strongest per site
  const best = new Map<string, { score: number; line: string }>();
  for (const c of contacts) {
    if (!isHer(c.target, woman)) continue;
    const sa = cat.siteActions.get(`${c.siteId}|${c.actionId}`);
    if (!sa) continue; // not possible at this site
    let score = sa.points;
    const bits: string[] = [];
    for (const id of c.extraOptionIds) {
      const o = cat.extraOptions.get(id);
      if (o && o.points) { score += o.points; bits.push(`${o.name} ${sgn(o.points)}`); }
    }
    // two extra groups combined at this port (outer × inner labia, 2026-12-16)
    const cell = matrixCell(sa.matrix, c.extraOptionIds);
    if (cell && cell.points) { score += cell.points; bits.push(`${cat.extraOptions.get(cell.row)?.name ?? "?"} × ${cat.extraOptions.get(cell.col)?.name ?? "?"} ${sgn(cell.points)}`); }
    // how deep: the site's points for the grade (2026-12-15)
    const dp = c.depth ? cat.sites.get(c.siteId)?.depth?.get(c.depth) : undefined;
    if (dp) { score += dp; bits.push(`${c.depth} ${sgn(dp)}`); }
    const opening = cat.sites.get(c.siteId)?.opening ?? null;
    if (!opts.noLoad && cat.actions.get(c.actionId)?.fills && c.objectId && opening) {
      const l = cat.objectLoad(c.objectId, opening);
      if (l.points) { score += l.points; bits.push(`${l.label} ${sgn(l.points)}`); }
    }
    const line = `${label(c)} ${sgn(score)}${bits.length ? ` (${[`site ${sgn(sa.points)}`, ...bits].join(", ")})` : ""}`;
    const had = best.get(c.siteId);
    if (!had || score > had.score) best.set(c.siteId, { score, line });
  }
  for (const b of best.values()) { points += b.score; parts.push(b.line); }

  // what she does to others — the strongest per (person, site), by the giver's points
  const given = new Map<string, { score: number; line: string }>();
  for (const c of contacts) {
    if (!isHer(c.actor, woman) || sameRef(c.actor, c.target)) continue;
    const sa = cat.siteActions.get(`${c.siteId}|${c.actionId}`);
    if (!sa) continue;
    // with an object between (a toy, a strap-on) the doer's site points count half — no direct contact (2026-12-13)
    const between = !!c.objectId && !cat.objectIsBody?.(c.objectId);
    const site = between ? (sa.pointsGiver ?? 0) / 2 : (sa.pointsGiver ?? 0);
    let score = site;
    for (const id of c.extraOptionIds) score += cat.extraOptions.get(id)?.pointsGiver ?? 0;
    const key = `${refKey(c.target)}|${c.siteId}`;
    const had = given.get(key);
    if (!had || score > had.score) given.set(key, { score, line: `gives: ${label(c)} ${sgn(score)}${between && sa.pointsGiver ? " (with an object: half)" : ""}` });
  }
  for (const g of given.values()) { if (g.score) { points += g.score; parts.push(g.line); } }

  // connections at her openings
  const fillsAt = new Map<string, ContactLike[]>();
  for (const c of contacts) {
    if (!isHer(c.target, woman) || !cat.actions.get(c.actionId)?.fills || !cat.sites.get(c.siteId)?.opening) continue;
    fillsAt.set(c.siteId, [...(fillsAt.get(c.siteId) ?? []), c]);
  }
  for (const [siteId, fills] of fillsAt) {
    if (fills.length < 2) continue;
    const partners = fills.filter((f) => !isHer(f.actor, woman)).length;
    const own = fills.length - partners;
    // the first counts as the act itself; each further one adds
    const extraPartners = Math.max(0, partners - 1);
    const extraOwn = partners > 0 ? own : Math.max(0, own - 1);
    const p = extraPartners * cat.bonus.sameOpeningPartner + extraOwn * cat.bonus.sameOpeningObject;
    if (p) { points += p; parts.push(`same opening (${cat.sites.get(siteId)?.name}) ${sgn(p)}`); }
  }
  const conn = opts.connections;
  const openingsAtOnce = conn && conn !== "none" ? conn.openings : fillsAt.size;
  const partnersAtOnce = conn && conn !== "none" ? conn.partners : new Set(contacts.filter((c) => isHer(c.target, woman) && !isHer(c.actor, woman)).map((c) => refKey(c.actor))).size;
  const openings = conn === "none" ? 0 : tableValue(cat.bonus.openings, openingsAtOnce);
  const several = conn === "none" ? 0 : tableValue(cat.bonus.several, partnersAtOnce);
  // in turn (2026-12-16 — men waiting their turn): the several ladder for everyone who takes her one after another
  const turn = inTurn != null && inTurn >= 2 ? tableValue(cat.bonus.several, inTurn) : 0;
  // openings at once, several at once and in turn never stack: the highest counts (the same count, three ways)
  if (openings || several || turn) {
    const p = Math.max(openings, several, turn);
    points += p;
    const where = conn && conn !== "none" ? " on the photo" : "";
    parts.push(turn >= openings && turn >= several ? `in turn (${inTurn}) ${sgn(p)}` : openings >= several ? `${openingsAtOnce} openings at once${where} ${sgn(p)}` : `several (${partnersAtOnce})${where} ${sgn(p)}`);
  }

  return { points: Math.round(points * 10) / 10, parts };
}

/** The engine's catalogue from the loaded catalogue data and an object-load function */
export function contactCatalogOf(
  data: { sites: { id: string; name: string; opening: Opening | null; depthReach?: string[]; depthPoints?: number[] }[]; actions: { id: string; name: string; fills: boolean; extraGroups: { options: { id: string; name: string; points: number; pointsGiver: number | null }[] }[] }[]; siteActions: { siteId: string; actionId: string; points: number; pointsGiver: number | null; matrix?: unknown }[]; bonus: ConnectionBonus },
  objectLoad: ContactCatalog["objectLoad"],
  objectName: ContactCatalog["objectName"],
  objectIsBody: ContactCatalog["objectIsBody"] = () => false,
): ContactCatalog {
  return {
    sites: new Map(data.sites.map((x) => [x.id, { name: x.name, opening: x.opening, depth: new Map((x.depthReach ?? []).map((g, i) => [g, x.depthPoints?.[i] ?? 0])) }])),
    actions: new Map(data.actions.map((a) => [a.id, { name: a.name, fills: a.fills }])),
    siteActions: new Map(data.siteActions.map((x) => [`${x.siteId}|${x.actionId}`, { points: x.points, pointsGiver: x.pointsGiver, matrix: parseSiteActionMatrix(x.matrix) }])),
    extraOptions: new Map(data.actions.flatMap((a) => a.extraGroups.flatMap((g) => g.options.map((o) => [o.id, { name: o.name, points: o.points, pointsGiver: o.pointsGiver }] as const)))),
    objectLoad,
    objectName,
    objectIsBody,
    bonus: data.bonus,
  };
}

/** Her openings filled and her partners on a photo, across all its acts (2026-12-15: the opening rule per person) */
export function photoConnections(contacts: ContactLike[], woman: string, cat: ContactCatalog): { openings: number; partners: number } {
  const her = contacts.filter((c) => isHer(c.target, woman));
  const openings = new Set(her.filter((c) => cat.actions.get(c.actionId)?.fills && cat.sites.get(c.siteId)?.opening).map((c) => c.siteId)).size;
  const partners = new Set(her.filter((c) => !isHer(c.actor, woman)).map((c) => refKey(c.actor))).size;
  return { openings, partners };
}

/** Does this act fill one of her openings? */
export function fillsHerOpening(contacts: ContactLike[], woman: string, cat: ContactCatalog): boolean {
  return contacts.some((c) => isHer(c.target, woman) && !!cat.actions.get(c.actionId)?.fills && !!cat.sites.get(c.siteId)?.opening);
}
