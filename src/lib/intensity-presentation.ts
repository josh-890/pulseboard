// Presentation (2026-12-04, intensity round 4): each act on a photo carries how
// exposed its subject is (Exposure, 4 grades, anchored per ladder or act) and how
// large the subject is in the frame (Details, 7 sizes). A ladder with
// presentation counts the pair through its matrix: the cell is added to the act's
// value on that photo. Pure — shared by the viewer, the panel, the services and
// the scripts; the SQL in tag-predicates mirrors `presentationPoints`.

/** The Exposure grades, 0–3; unmarked counts as Clear */
export const EXPOSURE_GRADES = ["Restrained", "Clear", "Emphasised", "Maximal"] as const;
export const EXPOSURE_CLEAR = 1;

/** The Details sizes, 0–6 — the subject's size relative to the frame; unmarked ("—") counts as M */
export const DETAILS_SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL"] as const;
export const DETAILS_UNSAID = 3;

/** What each size means, on hover (worded with the user, 2026-12-04) */
export const DETAILS_HINTS = [
  "The subject a detail of a wide scene — the figure small in the frame",
  "The whole figure in frame; the subject a small part of it",
  "The figure large and cut off; the subject clear, but small in the picture",
  "The subject a main part of the picture, with much around it",
  "The subject dominates; its surroundings still in frame",
  "The subject fills most of the frame",
  "The subject runs beyond the frame — only part of it fits (macro)",
] as const;

/** Rows = Exposure grades, columns = Details sizes */
export type PresentationMatrix = number[][];

/** The Display ladder's start matrix (grilled 2026-12-04) — every other ladder starts as a copy × its weight */
export const DISPLAY_MATRIX: PresentationMatrix = [
  [-1, -0.5, -0.5, -0.5, 0, 0, 0],
  [-0.5, -0.5, 0, 0, 0.5, 0.5, 1],
  [-0.5, 0, 0.5, 0.5, 1, 1, 1.5],
  [-0.5, 0, 0.5, 1, 1.5, 1.5, 2],
];

/** A matrix scaled by a weight, kept on the 0.5 grid */
export function scaledMatrix(m: PresentationMatrix, weight: number): PresentationMatrix {
  // Half steps away from zero, so a small minus stays a minus
  return m.map((row) => row.map((x) => (Math.sign(x) * Math.round(Math.abs(x * weight) * 2)) / 2 + 0));
}

/** A stored matrix if it has the right shape and numbers only; else null */
export function parseMatrix(raw: unknown): PresentationMatrix | null {
  if (!Array.isArray(raw) || raw.length !== EXPOSURE_GRADES.length) return null;
  const rows = raw.map((r) => (Array.isArray(r) && r.length === DETAILS_SIZES.length && r.every((x) => typeof x === "number" && Number.isFinite(x)) ? (r as number[]) : null));
  return rows.every((r) => r !== null) ? (rows as number[][]) : null;
}

/** Stored anchors if they are 4 strings; else null */
export function parseAnchors(raw: unknown): string[] | null {
  return Array.isArray(raw) && raw.length === EXPOSURE_GRADES.length && raw.every((x) => typeof x === "string") ? (raw as string[]) : null;
}

/** A grade or size in range, else null (= unmarked) */
export function clampGrade(x: number | null | undefined, n: number): number | null {
  return typeof x === "number" && Number.isInteger(x) && x >= 0 && x < n ? x : null;
}

/** The pair on one act occurrence */
export type Presentation = { exposure: number | null; details: number | null };

/** What the presentation adds on one occurrence: the matrix cell (unmarked → Clear / M); no matrix → 0 */
export function presentationPoints(matrix: PresentationMatrix | null | undefined, exposure: number | null | undefined, details: number | null | undefined): number {
  if (!matrix) return 0;
  const e = clampGrade(exposure, EXPOSURE_GRADES.length) ?? EXPOSURE_CLEAR;
  const d = clampGrade(details, DETAILS_SIZES.length) ?? DETAILS_UNSAID;
  return matrix[e]?.[d] ?? 0;
}

/** The pair in words, as hovers read: "Emphasised · XL"; nothing said → "" */
export function presentationLabel(p: Partial<Presentation> | null | undefined): string {
  if (!p) return "";
  const e = clampGrade(p.exposure, EXPOSURE_GRADES.length);
  const d = clampGrade(p.details, DETAILS_SIZES.length);
  return [e !== null && e !== EXPOSURE_CLEAR ? EXPOSURE_GRADES[e] : null, d !== null ? DETAILS_SIZES[d] : null].filter(Boolean).join(" · ");
}
