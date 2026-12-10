// Search syntax for every search box (2026-12-10) — pure. Typing plain words keeps today's search: each word is
// contained somewhere (case does not matter), all words must match. On top, optional short signs:
//
//   mar*        a word begins with "mar"          (^mar the same — the ^ is a dead key on German keyboards)
//   *ez         a word ends with "ez"
//   =anna       the whole text is "anna"          (="anna maria" with spaces)
//   !lop        does not contain "lop"            (-lop the same, as in the tag query; !mar* … the signs combine)
//   "anna m"    contains the phrase, spaces included
//   name:mar*   only in the field "name" — each box names the fields it knows (people: name, alias, id)
//
// The browser check (matchesSearch) and the database condition (searchWhere) follow the same terms.

export type SearchKind = "contains" | "prefix" | "suffix" | "exact";
export type SearchTerm = { field: string | null; kind: SearchKind; negate: boolean; text: string };
export type SearchField = { key: string; label: string };

/** Splits a query into terms; `fields` are the keys this box knows for "key:" */
export function parseSearch(query: string, fields: readonly SearchField[] = []): SearchTerm[] {
  const keys = new Set(fields.map((f) => f.key.toLowerCase()));
  const tokens: string[] = [];
  const re = /(\S*?"[^"]*"?\S*|\S+)/g;
  for (const m of query.matchAll(re)) tokens.push(m[0]);
  const out: SearchTerm[] = [];
  for (let raw of tokens) {
    if (/^[!=*^:-]+$/.test(raw)) continue; // a lone sign, still being typed
    let field: string | null = null;
    const colon = raw.indexOf(":");
    if (colon > 0 && keys.has(raw.slice(0, colon).toLowerCase())) {
      field = raw.slice(0, colon).toLowerCase();
      raw = raw.slice(colon + 1);
    }
    let negate = false;
    if ((raw.startsWith("!") || raw.startsWith("-")) && raw.length > 1) { negate = true; raw = raw.slice(1); }
    let kind: SearchKind = "contains";
    if (raw.startsWith("=") && raw.length > 1) { kind = "exact"; raw = raw.slice(1); }
    const quoted = /^"(.*?)"?$/.exec(raw);
    let text = quoted ? quoted[1]! : raw;
    if (kind === "contains" && !quoted) {
      const start = text.startsWith("^") || text.endsWith("*");
      const end = text.startsWith("*");
      text = text.replace(/^[\^*]+/, "").replace(/\*+$/, "");
      if (start && end) kind = "contains";
      else if (start) kind = "prefix";
      else if (end) kind = "suffix";
    }
    text = text.trim();
    if (!text) continue;
    out.push({ field, kind, negate, text });
  }
  return out;
}

/** Whether the query uses any of the signs (the box then shows how it read them) */
export const usesSyntax = (terms: SearchTerm[]) => terms.some((t) => t.field || t.negate || t.kind !== "contains");

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const WORD = "[\\p{L}\\p{N}]";

/** One text against one term (the sign of negate is left to the caller) */
export function textMatches(value: string, t: SearchTerm): boolean {
  const v = value.toLocaleLowerCase(), x = t.text.toLocaleLowerCase();
  switch (t.kind) {
    case "contains": return v.includes(x);
    case "exact": return v.trim() === x;
    case "prefix": return new RegExp(`(^|(?!${WORD}).)${esc(x)}`, "u").test(v);
    case "suffix": return new RegExp(`${esc(x)}($|(?!${WORD}).)`, "u").test(v);
  }
}

/** The browser check: every term matches (a negated one: none of its fields does); a term without a field looks in
 * every field. `values` holds each field's text(s). */
export function matchesSearch(values: Record<string, string | readonly (string | null | undefined)[] | null | undefined>, terms: SearchTerm[]): boolean {
  const texts = (key: string) => { const v = values[key]; return (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === "string" && x.length > 0); };
  const all = Object.keys(values);
  return terms.every((t) => {
    const hit = (t.field ? [t.field] : all).some((k) => texts(k).some((s) => textMatches(s, t)));
    return t.negate ? !hit : hit;
  });
}

/** A Prisma string condition for a term — several when a word boundary has to be approximated (Prisma knows none) */
export type StringCond = { contains?: string; startsWith?: string; endsWith?: string; equals?: string; mode: "insensitive" };
export function conditionsOf(t: SearchTerm): StringCond[] {
  const m = "insensitive" as const;
  switch (t.kind) {
    case "contains": return [{ contains: t.text, mode: m }];
    case "exact": return [{ equals: t.text, mode: m }];
    case "prefix": return [{ startsWith: t.text, mode: m }, { contains: ` ${t.text}`, mode: m }, { contains: `-${t.text}`, mode: m }];
    case "suffix": return [{ endsWith: t.text, mode: m }, { contains: `${t.text} `, mode: m }, { contains: `${t.text}-`, mode: m }];
  }
}

/** The database condition: AND over the terms, each an OR over its fields' conditions (NOT for a negated term).
 * `fields` maps a field key to a builder that puts a string condition on that field. */
export function searchWhere<W>(terms: SearchTerm[], fields: Record<string, (cond: StringCond) => W>): { AND: (W | { OR: W[] } | { NOT: { OR: W[] } })[] } | Record<string, never> {
  if (!terms.length) return {};
  const keys = Object.keys(fields);
  return {
    AND: terms.map((t) => {
      const ors = (t.field && fields[t.field] ? [t.field] : keys).flatMap((k) => conditionsOf(t).map((c) => fields[k]!(c)));
      return t.negate ? { NOT: { OR: ors } } : { OR: ors };
    }),
  };
}

const KIND_LABEL: Record<SearchKind, string> = { contains: "contains", prefix: "a word begins with", suffix: "a word ends with", exact: "is exactly" };
/** How the box read the query, one chip per term ("only Name · a word begins with: mar") */
export function describeSearch(terms: SearchTerm[], fields: readonly SearchField[] = []): string[] {
  const label = (k: string | null) => (k ? fields.find((f) => f.key === k)?.label ?? k : null);
  return terms.map((t) => [label(t.field) && `only ${label(t.field)}`, `${t.negate ? "not: " : ""}${KIND_LABEL[t.kind]}: ${t.text}`].filter(Boolean).join(" · "));
}
