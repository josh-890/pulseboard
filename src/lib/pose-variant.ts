import { z } from "zod";
import { DETAILS, JOINTS, limbOf, SEGMENTS, torsoFromLimbs, type JointName, type Level, type PoseFigure, type Prop, type Pt, type Segment } from "@/lib/pose-figure";

// Pose sketch sets (2026-12-06, ADR-0043 amendment): a variant is derived live from a base
// sketch (Base posture × view). It stores only the parts it overrides — limbs as offsets from
// their anchor (shoulder / hip), the torso from the base's hip centre, the head from the
// shoulder centre, all in the base's torso lengths — so a corrected base carries every variant.

/** What a variant can override; the first six are body parts (and what a tile can emphasise) */
export const PARTS = ["head", "torso", "lArm", "rArm", "lLeg", "rLeg", "props", "details"] as const;
export type Part = (typeof PARTS)[number];
export const BODY_PARTS = ["head", "torso", "lArm", "rArm", "lLeg", "rLeg"] as const;
export type BodyPart = (typeof BODY_PARTS)[number];

export const PART_LABEL: Record<Part, string> = {
  head: "Head",
  torso: "Torso",
  lArm: "Her left arm",
  rArm: "Her right arm",
  lLeg: "Her left leg",
  rLeg: "Her right leg",
  props: "Props",
  details: "Details",
};

const TORSO_JOINTS = ["lShoulder", "rShoulder", "spine", "lHip", "rHip", "pussy", "anus"] as const satisfies readonly JointName[];
const LIMB_JOINTS: Record<"lArm" | "rArm" | "lLeg" | "rLeg", JointName[]> = {
  lArm: ["lElbow", "lWrist", "lHand"],
  rArm: ["rElbow", "rWrist", "rHand"],
  lLeg: ["lKnee", "lAnkle", "lToe"],
  rLeg: ["rKnee", "rAnkle", "rToe"],
};
const ANCHOR: Record<"lArm" | "rArm" | "lLeg" | "rLeg", JointName> = { lArm: "lShoulder", rArm: "rShoulder", lLeg: "lHip", rLeg: "rHip" };

/** The part a joint belongs to (a drag on it overrides that part) */
export function partOfJoint(k: JointName): BodyPart {
  if (k === "head") return "head";
  if ((TORSO_JOINTS as readonly string[]).includes(k)) return "torso";
  for (const [part, js] of Object.entries(LIMB_JOINTS)) if (js.includes(k)) return part as BodyPart;
  return "torso";
}

/** The part a segment belongs to */
export function partOfSegment(seg: Segment): BodyPart {
  return limbOf(seg);
}

const off = z.tuple([z.number().min(-20).max(20), z.number().min(-20).max(20)]);
const level = z.union([z.literal(2), z.literal(1), z.literal(-1), z.literal(-2)]);
const pt = z.tuple([z.number().min(-0.5).max(1.5), z.number().min(-0.5).max(1.5)]);
const partOverride = z.object({
  /** Offsets in base torso lengths, from the part's anchor */
  joints: z.record(z.string(), off).optional(),
  depth: z.record(z.string(), level).optional(),
  hidden: z.array(z.string()).max(13).optional(),
  props: z.array(z.object({ kind: z.enum(["block", "line"]), a: pt, b: pt })).max(8).optional(),
  details: z.object({ hands: z.boolean(), feet: z.boolean(), pussy: z.boolean(), anus: z.boolean() }).optional(),
});
export type PartOverride = z.infer<typeof partOverride>;

export const poseVariantSchema = z.object({
  variant: z.literal(1),
  parts: z.object(Object.fromEntries(PARTS.map((p) => [p, partOverride.optional()])) as Record<Part, z.ZodOptional<typeof partOverride>>),
});
export type PoseVariant = z.infer<typeof poseVariantSchema>;

export function parsePoseVariant(value: unknown): PoseVariant | null {
  const r = poseVariantSchema.safeParse(value);
  return r.success ? r.data : null;
}

/** The parts a variant overrides */
export function overriddenParts(v: PoseVariant): Part[] {
  return PARTS.filter((p) => !!v.parts[p]);
}

const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
const clampPt = (p: Pt): Pt => [Math.min(1.5, Math.max(-0.5, p[0])), Math.min(1.5, Math.max(-0.5, p[1]))];

