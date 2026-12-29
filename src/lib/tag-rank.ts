// Tag search ranking (2026-12-29, agreed with the user) — pure. One rule for every place that finds a tag: the tag
// palette (T), the facet panel and the catalogue tree.
//
// A tag is found by its NAME and its ALIASES only (the group only with "group:"), in tiers:
//   0 exact · 1 prefix · 2 a word begins with it (after "-", "_" or a space) · 3 contained
// Several words: each must match (the weakest one decides the tier). When tiers 0–3 give fewer than FUZZY_BELOW hits,
// near misses (a typo: one or two letters wrong, swapped, missing or extra) follow apart as "Similar".
// Within a tier: the group fits the entity level, then usage, then the shorter name, then the name.
// The search syntax (name:, group:, alias:, =x, !x, mar*, *ez) filters as before (matchesSearch); its hits are ranked
// by the same tiers over the positive words.

import { matchesSearch, parseSearch, usesSyntax, type SearchField } from "@/lib/search-query";

export type RankFields = {
  name: string;
  aliases?: readonly string[];
  group?: string;
  /** the group's typical level is the entity being tagged */
  fits?: boolean;
  usage?: number;
};

export type Tier = 0 | 1 | 2 | 3 | 4;
export type Range = readonly [start: number, end: number];

export type TagHit<T> = {
  tag: T;
  tier: Tier;
  /** where the query sits in the name (for highlighting); empty when an alias matched */
  ranges: Range[];
  /** the alias that matched, when the name did not */
  alias?: string;
  aliasRanges?: Range[];
};

export const FUZZY_BELOW = 5;
const FIELDS: readonly SearchField[] = [
  { key: "name", label: "Name" },
  { key: "group", label: "Group" },
  { key: "alias", label: "Aliases" },
];

const norm = (s: string) => s.toLocaleLowerCase().trim();
const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

/** One word against one text: the best tier and where it sits — null when it is not contained */
export function wordTier(text: string, word: string): { tier: Tier; range: Range } | null {
  const t = norm(text), w = norm(word);
  if (!w) return null;
  if (t === w) return { tier: 0, range: [0, t.length] };
  if (t.startsWith(w)) return { tier: 1, range: [0, w.length] };
  let first = -1;
  for (let i = t.indexOf(w); i !== -1; i = t.indexOf(w, i + 1)) {
    if (first === -1) first = i;
    if (!isWordChar(t[i - 1])) return { tier: 2, range: [i, i + w.length] };
  }
  return first === -1 ? null : { tier: 3, range: [first, first + w.length] };
}

/** A query against one text: every word must be in it; the weakest word decides. Exact only for the whole text
 * (spaces in the query count as "-", the one spelling of tag names). */
function textTier(text: string, words: string[], whole: string): { tier: Tier; ranges: Range[] } | null {
  const t = norm(text);
  if (t === whole || t === whole.replace(/\s+/g, "-")) return { tier: 0, ranges: [[0, t.length]] };
  let tier: Tier = 0;
  const ranges: Range[] = [];
  for (const w of words) {
    const m = wordTier(t, w);
    if (!m) return null;
    tier = Math.max(tier, m.tier === 0 ? 1 : m.tier) as Tier; // a single word equal to the text was caught above
    ranges.push(m.range);
  }
  return { tier, ranges };
}

/** Optimal string alignment distance (Damerau–Levenshtein with adjacent swaps), capped: returns cap + 1 when above */
export function editDistance(a: string, b: string, cap = 2): number {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > cap) return cap + 1;
  }
  return d[a.length]![b.length]!;
}

/** How many letters may be wrong for a typed word of this length */
const allowedTypos = (n: number) => (n <= 3 ? 0 : n <= 5 ? 1 : 2);

/** A near miss: the query (one word) is within the allowed typos of the start of a word in the text — or of the whole
 * text. Returns the distance, or null. */
function fuzzyDistance(text: string, query: string): number | null {
  const q = norm(query).replace(/\s+/g, "-");
  const cap = allowedTypos(q.length);
  if (cap === 0) return null;
  const t = norm(text);
  let best = cap + 1;
  const starts = [0, ...[...t].flatMap((c, i) => (i > 0 && !isWordChar(t[i - 1]) && isWordChar(c) ? [i] : []))];
  for (const s of starts) {
    // the same length as typed, one shorter or longer (a letter missing or extra)
    for (const len of [q.length - 1, q.length, q.length + 1]) {
      if (len < 1 || s + len > t.length + 1) continue;
      best = Math.min(best, editDistance(q, t.slice(s, s + len), cap));
    }
  }
  return best <= cap ? best : null;
}

type Scored<T> = TagHit<T> & { f: RankFields; dist?: number };

function compare<T>(a: Scored<T>, b: Scored<T>): number {
  return (
    a.tier - b.tier ||
    (a.dist ?? 0) - (b.dist ?? 0) ||
    Number(!!b.f.fits) - Number(!!a.f.fits) ||
    (b.f.usage ?? 0) - (a.f.usage ?? 0) ||
    a.f.name.length - b.f.name.length ||
    a.f.name.localeCompare(b.f.name)
  );
}

function strip<T>({ tag, tier, ranges, alias, aliasRanges }: Scored<T>): TagHit<T> {
  return { tag, tier, ranges, ...(alias !== undefined ? { alias, aliasRanges } : {}) };
}

/**
 * Ranks tags for a query: `hits` in tiers 0–3 (best first), `similar` the near misses (only when the hits are fewer
 * than FUZZY_BELOW and the query is plain). An empty query gives nothing — the caller shows its own lists then.
 */
