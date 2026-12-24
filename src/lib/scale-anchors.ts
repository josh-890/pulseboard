// Scale calibration v2.1 — the openings' stages with anatomy anchors (2026-12-22, with the user,
// docs/intensity-scale-calibration.md). VP measures HER opening, not the deepest structure one happens to see: the same
// opening shows differently by anatomy — the outer labia yawning (covering), the groove between taut inner labia standing
// free, or pink between slack ones. So stages 1–3 have one neutral definition and a sign per anatomy anchor (DIF / BARS:
// one ladder, anchors per group); from stage 4 (vestibule open) the anatomy no longer matters. VA the same with two
// anchors by the cleft. Implicit: no anatomy is stored per woman — the anchors only help to read the stage, and each
// shows the user's own example photos. Labia form stays unvalued. Pure.

export type OpeningKey = "VP" | "VA";
export type AnchorForm = { term: string; form: string };
export type AnchorDef = {
  key: string; name: string;
  /** the mechanism's short name — what the opening does (2026-12-23), shown beside the name */
  label?: string;
  /** the mechanism in one sentence (the "at a glance" table) */
  mechanism?: string;
  /** the sign of stage 3 in one word */
  stage3?: string;
  /** short anatomy, e.g. as a title */
  hint: string;
  /** what the anchor is — by how the opening behaves (2026-12-23) */
  definition?: string;
  /** typical forms: the informal descriptive terms (labia combinations) with their short form */
  forms?: AnchorForm[];
  /** how to recognise it on the photo */
  test?: string;
};

/** the level names stored in the version (index = ordinal) */
export const VP_LEVELS = [
  "not in view / not relevant: seen only by the way (Z ≤ 2), nothing happens there",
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
  "not in view / not relevant: seen only by the way (Z ≤ 2), nothing happens there",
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
  VP: "How far she is opened — stages 1–3 read by her anatomy (Shell · Seam · Drape — covering · taut inner · slack inner), from 4 the same for all; labia form is not valued",
  VA: "How far she is opened at the anus — stages 1–3 read by the cleft (full / deep · slim / flat), from 4 the same for all",
};

export const ANCHORS: Record<OpeningKey, AnchorDef[]> = {
  VP: [
    {
      key: "G1", name: "covering", label: "Shell",
      mechanism: "the outer labia close over the inner and open like a shell — the outer layer moves first", stage3: "yawning",
      hint: "the outer labia close over the inner",
      definition: "the outer labia close over the inner ones; opening means the outer labia part (yawning) — the inner labia appear only then",
      forms: [
        { term: "soft closed", form: "full outer, inner hidden, thin" },
        { term: "simple tucked", form: "moderate outer meeting, inner hidden" },
        { term: "puffy with peek", form: "full outer, inner just at the edge" },
      ],
      test: "at rest a closed slit — at most the inner edge as a thin line",
    },
    {
      key: "G2", name: "taut inner", label: "Seam",
      mechanism: "the inner labia lie in view and hold together like a seam — they stand and stay closed", stage3: "groove",
      hint: "the inner in view, firm — they stand",
      definition: "the inner labia are in view at rest (at the edge or beyond) and firm; opened, they stand as two ridges and hold together — the groove between them",
      forms: [
        { term: "classic flush", form: "inner level with moderate outer" },
        { term: "everyday curtain", form: "inner peek past the edge" },
        { term: "full and ruffled", form: "full outer, thicker inner showing" },
        { term: "prominent curtain", form: "long, substantial inner" },
      ],
      test: "opened, the inner labia keep their shape and stay upright; no pink between them yet",
    },
    {
      key: "G3", name: "slack inner", label: "Drape",
      mechanism: "the inner labia lie in view and fall softly aside like fabric — they free the inside early", stage3: "pink",
      hint: "the inner in view, thin or soft — they fall aside",
      definition: "the inner labia are in view at rest and thin or soft; opened, they fall apart to the sides — pink shows between them",
      forms: [
        { term: "delicate curtain", form: "long, thin inner draping" },
        { term: "open visible", form: "flat outer, inner clearly visible" },
        { term: "minimal", form: "both understated, inner barely at the edge" },
      ],
      test: "opened, the inner labia lie down or fold aside rather than stand",
    },
  ],
  VA: [
    { key: "A1", name: "full / deep cleft", hint: "full cheeks, the rosette deep in the cleft" },
    { key: "A2", name: "slim / flat cleft", hint: "slim, the rosette near the surface" },
  ],
};