/** Joints in real space (x × aspect) */
function realJoints(fig: PoseFigure): Partial<Record<JointName, Pt>> {
  const out: Partial<Record<JointName, Pt>> = {};
  for (const k of JOINTS) {
    const p = fig.joints[k];
    if (p) out[k] = [p[0] * fig.aspect, p[1]];
  }
  return out;
}

function segmentsOfPart(part: BodyPart): Segment[] {
  return SEGMENTS.filter((s) => limbOf(s) === part);
}

/**
 * The variant drawn: the base, then the torso override (from the base's hip centre), the head
 * and limbs re-anchored on the (possibly moved) shoulders and hips — overridden ones from their
 * offsets, inherited ones keeping the base's offsets.
 */
export function composeVariant(base: PoseFigure, variant: PoseVariant): PoseFigure {
  const T = torsoFromLimbs(base);
  const B = realJoints(base);
  const J: Partial<Record<JointName, Pt>> = { ...B };
  const P = variant.parts;
  const hipMid = mid(B.lHip as Pt, B.rHip as Pt);

  if (P.torso?.joints) {
    for (const k of TORSO_JOINTS) {
      const o = P.torso.joints[k];
      if (o) J[k] = add(hipMid, mul(o, T));
      else if (k === "pussy" || k === "anus") delete J[k];
    }
  }

  const bShoulders = mid(B.lShoulder as Pt, B.rShoulder as Pt);
  const nShoulders = mid(J.lShoulder as Pt, J.rShoulder as Pt);
  const ho = P.head?.joints?.head;
  J.head = ho ? add(nShoulders, mul(ho, T)) : add(nShoulders, sub(B.head as Pt, bShoulders));

  for (const limb of ["lArm", "rArm", "lLeg", "rLeg"] as const) {
    const a = ANCHOR[limb];
    const o = P[limb]?.joints;
    for (const k of LIMB_JOINTS[limb]) {
      if (o) {
        const ok = o[k];
        if (ok) J[k] = add(J[a] as Pt, mul(ok, T));
        else delete J[k];
      } else if (B[k]) J[k] = add(J[a] as Pt, sub(B[k] as Pt, B[a] as Pt));
    }
  }

  const depth: Record<string, Level> = { ...base.depth };
  let hidden = new Set(base.hidden ?? []);
  for (const part of BODY_PARTS) {
    const o = P[part];
    if (!o || part === "torso") continue;
    const segs = segmentsOfPart(part);
    for (const s of segs) {
      delete depth[s];
      const lv = o.depth?.[s];
      if (lv) depth[s] = lv;
    }
    hidden = new Set([...hidden].filter((s) => !segs.includes(s as Segment)));
    for (const s of o.hidden ?? []) hidden.add(s);
  }

  const joints = Object.fromEntries(Object.entries(J).flatMap(([k, v]) => (v ? [[k, clampPt([v[0] / base.aspect, v[1]])]] : []))) as PoseFigure["joints"];
  const props = P.props ? P.props.props : base.props;
  const out: PoseFigure = {
    ...base,
    joints,
    depth,
    details: P.details?.details ?? base.details,
    hidden: [...hidden],
  };
  if (props && props.length) out.props = props as Prop[];
  else delete out.props;
  if (!out.hidden?.length) delete out.hidden;
  return out;
}

const EPS = 1e-4;
const samePt = (a: Pt | undefined, b: Pt | undefined) => (!a && !b) || (!!a && !!b && Math.abs(a[0] - b[0]) < EPS && Math.abs(a[1] - b[1]) < EPS);

/** Whether a part of the edited figure differs from what it would inherit */
function partDiffers(part: Part, inherited: PoseFigure, edited: PoseFigure): boolean {
  if (part === "props") return JSON.stringify(inherited.props ?? []) !== JSON.stringify(edited.props ?? []);
  if (part === "details") return DETAILS.some((d) => inherited.details[d] !== edited.details[d]);
  const js: JointName[] = part === "head" ? ["head"] : part === "torso" ? [...TORSO_JOINTS] : LIMB_JOINTS[part];
  if (js.some((k) => !samePt(inherited.joints[k], edited.joints[k]))) return true;
  if (part === "torso") return false;
  return segmentsOfPart(part).some(
    (s) => (inherited.depth[s] ?? 1) !== (edited.depth[s] ?? 1) || (inherited.hidden?.includes(s) ?? false) !== (edited.hidden?.includes(s) ?? false),
  );
}

