// Framing ↔ Details (2026-12-13): a framing tag says how much of her is in the shot (its zoom, stored as the Details
// size a subject in its focus has) and where the shot sits on her body (its focus). The rating card suggests the
// Details size from the photo's framing tag, and — where the photo has none — the framing tags that fit the Details
// size and the sites of her sentences. Pure; the catalogue holds the sizes, this file the focus of each shot.

export type FramingFocus = "head" | "upper" | "pelvis" | "lower" | "whole" | "free";
export type FramingTag = { id: string; name: string; detailsSize: number | null; description?: string | null };
/** What the sentences show of her: decides the focus a shot needs and the size step (a larger or smaller subject) */
export type FramingSubject = "breasts" | "pelvis" | "anus" | null;

/** The focus of each shot (the Framing vocabulary on xpulse); unknown names count as free */
export const FRAMING_FOCUS: Record<string, FramingFocus> = {
  "wide-shot": "whole", "full-body": "whole",
  "cowboy-shot": "upper", "upper-body": "upper", "bust-shot": "upper",
  "thigh-shot": "pelvis", "hip-shot": "pelvis", "pelvis-shot": "pelvis",
  "lower-body": "lower",
  portrait: "head", "close-up": "head",
  detail: "free", macro: "free",
};
export const FOCUS_LABEL: Record<FramingFocus, string> = { head: "head", upper: "upper body", pelvis: "pelvis", lower: "lower body", whole: "whole body", free: "any part" };

const BREASTS = new Set(["Breasts", "Nipples"]);
const PELVIS = new Set(["Pussy", "Delta", "Inner labia", "Outer labia", "Clitoris", "Perineum", "Urethra"]);

/** The subject from the site names her sentences are at — one kind of site, or pussy with anus (the pelvis) */
export function framingSubject(siteNames: string[]): FramingSubject {
  const kinds = new Set(siteNames.map((n) => (BREASTS.has(n) ? "breasts" : n === "Anus" ? "anus" : PELVIS.has(n) ? "pelvis" : null)).filter(Boolean));
  if (kinds.size === 1) return [...kinds][0] as FramingSubject;
  if (kinds.size === 2 && kinds.has("pelvis") && kinds.has("anus")) return "pelvis";
  return null;
}

/** A larger subject fills one size more of the same shot, a smaller one less */
export const subjectShift = (s: FramingSubject) => (s === "breasts" ? 1 : s === "anus" ? -1 : 0);

/** Does the shot's focus hold the subject? A whole-body shot and a free detail hold any; no subject → any */
export function focusHolds(focus: FramingFocus, s: FramingSubject): boolean {
  if (!s || focus === "whole" || focus === "free") return true;
  if (s === "breasts") return focus === "upper";
  return focus === "pelvis" || focus === "lower";
}

const clamp = (n: number) => Math.max(0, Math.min(6, n));

export type DetailsSuggestion =
  | { kind: "size"; details: number; base: number; shift: number }
  | { kind: "outside"; focus: FramingFocus }
  | { kind: "none" };

/** Framing → Details: the photo's shot and the subject give the size; a subject outside the shot's focus gives none */
export function suggestDetails(tag: FramingTag | null, s: FramingSubject): DetailsSuggestion {
  if (!tag || tag.detailsSize == null) return { kind: "none" };
  const focus = FRAMING_FOCUS[tag.name] ?? "free";
  if (!focusHolds(focus, s)) return { kind: "outside", focus };
  const shift = subjectShift(s);
  return { kind: "size", details: clamp(tag.detailsSize + shift), base: tag.detailsSize, shift };
}

/** Details → Framing (the photo has no framing tag): the shots of the matching zoom, those whose focus holds the
 * subject first; at most `limit` */
export function suggestFraming(tags: FramingTag[], details: number, s: FramingSubject, limit = 3): FramingTag[] {
  const zoom = clamp(details - subjectShift(s));
  const rank = (t: FramingTag) => { const f = FRAMING_FOCUS[t.name] ?? "free"; return !s ? 0 : f === "free" || f === "whole" ? 1 : focusHolds(f, s) ? 0 : 2; };
  return tags.filter((t) => t.detailsSize === zoom).filter((t) => rank(t) < 2).sort((a, b) => rank(a) - rank(b)).slice(0, limit);
}