/** choosing the anchor — the questions in this order (VP, 2026-12-23) */
export const ANCHOR_ORDER: Record<OpeningKey, string[]> = {
  VP: [
    "Must the outer labia part before the inner labia show? → yes: G1 Shell (covering)",
    "Otherwise, opened: do the inner labia stand, or fall aside? → stand: G2 Seam (taut inner) · fall aside: G3 Drape (slack inner)",
  ],
  VA: [],
};

/** the quick test (2026-12-23) — each question with its answers pointing at the anchor */
export const QUICK_TEST: Record<OpeningKey, { question: string; answers: { answer: string; anchor: string }[] }[]> = {
  VP: [
    { question: "Do the outer labia cover everything at rest?", answers: [{ answer: "yes", anchor: "G1" }] },
    { question: "Otherwise: do the inner labia hold together when opened?", answers: [{ answer: "yes", anchor: "G2" }, { answer: "no", anchor: "G3" }] },
  ],
  VA: [],
};

/** how to read the stages 1–3 — the same for every anchor */
export const READING_RULES: Record<OpeningKey, { name: string; rule: string }[]> = {
  VP: [
    { name: "Stage 3 vs 4", rule: "4 begins when the vestibule lies open (introitus, urethra). A pink line or a groove is still 3." },
    { name: "Asymmetry", rule: "read the less opened side; one protruding side does not raise the stage." },
    { name: "Hidden", rule: "hair, pose, hands — read only what is visible; in doubt, the lower stage." },
    { name: "Fits no anchor", rule: "write \"anchor?\" in the photo's note — collected cases decide on a 4th anchor." },
    { name: "Not valued", rule: "the forms are informal, descriptive shorthand (no medical categories); labia form is never valued." },
  ],
  VA: [],
};
/** the stages that read by anatomy — from 4 the sight is the same for all */
export const ANCHOR_STAGES = [1, 2, 3] as const;
/** at most this many example photos per stage and anchor */
export const MAX_EXAMPLES = 2;

/** per opening, stage and anchor: the sign by which the stage is recognised */
export const SIGNS: Record<OpeningKey, Record<number, Record<string, string>>> = {
  VP: {
    1: { G1: "the slit closed, at most the inner edge as a thin line", G2: "the inner labia hang together, at the edge or as a curtain", G3: "the inner labia in view, together" },
    2: { G1: "the outer labia slightly open, the inner still inside them", G2: "the outer labia back, the inner a closed curtain", G3: "the inner labia slightly apart, a line" },
    3: { G1: "the outer labia yawning, the inner lie free between them — closed, or parted to a pink line", G2: "the inner labia stand free as two ridges, the groove between them — still closed", G3: "the inner labia fall apart, pink shows between them — the vestibule not yet open" },
  },
  VA: {
    1: { A1: "hidden in the cleft or hinted", A2: "the rosette hinted in view" },
    2: { A1: "the cheeks open, the rosette in view, closed", A2: "the cheeks slightly open, the rosette in view" },
    3: { A1: "the cheeks wide, the rosette fully free", A2: "the rosette fully free with a light pose" },
  },
};

/** an anchor's name with its mechanism name, e.g. "Shell (covering)" */
export const anchorLabel = (a: AnchorDef) => (a.label ? `${a.label} (${a.name})` : a.name);

/** an anchor's full description in one line (titles) */
export const anchorTitle = (a: AnchorDef) =>
  [a.mechanism ? `${anchorLabel(a)}: ${a.mechanism}${a.stage3 ? ` — stage 3: ${a.stage3}` : ""}` : null, a.definition ?? a.hint, a.forms?.length ? `typical: ${a.forms.map((f) => f.term).join(" · ")}` : null, a.test ? `test: ${a.test}` : null].filter(Boolean).join("\n");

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
