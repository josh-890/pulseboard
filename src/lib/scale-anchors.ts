// Scale calibration v2.1 — the openings' stages with anatomy anchors (2026-12-22, with the user,
// docs/intensity-scale-calibration.md). VP measures HER opening, not the deepest structure one happens to see: the same
// opening shows differently by anatomy — the outer labia yawning (covering), the groove between taut inner labia standing
// free, or pink between slack ones. So stages 1–3 have one neutral definition and a sign per anatomy anchor (DIF / BARS:
// one ladder, anchors per group); from stage 4 (vestibule open) the anatomy no longer matters. VA the same with two
// anchors by the cleft. Implicit: no anatomy is stored per woman — the anchors only help to read the stage, and each
// shows the user's own example photos. Labia form stays unvalued. Pure.

export type OpeningKey = "VP" | "VA";
export type AnchorDef = { key: string; name: string; hint: string };

/** the level names stored in the version (index = ordinal) */
export const VP_LEVELS = [
  "not in view",
  "closed: as at rest",
  "apart: the first layer moves",
  "free: the inner layer lies free (yawning · groove · pink)",
  "vestibule open: introitus, urethra free",
  "entrance open, a small opening",
  "inside: the walls",
  "the depth: canal, vault",
  "to the cervix",
] as const;
export const VA_LEVELS = [
  "not in view",
  "closed: as at rest, hinted in the cleft",
  "apart: the cheeks open, the rosette in view, closed",
  "free: the rosette lies fully free, untouched",
  "the rosette relaxed, slightly parted",
  "the rim stretched",
  "the ring open",
  "the canal",
  "deep: the rectum",
  "the far end",
] as const;
export const OPENING_DESCRIPTION: Record<OpeningKey, string> = {
  VP: "How far she is opened — stages 1–3 read by her anatomy (covering · taut inner · slack inner), from 4 the same for all; labia form is not valued",
  VA: "How far she is opened at the anus — stages 1–3 read by the cleft (full / deep · slim / flat), from 4 the same for all",
};

export const ANCHORS: Record<OpeningKey, AnchorDef[]> = {
  VP: [
    { key: "G1", name: "covering", hint: "full outer labia, the inner hidden" },
    { key: "G2", name: "taut inner", hint: "prominent inner labia that stay together" },
    { key: "G3", name: "slack inner", hint: "small outer labia, the inner fall apart" },
  ],
  VA: [
    { key: "A1", name: "full / deep cleft", hint: "full cheeks, the rosette deep in the cleft" },
    { key: "A2", name: "slim / flat cleft", hint: "slim, the rosette near the surface" },
  ],
};
/** the stages that read by anatomy — from 4 the sight is the same for all */
export const ANCHOR_STAGES = [1, 2, 3] as const;
/** at most this many example photos per stage and anchor */
export const MAX_EXAMPLES = 2;

/** per opening, stage and anchor: the sign by which the stage is recognised */
export const SIGNS: Record<OpeningKey, Record<number, Record<string, string>>> = {
  VP: {
    1: { G1: "the slit closed", G2: "the inner labia hang together", G3: "the inner labia in view, together" },
    2: { G1: "the outer labia slightly open", G2: "the outer labia back, the inner a closed curtain", G3: "the inner labia slightly apart, a line" },
    3: { G1: "the outer labia yawning, the inner free", G2: "the inner labia stand free, the groove between them", G3: "pink shows between the inner labia" },
  },
  VA: {
    1: { A1: "hidden in the cleft or hinted", A2: "the rosette hinted in view" },
    2: { A1: "the cheeks open, the rosette in view, closed", A2: "the cheeks slightly open, the rosette in view" },
    3: { A1: "the cheeks wide, the rosette fully free", A2: "the rosette fully free with a light pose" },
  },
};

export const isOpening = (key: string): key is OpeningKey => key === "VP" || key === "VA";
/** the anchors of a stage — none outside stages 1–3 or for another axis */
export const anchorsAt = (key: string, ordinal: number): AnchorDef[] =>
  isOpening(key) && (ANCHOR_STAGES as readonly number[]).includes(ordinal) ? ANCHORS[key] : [];
export const isAnchor = (key: string, anchor: string) => isOpening(key) && ANCHORS[key].some((a) => a.key === anchor);

export type LevelExample = { id: string; profileId: string; attributeKey: string; ordinal: number; anchor: string };

/** the examples a photo loses when its levels change: those whose axis no longer stands at the example's stage */
export const droppedExamples = (examples: LevelExample[], profileId: string, levels: Record<string, number>) =>
  examples.filter((e) => e.profileId === profileId && (levels[e.attributeKey] ?? 0) !== e.ordinal);

/** old VP ordinal → new (2026-12-22): 0–3 stay, 4 (parted, unused) and 5 (pink) → 4 vestibule open, 6–9 → 5–8 */
export const recodeVp = (old: number) => (old <= 3 ? old : old <= 5 ? 4 : old - 1);
