// Tag query AST (ADR-0033). One shape behind the facet panel, the filter
// chips, the `tags=` URL parameter and (S5/S6) the query box and saved
// filters. Pure — no catalogue knowledge; `resolve.ts` maps it onto tag ids.

/**
 * Where a tag must sit for a term to match.
 *   any     — the entity's effective tags (own + inherited down the content
 *             chain, nearest level winning inside an exclusive group)
 *             — except on images: there a plain term means the image's OWN tags
 *             (2027-01-01, with the user: on an image a tag says "this struck me";
 *             what a set or session passes down is context, asked for with @all)
 *   all     — own + inherited, on every entity (`@all:`) — what `any` means off images
 *   image / set / session — strictly that level: the image's own tags, the
 *             tags of a set it is in, the tags of its session
 */
/** `photos` (ADR-0042): a set or session whose photos carry the tag — the upward roll-up for photo-level tags */
export type TagSourceFilter = "any" | "all" | "image" | "set" | "session" | "photos";

export type TagTerm = {
  /** Group slug; null for a bare name resolved by tag name / alias / slug */
  group: string | null;
  /** Tag slug (or the bare name when `group` is null); "*" = any tag of the group */
  tag: string;
  /** true: this tag only — its sub-tags do not count */
  exact: boolean;
  source: TagSourceFilter;
};

/** Terms OR-ed together */
export type TagClause = { any: TagTerm[] };

/** Non-tag conditions (S5): `is:fav`, `rating>=4`, `person:AB-123`… kept verbatim here */
export type QueryPredicate = { key: string; op: ":" | "=" | ">=" | "<=" | ">" | "<"; value: string };

export type TagQuery = {
  /** Every clause must match (AND) */
  all: TagClause[];
  /** No term may match */
  none: TagTerm[];
  predicates: QueryPredicate[];
};

export const EMPTY_TAG_QUERY: TagQuery = { all: [], none: [], predicates: [] };

export function isEmptyTagQuery(q: TagQuery): boolean {
  return q.all.length === 0 && q.none.length === 0 && q.predicates.length === 0;
}

/** A predicate checked against the catalogue / DB, ready for SQL (S5) */
export type ResolvedPredicate =
  | { kind: "fav" }
  | { kind: "untagged" }
  | { kind: "workflow" }
  | { kind: "rating"; op: ">=" | "<=" | ">" | "<" | "="; value: number }
  | { kind: "person"; personIds: string[] }
  /** Like person, but also where they only appear (support, 2026-10-24) */
  | { kind: "cast"; personIds: string[] }
  | { kind: "persontag"; tagIds: string[] }
  | { kind: "label"; labelIds: string[] }
  | { kind: "type"; value: "photo" | "video" }
  | { kind: "act"; actIds: string[] }
  /** An actlet (2026-11-29): an image marked with it; a session, set or person has it ticked */
  | { kind: "actlet"; actletIds: string[] }
  /** Intensity compared with a value — overall, or within scenarios (no session-wide Max there) */
  | {
      kind: "intensity"; op: ">=" | "<=" | ">" | "<" | "="; value: number; scenarioIds: string[] | null; max: number;
      /** The spheres model (ADR-0036 round 6, S5): read the value cache; `sphere` narrows like a scenario did */
      spheres?: boolean; sphere?: string | null;
    }
  /** Where the models' intensity stands (2026-10-25): none recorded, to review, confirmed — leads only */
  | { kind: "rated"; value: "unrated" | "rated"; spheres?: boolean }
  /** Color or B&W (ADR-0041): an image's tone; a set's or session's photos all color, all B&W, or mixed */
  | { kind: "tone"; value: "color" | "bw" | "mixed" }
  /** The archive copy is a stub — a placeholder until the real set arrives (ADR-0032) */
  | { kind: "archive"; value: "stub" };
