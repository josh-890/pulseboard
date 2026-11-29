import type { TaggableEntity } from "@/lib/tag-domains";
import type { QueryPredicate, ResolvedPredicate } from "./types";

// Which predicate applies to which browser, and how predicates read on chips
// and in the query box's suggestions (ADR-0033, S5). Pure — shared by the
// server (resolution) and the client (chips, autocomplete).

export const PREDICATE_SUPPORT: Record<ResolvedPredicate["kind"], TaggableEntity[]> = {
  fav: ["MEDIA_ITEM", "PERSON"],
  untagged: ["MEDIA_ITEM", "SET", "SESSION", "PERSON", "PROJECT", "ARCHIVE_FOLDER"],
  workflow: ["MEDIA_ITEM", "SET", "SESSION", "PERSON", "PROJECT", "ARCHIVE_FOLDER"],
  rating: ["SET", "PERSON"],
  person: ["MEDIA_ITEM", "SET", "SESSION", "PERSON"],
  cast: ["MEDIA_ITEM", "SET", "SESSION"],
  persontag: ["MEDIA_ITEM", "SET", "SESSION"],
  label: ["MEDIA_ITEM", "SET", "SESSION"],
  type: ["MEDIA_ITEM", "SET"],
  act: ["MEDIA_ITEM", "SET", "SESSION", "PERSON"],
  actlet: ["MEDIA_ITEM", "SET", "SESSION", "PERSON"],
  intensity: ["MEDIA_ITEM", "SET", "SESSION", "PERSON"],
  rated: ["SET", "SESSION"],
  tone: ["MEDIA_ITEM", "SET", "SESSION"],
  archive: ["SET", "ARCHIVE_FOLDER"],
};

/** Completions the query box offers for predicates, per browser */
export function predicateSuggestions(entity: TaggableEntity): { insert: string; hint: string }[] {
  const all: { kind: ResolvedPredicate["kind"]; insert: string; hint: string }[] = [
    { kind: "fav", insert: "is:fav", hint: "favorites" },
    { kind: "untagged", insert: "is:untagged", hint: "no own tags" },
    { kind: "workflow", insert: "has:workflow", hint: "has a to-do tag" },
    { kind: "rating", insert: "rating>=", hint: "rating ≥ N (also > < <= =)" },
    { kind: "person", insert: "person:", hint: "ICG-ID — shows / has this person as a model" },
    { kind: "cast", insert: "cast:", hint: "ICG-ID — this person, also where they only appear" },
    { kind: "persontag", insert: "persontag:", hint: "cast carries a person tag" },
    { kind: "label", insert: "label:", hint: "label name" },
    { kind: "type", insert: "type:photo", hint: "photos" },
    { kind: "type", insert: "type:video", hint: "videos" },
    { kind: "act", insert: "act:", hint: entity === "MEDIA_ITEM" ? "evidence for an act — name or scenario/name" : "someone did an act — name or scenario/name" },
    { kind: "actlet", insert: "actlet:", hint: entity === "MEDIA_ITEM" ? "marked with an actlet — act/actlet or actlet" : "an actlet ticked — act/actlet or actlet" },
    {
      kind: "intensity",
      insert: "intensity>=",
      hint: entity === "PERSON" ? "peak intensity ≥ N (also > < <= =)" : entity === "MEDIA_ITEM" ? "evidence for an act valued ≥ N" : "intensity ≥ N (also > < <= =)",
    },
    { kind: "intensity", insert: "intensity:", hint: "within a scenario — scenario>=N" },
    { kind: "rated", insert: "rated:unrated", hint: "no model has an act yet" },
    { kind: "rated", insert: "rated:rated", hint: "a model has an act" },
    { kind: "tone", insert: "tone:bw", hint: entity === "MEDIA_ITEM" ? "black & white" : "all photos black & white" },
    { kind: "tone", insert: "tone:color", hint: entity === "MEDIA_ITEM" ? "in color" : "all photos in color" },
    ...(entity === "MEDIA_ITEM" ? [] : [{ kind: "tone" as const, insert: "tone:mixed", hint: "color and black & white photos" }]),
    { kind: "archive", insert: "archive:stub", hint: entity === "SET" ? "archive copy is a stub" : "stub folder" },
  ];
  return all.filter((s) => PREDICATE_SUPPORT[s.kind].includes(entity)).map(({ insert, hint }) => ({ insert, hint }));
}

const TONE_TEXT: Record<string, string> = { color: "Color", bw: "B&W", mixed: "Color & B&W" };

/** tone: values as written → canonical ("mono", "b&w", "bw" all mean B&W) */
export function normalizeToneValue(v: string): "color" | "bw" | "mixed" | null {
  const s = v.trim().toLowerCase();
  if (s === "color" || s === "colour") return "color";
  if (s === "bw" || s === "b&w" || s === "mono" || s === "monochrome" || s === "blackwhite") return "bw";
  if (s === "mixed") return "mixed";
  return null;
}

const RATED_TEXT: Record<string, string> = { unrated: "Not rated yet", rated: "Intensity rated" };

const OP_TEXT: Record<string, string> = { ">=": "≥", "<=": "≤", ">": ">", "<": "<", "=": "=", ":": "=" };

/** Chip text for a predicate as written */
export function predicateLabel(p: QueryPredicate): string {
  const v = p.value;
  switch (p.key) {
    case "is":
      return v.toLowerCase() === "untagged" ? "Untagged" : /^fav/i.test(v) ? "Favorite" : `is ${v}`;
    case "has":
      return v.toLowerCase() === "workflow" ? "Has a to-do" : `has ${v}`;
    case "rating":
      return `Rating ${OP_TEXT[p.op] ?? p.op} ${v}`;
    case "person":
      return `Person ${v}`;
    case "cast":
      return `Cast incl. appearing ${v}`;
    case "persontag":
      return `Person tagged ${v}`;
    case "label":
      return `Label ${v}`;
    case "type":
      return v.toLowerCase() === "video" ? "Videos" : v.toLowerCase() === "photo" ? "Photos" : `type ${v}`;
    case "act":
      return `Act ${v}`;
    case "actlet":
      return `Actlet ${v}`;
    case "intensity": {
      const m = p.op === ":" ? /^(.*?)(>=|<=|>|<|=)\s*(.+)$/.exec(v) : null;
      if (!m) return `Intensity ${OP_TEXT[p.op] ?? p.op} ${v}`;
      return m[1].trim() ? `${m[1].trim()} intensity ${OP_TEXT[m[2]]} ${m[3]}` : `Intensity ${OP_TEXT[m[2]]} ${m[3]}`;
    }
    case "rated":
      return RATED_TEXT[v.toLowerCase()] ?? `rated ${v}`;
    case "tone":
      return TONE_TEXT[normalizeToneValue(v) ?? ""] ?? `tone ${v}`;
    case "archive":
      return v.toLowerCase() === "stub" ? "Stub archive copy" : `archive ${v}`;
    default:
      return `${p.key}${p.op}${v}`;
  }
}
