/**
 * Pose sketch sets (2026-12-06): the variants of the Base postures other than standing
 * (scripts/create-standing-variants.ts), derived from their base sketches. Arms, hands and the
 * head are one library relative to the shoulders, carried onto every upright posture (lying,
 * seen from above, turns it across); legs are per posture; torso variants turn the upper body
 * about the hips (head with it, the arms hang along). Joints are in the starting poses' space:
 * x from the centre, y 0–1 down; front views: her left = +x; side views face right.
 * A variant already drawn for a value under a posture is left alone.
 *
 *     npx tsx scripts/create-posture-variants.ts --dev [--apply]
 *     npx tsx scripts/create-posture-variants.ts xpulse [--apply]     # after a backup
 */

import dotenv from "dotenv";
import { Client } from "pg";
import { parsePoseFigure, type JointName, type Level, type PoseFigure, type PoseView, type Prop, type Pt } from "../src/lib/pose-figure";
import { diffVariant, followAnchors, overriddenParts } from "../src/lib/pose-variant";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const tenant = args.filter((a) => !a.startsWith("--"))[0];
if (!dev && !tenant) {
  console.error("usage: npx tsx scripts/create-posture-variants.ts --dev | <tenant> [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });
const url = dev ? process.env.DATABASE_URL : process.env[`TENANT_${tenant!.toUpperCase()}_DATABASE_URL`];
if (!url) {
  console.error(`no database URL for ${dev ? "dev" : tenant}`);
  process.exit(1);
}

type V2 = [number, number];
type TJ = Partial<Record<JointName, V2>>;
/** A variant's edit, worked out on the base's joints (starting-pose space) */
type Edit = {
  /** Turn the upper body about the hip centre (degrees; + = forward / up), head with it */
  lean?: number;
  /** Move the mid-back across the torso (+ = belly side) */
  bulge?: number;
  /** Shoulders spread apart (a twisted torso seen from the side) */
  widen?: number;
  /** Shift the whole torso (head and arms follow) */
  shift?: V2;
  joints?: TJ;
  depth?: Record<string, Level>;
  props?: { kind: Prop["kind"]; a: V2; b: V2 }[];
  /** Switch the feet on (toes) */
  feet?: boolean;
};
type Spec = { tag: string; view: PoseView; edit: (b: Base) => Edit };
type Base = { j: Record<JointName, V2>; props: { kind: Prop["kind"]; a: V2; b: V2 }[] };

// ─── Geometry helpers ─────────────────────────────────────────────────────────

const add = (a: V2, b: V2): V2 => [a[0] + b[0], a[1] + b[1]];
const sub = (a: V2, b: V2): V2 => [a[0] - b[0], a[1] - b[1]];
const mid = (a: V2, b: V2): V2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const rot = ([x, y]: V2, deg: number): V2 => {
  const t = (deg * Math.PI) / 180;
  return [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
};
type Xf = (v: V2) => V2;
const UPRIGHT: Xf = (v) => v;
/** Lying seen from above: the body's axis runs along x (feet right), her left is +y */
const LYING: Xf = ([x, y]) => [y, x];
/** Upside down: the legs point up */
const INVERTED: Xf = ([x, y]) => [x, -y];

type Rel = { l?: Partial<Record<string, V2>>; r?: Partial<Record<string, V2>>; depth?: Record<string, Level> };
const mirrorRel = (r: Partial<Record<string, V2>>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, [-(v as V2)[0], (v as V2)[1]]])) as Partial<Record<string, V2>>;
const both = (l: Partial<Record<string, V2>>, depth?: Record<string, Level>): Rel => ({ l, r: mirrorRel(l), depth: depth && { ...depth, ...Object.fromEntries(Object.entries(depth).map(([k, v]) => [`r${k.slice(1)}`, v])) } });

/** A limb set relative to its anchors (Shoulder / Hip), in the standing frame, turned by xf */
function limbs(b: Base, anchor: "Shoulder" | "Hip", rel: Rel, xf: Xf): Edit {
  const joints: TJ = {};
  for (const side of ["l", "r"] as const) {
    const r = rel[side];
    if (!r) continue;
    const a = b.j[`${side}${anchor}` as JointName];
    for (const [k, v] of Object.entries(r)) joints[`${side}${k}` as JointName] = add(a, xf(v as V2));
  }
  return { joints, depth: rel.depth };
}

/** The head relative to the shoulder centre */
const headAt = (b: Base, v: V2, xf: Xf): Edit => ({ joints: { head: add(mid(b.j.lShoulder, b.j.rShoulder), xf(v)) } });

const merge = (...es: Edit[]): Edit => ({
  ...Object.assign({}, ...es),
  joints: Object.assign({}, ...es.map((e) => e.joints ?? {})),
  depth: Object.assign({}, ...es.map((e) => e.depth ?? {})),
});

// ─── The library: arms, hands, head (left side relative to her left shoulder, standing frame) ─────────

const ARMS: [string, Rel][] = [
  ["arms-up", both({ Elbow: [0.04, -0.16], Wrist: [0.06, -0.32] })],
  ["arm-up", { l: { Elbow: [0.04, -0.16], Wrist: [0.06, -0.32] } }],
  ["arms-behind-head", both({ Elbow: [0.15, -0.14], Wrist: [-0.05, -0.18] }, { lForearm: -1 })],
  ["arms-behind-back", both({ Elbow: [0.02, 0.16], Wrist: [-0.06, 0.3] }, { lForearm: -1 })],
  ["arms-at-sides", both({ Elbow: [0.015, 0.16], Wrist: [0.02, 0.3] })],
  ["spread-arms", both({ Elbow: [0.16, 0], Wrist: [0.3, 0] })],
  ["reaching", { l: { Elbow: [0.1, -0.12], Wrist: [0.18, -0.23] } }],
  ["crossed-arms", { l: { Elbow: [0.05, 0.13], Wrist: [-0.2, 0.1] }, r: { Elbow: [-0.05, 0.13], Wrist: [0.2, 0.12] }, depth: { lForearm: 2, rForearm: 1 } }],
];
const HANDS: [string, Rel][] = [
  ["hand-on-hip", { l: { Elbow: [0.14, 0.16], Wrist: [-0.01, 0.3] } }],
  ["hands-on-hips", both({ Elbow: [0.14, 0.16], Wrist: [-0.01, 0.3] })],
  ["hand-on-own-chin", { l: { Elbow: [0.005, 0.015], Wrist: [-0.08, -0.08] }, depth: { lUpperArm: 2, lForearm: 2 } }],
  ["hand-on-own-face", { l: { Elbow: [0.005, 0.015], Wrist: [-0.05, -0.13] }, depth: { lUpperArm: 2, lForearm: 2 } }],
  ["hand-in-own-hair", { l: { Elbow: [0.1, -0.14], Wrist: [-0.04, -0.22] } }],
  ["hand-on-own-chest", { l: { Elbow: [0.03, 0.15], Wrist: [-0.08, 0.07] }, depth: { lForearm: 2 } }],
  ["hands-on-own-thighs", both({ Elbow: [0, 0.16], Wrist: [-0.03, 0.3] }, { lForearm: 2 })],
  ["hand-between-legs", { l: { Elbow: [-0.01, 0.16], Wrist: [-0.1, 0.35] }, depth: { lForearm: 2 } }],
  ["own-hands-together", both({ Elbow: [0.01, 0.16], Wrist: [-0.095, 0.27] }, { lForearm: 2 })],
  ["covering-breasts", { l: { Elbow: [0.03, 0.16], Wrist: [-0.2, 0.07] }, depth: { lForearm: 2 } }],
  ["covering-crotch", both({ Elbow: [0, 0.17], Wrist: [-0.08, 0.3] }, { lForearm: 2 })],
];
const POCKETS: [string, Rel][] = [
  ["hand-in-pocket", { l: { Elbow: [0.05, 0.17], Wrist: [-0.03, 0.33] }, depth: { lForearm: 2 } }],
  ["hands-in-pockets", both({ Elbow: [0.05, 0.17], Wrist: [-0.03, 0.33] }, { lForearm: 2 })],
];
const HEAD_TILT: V2 = [0.05, -0.135];

/** Arms, hands and the head-tilt of the library on a front view */
function upperLibrary(xf: Xf, opts: { pockets?: boolean } = {}): Spec[] {
  const lib = [...ARMS, ...HANDS, ...(opts.pockets ? POCKETS : [])];
  return [
    ...lib.map(([tag, rel]): Spec => ({ tag, view: "front", edit: (b) => limbs(b, "Shoulder", rel, xf) })),
    { tag: "head-tilt", view: "front", edit: (b) => headAt(b, HEAD_TILT, xf) },
  ];
}

const legs = (tag: string, rel: Rel, xf: Xf = UPRIGHT): Spec => ({ tag, view: "front", edit: (b) => limbs(b, "Hip", rel, xf) });
const side = (tag: string, edit: (b: Base) => Edit): Spec => ({ tag, view: "side", edit });
const front = (tag: string, edit: (b: Base) => Edit): Spec => ({ tag, view: "front", edit });

/** Torso variants that turn the upper body (side views of upright postures) */
const TORSO_TURNS = (lean: { forward: number; over: number; back: number; recline?: number; bentBack?: number }): Spec[] => [
  side("upright", () => ({ lean: 0 })),
  side("leaning-forward", () => ({ lean: lean.forward })),
  side("bent-over", () => ({ lean: lean.over })),
  side("leaning-back", () => ({ lean: lean.back })),
  ...(lean.recline !== undefined ? [side("reclining", () => ({ lean: lean.recline }))] : []),
  ...(lean.bentBack !== undefined ? [side("bent-back", () => ({ lean: lean.bentBack }))] : []),
  side("arched-back", () => ({ bulge: 0.05 })),
  side("slouching", () => ({ bulge: -0.04, lean: 8 })),
  side("twisted-torso", () => ({ widen: 0.08 })),
];

// ─── Per posture ───────────────────────────────────────────────────────────────

const SPECS: Record<string, Spec[]> = {
  sitting: [
    // Legs (front): the thighs point at the camera — stubs; what shows is the shins and the knees' spread
    legs("legs-together", both({ Knee: [-0.01, 0.015], Ankle: [-0.04, 0.28] })),
    legs("legs-apart", both({ Knee: [0.015, 0.015], Ankle: [0.11, 0.27] })),
    legs("spread-legs", both({ Knee: [0.18, -0.03], Ankle: [0.23, 0.25] })),
    legs("crossed-legs", { l: { Knee: [-0.1, -0.03], Ankle: [-0.17, 0.17] }, depth: { lThigh: 2, lShin: 2 } }),
    legs("crossed-ankles", { l: { Knee: [0.005, 0.015], Ankle: [-0.11, 0.28] }, r: { Knee: [-0.005, 0.015], Ankle: [0.11, 0.28] }, depth: { lShin: 2 } }),
    legs("legs-to-one-side", { l: { Knee: [0.005, 0.015], Ankle: [0.17, 0.25] }, r: { Knee: [0.005, 0.015], Ankle: [0.17, 0.27] } }),
    legs("knees-together-feet-apart", both({ Knee: [-0.03, 0.015], Ankle: [0.08, 0.27] })),
    legs("knees-apart-feet-together", both({ Knee: [0.11, -0.01], Ankle: [-0.04, 0.27] })),
    ...upperLibrary(UPRIGHT, { pockets: true }),
    front("hands-on-own-knees", (b) => limbs(b, "Shoulder", both({ Elbow: [0.02, 0.17], Wrist: [-0.025, 0.335] }, { lForearm: 2 }), UPRIGHT)),
    front("holding-own-leg", (b) =>
      merge(limbs(b, "Hip", { l: { Knee: [0.01, -0.15], Ankle: [0.02, -0.03] }, depth: { lThigh: 2, lShin: 2 } }, UPRIGHT), limbs(b, "Shoulder", { l: { Elbow: [0.06, 0.14], Wrist: [-0.02, 0.17] }, depth: { lForearm: 2 } }, UPRIGHT)),
    ),
    // On the floor (2026-12-06): the block goes, the hips sit on the floor line
    front("v-legs", () => ({
      shift: [0, 0.27],
      joints: { lKnee: [0.22, 0.72], lAnkle: [0.37, 0.54], rKnee: [-0.22, 0.72], rAnkle: [-0.37, 0.54] },
      props: [{ kind: "line", a: [-0.5, 0.95], b: [0.5, 0.95] }],
    })),
    front("split", () => ({
      shift: [0, 0.27],
      joints: { lKnee: [0.3, 0.9], lAnkle: [0.53, 0.9], rKnee: [-0.3, 0.9], rAnkle: [-0.53, 0.9] },
      props: [{ kind: "line", a: [-0.6, 0.95], b: [0.6, 0.95] }],
    })),
    side("legs-up", () => ({
      shift: [0, 0.27],
      lean: -20,
      joints: { lKnee: [0.14, 0.72], lAnkle: [0.27, 0.53], rKnee: [0.12, 0.73], rAnkle: [0.25, 0.54] },
      props: [{ kind: "line", a: [-0.4, 0.93], b: [0.5, 0.93] }],
    })),
    side("legs-out", () => ({
      shift: [0, 0.27],
      joints: { lKnee: [0.24, 0.9], rKnee: [0.22, 0.9], lAnkle: [0.46, 0.9], rAnkle: [0.44, 0.9] },
      props: [{ kind: "line", a: [-0.4, 0.93], b: [0.6, 0.93] }],
    })),
    // Knees and Feet (side)
    side("knee-up", () => ({ joints: { lKnee: [0.14, 0.42], lAnkle: [0.13, 0.64] } })),
    side("knees-up", () => ({ joints: { lKnee: [0.14, 0.42], lAnkle: [0.13, 0.64], rKnee: [0.12, 0.43], rAnkle: [0.11, 0.65] } })),
    side("knees-to-chest", () => ({
      joints: { lKnee: [0.1, 0.38], lAnkle: [0.13, 0.62], rKnee: [0.08, 0.39], rAnkle: [0.11, 0.63], lElbow: [0.14, 0.5], lWrist: [0.18, 0.42], rElbow: [0.12, 0.5], rWrist: [0.16, 0.43] },
    })),
    side("tiptoes", () => ({ feet: true, joints: { lToe: [0.27, 0.95], rToe: [0.25, 0.95] } })),
    side("pointed-toes", () => ({
      feet: true,
      joints: { lKnee: [0.23, 0.64], lAnkle: [0.45, 0.66], lToe: [0.53, 0.69], rKnee: [0.21, 0.64], rAnkle: [0.43, 0.66], rToe: [0.51, 0.69] },
    })),
    // Seat (side)
    side("raised-seat", () => ({})),
    side("on-floor", () => ({
      shift: [0, 0.27],
      joints: { lKnee: [0.24, 0.9], rKnee: [0.22, 0.9], lAnkle: [0.46, 0.9], rAnkle: [0.44, 0.9] },
      props: [{ kind: "line", a: [-0.4, 0.93], b: [0.6, 0.93] }],
    })),
    side("legs-hanging", (b) => ({
      joints: { lAnkle: [0.27, 0.89], rAnkle: [0.25, 0.89] },
      props: [
        { kind: "block", a: b.props[0]?.a ?? [-0.1, 0.665], b: [0.12, 1.12] },
        { kind: "line", a: [-0.4, 1.13], b: [0.5, 1.13] },
      ],
    })),
    // Rest point (side)
    side("arm-support", () => ({ lean: -15, joints: { lElbow: [-0.08, 0.47], lWrist: [-0.1, 0.62], rElbow: [-0.1, 0.47], rWrist: [-0.12, 0.62] } })),
    side("leaning-against-wall", (b) => ({ lean: -12, props: [...b.props, { kind: "line", a: [-0.15, 0.05], b: [-0.15, 0.93] }] })),
    side("head-rest", () => ({ lean: 25, joints: { lElbow: [0.22, 0.52], lWrist: [0.21, 0.32] }, depth: { lUpperArm: 2, lForearm: 2 } })),
    // Torso (side)
    ...TORSO_TURNS({ forward: 20, over: 65, back: -15, recline: -35 }),
  ],

  kneeling: [
    legs("legs-together", both({ Knee: [-0.04, 0.24], Ankle: [-0.035, 0.255] })),
    legs("legs-apart", both({ Knee: [0.08, 0.22], Ankle: [0.085, 0.235] })),
    legs("spread-legs", both({ Knee: [0.18, 0.18], Ankle: [0.185, 0.195] })),
    legs("knees-together-feet-apart", both({ Knee: [-0.04, 0.24], Ankle: [0.08, 0.25] }, { lShin: -1 })),
    legs("knees-apart-feet-together", both({ Knee: [0.08, 0.22], Ankle: [-0.05, 0.25] }, { lShin: -1 })),
    ...upperLibrary(UPRIGHT, { pockets: true }),
    side("knee-up", () => ({ joints: { lKnee: [0.24, 0.69], lAnkle: [0.25, 0.92] } })),
    side("arm-support", () => ({ lean: 60, joints: { lElbow: [0.3, 0.68], lWrist: [0.31, 0.84], rElbow: [0.28, 0.68], rWrist: [0.29, 0.84] } })),
    side("head-on-ground", () => ({ lean: 105, joints: { lElbow: [0.22, 0.9], lWrist: [0.4, 0.92], rElbow: [0.2, 0.9], rWrist: [0.38, 0.92] } })),
    ...TORSO_TURNS({ forward: 20, over: 70, back: -15, recline: -35, bentBack: -70 }),
  ],

  lying: [
    // Seen from above: the standing legs laid down
    legs("legs-together", both({ Knee: [-0.04, 0.23], Ankle: [-0.04, 0.45] }), LYING),
    legs("legs-apart", both({ Knee: [0.06, 0.22], Ankle: [0.11, 0.44] }), LYING),
    legs("spread-legs", both({ Knee: [0.13, 0.19], Ankle: [0.25, 0.38] }), LYING),
    legs("crossed-legs", { l: { Knee: [-0.12, 0.22], Ankle: [-0.16, 0.45] }, r: { Knee: [0.02, 0.23], Ankle: [0.07, 0.45] }, depth: { lThigh: 2, lShin: 2 } }, LYING),
    legs("crossed-ankles", { l: { Knee: [-0.03, 0.23], Ankle: [-0.1, 0.45] }, r: { Knee: [0.03, 0.23], Ankle: [0.1, 0.45] }, depth: { lShin: 2 } }, LYING),
    legs("knees-together-feet-apart", both({ Knee: [-0.055, 0.23], Ankle: [0.05, 0.45] }), LYING),
    legs("knees-apart-feet-together", both({ Knee: [0.15, 0.17], Ankle: [-0.04, 0.38] }), LYING),
    // Raised toward the camera (in front), spread in a V
    legs("v-legs", both({ Knee: [0.16, 0.17], Ankle: [0.32, 0.34] }, { lThigh: 2, lShin: 2 }), LYING),
    ...upperLibrary(LYING, { pockets: true }),
    // Side view
    side("knee-up", () => ({ joints: { lKnee: [0.2, 0.66], lAnkle: [0.36, 0.85] } })),
    side("legs-up", () => ({ joints: { lKnee: [0.05, 0.61], lAnkle: [0.06, 0.38], rKnee: [0.06, 0.62], rAnkle: [0.07, 0.39] } })),
    // The plough: hips over the shoulders, legs over the head to the floor
    side("legs-over-head", () => ({
      joints: { lHip: [-0.25, 0.53], rHip: [-0.26, 0.54], spine: [-0.27, 0.69], lKnee: [-0.44, 0.5], lAnkle: [-0.62, 0.72], rKnee: [-0.45, 0.51], rAnkle: [-0.63, 0.73] },
    })),
    side("knees-up", () => ({ joints: { lKnee: [0.2, 0.66], lAnkle: [0.36, 0.85], rKnee: [0.19, 0.67], rAnkle: [0.35, 0.86] } })),
    side("knees-to-chest", () => ({ joints: { lKnee: [-0.04, 0.62], lAnkle: [0.12, 0.62], rKnee: [-0.05, 0.63], rAnkle: [0.11, 0.63] } })),
    side("pointed-toes", () => ({ feet: true, joints: { lToe: [0.55, 0.85], rToe: [0.54, 0.86] } })),
    side("reclining", () => ({ lean: 25, joints: { lElbow: [-0.24, 0.88], lWrist: [-0.1, 0.88], rElbow: [-0.25, 0.88], rWrist: [-0.11, 0.88] } })),
    side("arm-support", () => ({ lean: 45, joints: { lElbow: [-0.18, 0.75], lWrist: [-0.17, 0.89], rElbow: [-0.19, 0.75], rWrist: [-0.18, 0.89] } })),
    side("head-rest", () => ({ lean: 15, joints: { lElbow: [-0.3, 0.88], lWrist: [-0.36, 0.74] }, depth: { lUpperArm: 2, lForearm: 2 } })),
  ],

  squatting: [
    legs("legs-together", both({ Knee: [-0.01, -0.01], Ankle: [-0.02, 0.18] })),
    // The base squat already has the legs apart; norm lengths keep a thigh full length, so wider shows as level
    legs("spread-legs", both({ Knee: [0.26, 0], Ankle: [0.26, 0.2] })),
    legs("knees-together-feet-apart", both({ Knee: [-0.01, -0.01], Ankle: [0.08, 0.18] })),
    legs("knees-apart-feet-together", both({ Knee: [0.23, -0.1], Ankle: [-0.02, 0.18] })),
    ...upperLibrary(UPRIGHT),
    front("hands-on-own-knees", (b) => limbs(b, "Shoulder", both({ Elbow: [0.12, 0.14], Wrist: [0.2, 0.22] }), UPRIGHT)),
    side("tiptoes", () => ({ feet: true, joints: { lToe: [0.19, 0.92], rToe: [0.17, 0.93] } })),
    side("leaning-forward", () => ({ lean: 15 })),
    side("bent-over", () => ({ lean: 45 })),
    side("leaning-back", () => ({ lean: -25 })),
    side("slouching", () => ({ bulge: -0.04, lean: 8 })),
    side("leaning-against-wall", (b) => ({ lean: -25, props: [...b.props, { kind: "line", a: [-0.12, 0.2], b: [-0.12, 0.91] }] })),
  ],

  crouching: [
    legs("legs-together", both({ Knee: [-0.03, -0.1], Ankle: [-0.03, 0.17] })),
    legs("legs-apart", both({ Knee: [0.1, -0.12], Ankle: [0.11, 0.17] })),
    legs("spread-legs", both({ Knee: [0.23, -0.14], Ankle: [0.18, 0.16] })),
    legs("knees-together-feet-apart", both({ Knee: [-0.04, -0.1], Ankle: [0.08, 0.17] })),
    ...upperLibrary(UPRIGHT),
    front("hands-on-own-knees", (b) => limbs(b, "Shoulder", both({ Elbow: [0.04, 0.1], Wrist: [-0.01, 0.22] }, { lUpperArm: 2, lForearm: 2 }), UPRIGHT)),
    side("leaning-back", () => ({ lean: -30 })),
    side("bent-over", () => ({ lean: 25 })),
  ],

  "all-fours": [
    // From the front the legs lie behind the arms: only their spread shows
    legs("legs-together", both({ Knee: [-0.03, 0.25], Ankle: [-0.025, 0.265] })),
    legs("legs-apart", both({ Knee: [0.09, 0.24], Ankle: [0.095, 0.255] })),
    legs("spread-legs", both({ Knee: [0.2, 0.22], Ankle: [0.205, 0.235] })),
    { tag: "head-tilt", view: "front", edit: (b) => headAt(b, [0.05, -0.095], UPRIGHT) },
    side("arched-back", (b) => ({ joints: { spine: add(b.j.spine, [0, 0.05]) } })),
    side("slouching", (b) => ({ joints: { spine: add(b.j.spine, [0, -0.06]) } })),
    side("head-on-ground", () => ({
      joints: { lShoulder: [0.2, 0.72], rShoulder: [0.19, 0.73], spine: [0, 0.6], head: [0.33, 0.8], lElbow: [0.21, 0.83], lWrist: [0.38, 0.83], rElbow: [0.19, 0.83], rWrist: [0.36, 0.83] },
    })),
  ],

  "upside-down": [
    // Legs up: the standing legs turned over
    legs("legs-together", both({ Knee: [-0.04, 0.23], Ankle: [-0.04, 0.45] }), INVERTED),
    legs("legs-apart", both({ Knee: [0.06, 0.22], Ankle: [0.11, 0.44] }), INVERTED),
    legs("spread-legs", both({ Knee: [0.13, 0.19], Ankle: [0.25, 0.38] }), INVERTED),
    legs("v-legs", both({ Knee: [0.1, 0.21], Ankle: [0.2, 0.41] }), INVERTED),
    legs("split", both({ Knee: [0.22, 0.04], Ankle: [0.44, 0.06] }), INVERTED),
    legs("crossed-legs", { l: { Knee: [-0.12, 0.22], Ankle: [-0.16, 0.45] }, r: { Knee: [0.02, 0.23], Ankle: [0.07, 0.45] }, depth: { lThigh: 2, lShin: 2 } }, INVERTED),
    legs("knees-apart-feet-together", both({ Knee: [0.15, 0.17], Ankle: [-0.04, 0.38] }), INVERTED),
    side("arched-back", (b) => ({ joints: { spine: add(b.j.spine, [-0.05, 0]) } })),
    side("knee-up", () => ({ joints: { lKnee: [0.11, 0.21], lAnkle: [0, 0.2] } })),
  ],
};

/** The value's view as the Composer has it: the value's, else its facet's, else its section's (null = none) */
const VIEW_SQL = `SELECT COALESCE(t."composerView", g."composerView", c.view) AS view
  FROM tag_definition t JOIN tag_group g ON g.id = t."groupId"
  JOIN composer_section_group sg ON sg."groupId" = g.id JOIN composer_section c ON c.id = sg."sectionId"
 WHERE t.id = $1 LIMIT 1`;


// ─── Applying an edit ───────────────────────────────────────────────────────

const toFig = (f: PoseFigure, [dx, y]: V2): Pt => [(0.5 * f.aspect + dx * 0.8) / f.aspect, 0.1 + y * 0.8];
const fromFig = (f: PoseFigure, [x, y]: Pt): V2 => [(x * f.aspect - 0.5 * f.aspect) / 0.8, (y - 0.1) / 0.8];

function baseOf(f: PoseFigure): Base {
  const j = {} as Record<JointName, V2>;
  for (const [k, p] of Object.entries(f.joints)) if (p) j[k as JointName] = fromFig(f, p as Pt);
  return { j, props: (f.props ?? []).map((p) => ({ kind: p.kind, a: fromFig(f, p.a), b: fromFig(f, p.b) })) };
}

function apply_(fig: PoseFigure, e: Edit): PoseFigure {
  const b = baseOf(fig);
  let f: PoseFigure = structuredClone(fig);
  const torso: TJ = {};
  if (e.lean || e.bulge || e.widen || e.shift) {
    const hip = mid(b.j.lHip, b.j.rHip);
    const turn = (p: V2) => (e.lean ? add(hip, rot(sub(p, hip), e.lean)) : p);
    for (const k of ["lShoulder", "rShoulder", "spine", "head"] as JointName[]) torso[k] = turn(b.j[k]);
    if (e.bulge) {
      const sh = mid(torso.lShoulder as V2, torso.rShoulder as V2);
      const axis = sub(sh, hip);
      const len = Math.hypot(axis[0], axis[1]) || 1;
      // The belly side: the axis turned a quarter forward (+x for an upright body facing right)
      const n: V2 = [-axis[1] / len, axis[0] / len];
      torso.spine = add(torso.spine as V2, [n[0] * e.bulge, n[1] * e.bulge]);
    }
    if (e.widen) {
      torso.lShoulder = add(torso.lShoulder as V2, [e.widen, 0]);
      torso.rShoulder = add(torso.rShoulder as V2, [-e.widen, 0]);
    }
    if (e.shift) for (const k of ["lShoulder", "rShoulder", "spine", "head", "lHip", "rHip", "pussy", "anus"] as JointName[]) if (b.j[k]) torso[k] = add(torso[k] ?? b.j[k], e.shift);
    const before = f;
    const joints = { ...f.joints };
    for (const [k, p] of Object.entries(torso)) joints[k as JointName] = toFig(f, p as V2);
    // Arms and legs hang from the moved shoulders / hips
    f = followAnchors(before, { ...f, joints }, []);
  }
  if (e.joints && Object.keys(e.joints).length) {
    const joints = { ...f.joints };
    for (const [k, p] of Object.entries(e.joints)) joints[k as JointName] = toFig(f, p as V2);
    f = { ...f, joints };
  }
  if (e.feet) f = { ...f, details: { ...f.details, feet: true } };
  if (e.depth && Object.keys(e.depth).length) f = { ...f, depth: { ...f.depth, ...e.depth } };
  if (e.props) f = { ...f, props: e.props.map((p) => ({ kind: p.kind, a: toFig(f, p.a), b: toFig(f, p.b) })) };
  return f;
}

async function main() {
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    const tagId = async (name: string) =>
      (await db.query<{ id: string }>(`SELECT t.id FROM tag_definition t JOIN composer_section_group sg ON sg."groupId" = t."groupId" WHERE t.name = $1 LIMIT 1`, [name])).rows[0]?.id ??
      null;
    await db.query("BEGIN");
    const report: string[] = [];
    let made = 0;
    for (const [posture, specs] of Object.entries(SPECS)) {
      const postureId = await tagId(posture);
      if (!postureId) {
        report.push(`${posture}: no such Composer value — skipped`);
        continue;
      }
      const bases: Partial<Record<PoseView, { id: string; figure: PoseFigure }>> = {};
      for (const view of ["front", "side"] as PoseView[]) {
        const r = (await db.query(`SELECT id, figure FROM pose_sketch WHERE kind = 'base' AND "baseTagId" = $1 AND view = $2`, [postureId, view])).rows[0];
        const fig = r ? parsePoseFigure(r.figure) : null;
        if (r && fig) bases[view] = { id: r.id, figure: fig };
      }
      const lines: string[] = [];
      for (const spec of specs) {
        const base = bases[spec.view];
        const tag = await tagId(spec.tag);
        if (!base) {
          lines.push(`  ${spec.tag}: no ${spec.view} base sketch — run create-base-sketches first`);
          continue;
        }
        if (!tag) {
          lines.push(`  ${spec.tag}: no such Composer value — skipped`);
          continue;
        }
        const has = await db.query(`SELECT 1 FROM pose_sketch s JOIN pose_sketch_tag l ON l."sketchId" = s.id WHERE s.kind = 'variant' AND s."parentId" = $1 AND l."tagId" = $2`, [
          base.id,
          tag,
        ]);
        if (has.rowCount) {
          lines.push(`  ${spec.tag}: already drawn — left alone`);
          continue;
        }
        const view = (await db.query<{ view: string | null }>(VIEW_SQL, [tag])).rows[0]?.view ?? null;
        if (view !== spec.view) {
          lines.push(`  ${spec.tag}: drawn ${view ?? "without variants"} in the Composer, not ${spec.view} — skipped`);
          continue;
        }
        const variant = diffVariant(base.figure, apply_(base.figure, spec.edit(baseOf(base.figure))));
        const id = `psv_${base.id}_${tag}`.slice(0, 190);
        await db.query(`INSERT INTO pose_sketch (id, figure, "baseTagId", kind, view, "parentId", "updatedAt") VALUES ($1, $2, $3, 'variant', $4, $5, now())`, [
          id,
          JSON.stringify(variant),
          postureId,
          spec.view,
          base.id,
        ]);
        const primary = await db.query(`SELECT 1 FROM pose_sketch_tag WHERE "tagId" = $1 AND "isPrimary"`, [tag]);
        const last = await db.query<{ m: number | null }>(`SELECT max("sortOrder") AS m FROM pose_sketch_tag WHERE "tagId" = $1`, [tag]);
        await db.query(`INSERT INTO pose_sketch_tag ("sketchId", "tagId", "isPrimary", "sortOrder") VALUES ($1, $2, $3, $4)`, [id, tag, !primary.rowCount, (last.rows[0].m ?? -1) + 1]);
        lines.push(`  ${spec.tag} (${spec.view}): ${overriddenParts(variant).join(", ") || "the base itself"}`);
        made++;
      }
      report.push(`${posture}:`, ...lines);
    }
    console.log(`${dev ? "dev" : tenant} — ${apply ? "APPLIED" : "dry run (nothing written)"} — ${made} variants`);
    console.log(report.join("\n"));
    await db.query(apply ? "COMMIT" : "ROLLBACK");
  } catch (err) {
    await db.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await db.end();
  }
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