/** One part of an edited figure, as an override against the base */
function overrideOf(part: Part, base: PoseFigure, edited: PoseFigure): PartOverride {
  if (part === "props") return { props: edited.props ?? [] };
  if (part === "details") return { details: edited.details };
  const T = torsoFromLimbs(base);
  const B = realJoints(base);
  const E = realJoints(edited);
  const rel = (p: Pt, o: Pt): Pt => mul(sub(p, o), 1 / T);
  const joints: Record<string, Pt> = {};
  if (part === "torso") {
    const hipMid = mid(B.lHip as Pt, B.rHip as Pt);
    for (const k of TORSO_JOINTS) if (E[k]) joints[k] = rel(E[k] as Pt, hipMid);
    return { joints };
  }
  if (part === "head") joints.head = rel(E.head as Pt, mid(E.lShoulder as Pt, E.rShoulder as Pt));
  else for (const k of LIMB_JOINTS[part]) if (E[k]) joints[k] = rel(E[k] as Pt, E[ANCHOR[part]] as Pt);
  const segs = segmentsOfPart(part);
  const depth: Record<string, Level> = {};
  for (const s of segs) {
    const lv = edited.depth[s];
    if (lv) depth[s] = lv;
  }
  const hidden = segs.filter((s) => edited.hidden?.includes(s));
  return { joints, depth, ...(hidden.length ? { hidden } : {}) };
}

/**
 * The variant to store for an edited figure: every part that differs from what it would inherit,
 * plus the parts already overridden (`keep`) unless reset. Parts are re-derived in order (torso
 * first), so a limb that only moved with the torso stays inherited.
 */
export function diffVariant(base: PoseFigure, edited: PoseFigure, keep: Part[] = []): PoseVariant {
  const v: PoseVariant = { variant: 1, parts: {} };
  for (const part of ["torso", "head", "lArm", "rArm", "lLeg", "rLeg", "props", "details"] as const) {
    const inherited = composeVariant(base, v);
    if (keep.includes(part) || partDiffers(part, inherited, edited)) v.parts[part] = overrideOf(part, base, edited);
  }
  return v;
}

/** A variant with one part freed: it inherits from the base again */
export function resetPart(v: PoseVariant, part: Part): PoseVariant {
  const parts = { ...v.parts };
  delete parts[part];
  return { variant: 1, parts };
}

// ─── Emphasis ────────────────────────────────────────────────────────────────

/** The parts a section's values differ in — emphasised on their tiles (2026-12-06) */
const SECTION_EMPHASIS: Record<string, BodyPart[]> = {
  legs: ["lLeg", "rLeg"],
  "leg position": ["lLeg", "rLeg"],
  "torso lean": ["torso"],
  "torso shape": ["torso"],
  knees: ["lLeg", "rLeg"],
  feet: ["lLeg", "rLeg"],
  arms: ["lArm", "rArm"],
  hands: ["lArm", "rArm"],
  head: ["head"],
  torso: ["torso"],
};

/** By a facet's or section's name (Legs, Knees, Torso shape …) */
export function emphasisForSection(sectionName: string | null | undefined): BodyPart[] {
  return SECTION_EMPHASIS[(sectionName ?? "").toLowerCase()] ?? [];
}

export function parseEmphasis(values: string[]): BodyPart[] {
  return BODY_PARTS.filter((p) => values.includes(p));
}

/**
 * While editing a variant: a moved shoulder or hip carries the inherited limbs hanging from it,
 * a moved shoulder line the inherited head — what composeVariant would do on save.
 */
export function followAnchors(before: PoseFigure, after: PoseFigure, overridden: Part[]): PoseFigure {
  const joints = { ...after.joints };
  const shift = (k: JointName, d: Pt) => {
    const p = joints[k];
    if (p) joints[k] = clampPt([p[0] + d[0], p[1] + d[1]]);
  };
  const delta = (k: JointName): Pt => sub(after.joints[k] as Pt, before.joints[k] as Pt);
  for (const limb of ["lArm", "rArm", "lLeg", "rLeg"] as const) {
    if (overridden.includes(limb)) continue;
    const d = delta(ANCHOR[limb]);
    if (d[0] !== 0 || d[1] !== 0) for (const k of LIMB_JOINTS[limb]) if (samePt(before.joints[k], after.joints[k])) shift(k, d);
  }
  if (!overridden.includes("head") && samePt(before.joints.head, after.joints.head)) {
    const d = sub(mid(after.joints.lShoulder, after.joints.rShoulder), mid(before.joints.lShoulder, before.joints.rShoulder));
    if (d[0] !== 0 || d[1] !== 0) shift("head", d);
  }
  return { ...after, joints };
}
