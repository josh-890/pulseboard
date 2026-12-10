// The search syntax as raw SQL (2026-12-10) — for searches written in SQL. Postgres knows word boundaries (\m, \M),
// so "a word begins / ends with" is exact here, not approximated. Server only.
import { Prisma } from "@/generated/prisma/client";
import type { SearchTerm } from "@/lib/search-query";

const likeEsc = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** One text column against one term */
export function termSql(col: Prisma.Sql, t: SearchTerm): Prisma.Sql {
  switch (t.kind) {
    case "contains": return Prisma.sql`${col} ILIKE ${`%${likeEsc(t.text)}%`}`;
    case "exact": return Prisma.sql`lower(trim(${col})) = lower(${t.text})`;
    case "prefix": return Prisma.sql`${col} ~* ${`\\m${reEsc(t.text)}`}`;
    case "suffix": return Prisma.sql`${col} ~* ${`${reEsc(t.text)}\\M`}`;
  }
}

/** AND over the terms, each an OR over its fields (NOT for a negated term); a field builder turns "this column
 * matches" into its clause (an EXISTS for a related table) */
export function searchSql(terms: SearchTerm[], fields: Record<string, (match: (col: Prisma.Sql) => Prisma.Sql) => Prisma.Sql>): Prisma.Sql[] {
  const keys = Object.keys(fields);
  return terms.map((t) => {
    const ors = (t.field && fields[t.field] ? [t.field] : keys).map((k) => fields[k]!((col) => termSql(col, t)));
    const any = Prisma.sql`(${Prisma.join(ors, " OR ")})`;
    return t.negate ? Prisma.sql`NOT ${any}` : any;
  });
}