export function rankTags<T>(
  query: string,
  items: readonly T[],
  fieldsOf: (t: T) => RankFields,
  opts: { fuzzyBelow?: number } = {},
): { hits: TagHit<T>[]; similar: TagHit<T>[] } {
  const whole = norm(query);
  if (!whole) return { hits: [], similar: [] };
  const terms = parseSearch(query, FIELDS);
  const syntax = usesSyntax(terms);
  // the words ranked: plain words, or the positive terms that look at the name / anywhere
  const words = syntax
    ? terms.filter((t) => !t.negate && (t.field === null || t.field === "name" || t.field === "alias")).map((t) => t.text)
    : whole.split(/\s+/).filter(Boolean);

  const hits: Scored<T>[] = [];
  const rest: { tag: T; f: RankFields }[] = [];
  for (const tag of items) {
    const f = fieldsOf(tag);
    // a term without a field looks at name and aliases only — the group needs "group:"
    if (syntax && !terms.every((t) => matchesSearch(t.field === "group" ? { group: f.group ?? "" } : { name: f.name, alias: f.aliases ?? [] }, [t]))) continue;
    const onName = words.length ? textTier(f.name, words, whole) : { tier: 3 as Tier, ranges: [] };
    let best: Scored<T> | null = onName ? { tag, f, tier: onName.tier, ranges: onName.ranges } : null;
    for (const a of f.aliases ?? []) {
      if (best && best.tier === 0) break;
      const m = words.length ? textTier(a, words, whole) : null;
      if (m && (!best || m.tier < best.tier)) best = { tag, f, tier: m.tier, ranges: [], alias: a, aliasRanges: m.ranges };
    }
    if (best) hits.push(best);
    else if (syntax) hits.push({ tag, f, tier: 3, ranges: [] }); // matched by a field sign only (group:…)
    else rest.push({ tag, f });
  }
  hits.sort(compare);

  const similar: Scored<T>[] = [];
  if (!syntax && hits.length < (opts.fuzzyBelow ?? FUZZY_BELOW)) {
    for (const { tag, f } of rest) {
      let dist = fuzzyDistance(f.name, whole);
      let alias: string | undefined;
      for (const a of f.aliases ?? []) {
        const d = fuzzyDistance(a, whole);
        if (d !== null && (dist === null || d < dist)) { dist = d; alias = a; }
      }
      if (dist !== null) similar.push({ tag, f, tier: 4, ranges: [], dist, ...(alias ? { alias, aliasRanges: [] } : {}) });
    }
    similar.sort(compare);
  }
  return { hits: hits.map(strip), similar: similar.map(strip) };
}

/** Whether a tag matches a query at all (tiers 0–3 or the syntax) — the catalogue tree keeps its own order */
export function tagMatches(query: string, f: RankFields): boolean {
  return rankTags(query, [f], (x) => x, { fuzzyBelow: 0 }).hits.length > 0;
}

// ─── Create: which group a new tag goes into ─────────────────────────────────

export type GroupSuggestion<G> = { group: G; reasons: string[] };

/**
 * Groups for a new tag name, best first (at most `limit`): the group that owns the name's prefix ("theme-" when at
 * least two tags start with it and one group holds most of them), the groups of the most similar tags (shared
 * words), the group last used. Reasons are short labels for the row.
 */
export function suggestCreateGroups<G extends { id: string }, T>(
  name: string,
  tags: readonly T[],
  fieldsOf: (t: T) => { name: string; groupId: string },
  groups: readonly G[],
  lastGroupId: string | null,
  limit = 4,
): GroupSuggestion<G>[] {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const score = new Map<string, { s: number; reasons: string[] }>();
  const add = (id: string, s: number, reason: string) => {
    if (!byId.has(id)) return;
    const cur = score.get(id) ?? { s: 0, reasons: [] };
    cur.s += s;
    if (!cur.reasons.includes(reason)) cur.reasons.push(reason);
    score.set(id, cur);
  };
  const n = norm(name);
  const words = n.split(/[-_\s]+/).filter((w) => w.length >= 3);

  // the prefix: "theme-…" — the group holding most tags that begin the same way
  const prefix = n.includes("-") ? n.slice(0, n.indexOf("-") + 1) : null;
  if (prefix && prefix.length > 2) {
    const counts = new Map<string, number>();
    let all = 0;
    for (const t of tags) {
      const f = fieldsOf(t);
      if (norm(f.name).startsWith(prefix)) { counts.set(f.groupId, (counts.get(f.groupId) ?? 0) + 1); all++; }
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top && all >= 2 && top[1] / all > 0.5) add(top[0], 100, `prefix ${prefix}`);
  }

  // similar tags: shared words (a word of the new name begins a word of the tag, or the other way round)
  const similar: { groupId: string; name: string; s: number }[] = [];
  for (const t of tags) {
    const f = fieldsOf(t);
    const tw = norm(f.name).split(/[-_\s]+/).filter(Boolean);
    let s = 0;
    for (const w of words) if (tw.some((x) => x === w)) s += 2; else if (tw.some((x) => x.startsWith(w) || (x.length >= 4 && w.startsWith(x)))) s += 1;
    if (s > 0) similar.push({ groupId: f.groupId, name: f.name, s });
  }
  similar.sort((a, b) => b.s - a.s || a.name.localeCompare(b.name));
  for (const x of similar.slice(0, 5)) add(x.groupId, 10 * x.s, `similar: ${x.name}`);

  if (lastGroupId) add(lastGroupId, 5, "last used");

  return [...score.entries()]
    .sort((a, b) => b[1].s - a[1].s)
    .slice(0, limit)
    .map(([id, v]) => ({ group: byId.get(id)!, reasons: v.reasons.slice(0, 2) }));
}
