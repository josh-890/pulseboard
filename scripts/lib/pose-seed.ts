/**
 * Pose seeding helpers (2026-12-06): edits worked out on a figure's joints in the starting poses'
 * space (x from the centre, y 0–1 down; front views: her left = +x; side views face right), shared
 * by the scripts that draw variants and free sketches.
 */

import { type JointName, type Level, type PoseFigure, type Prop, type Pt } from "../../src/lib/pose-figure";
import { followAnchors } from "../../src/lib/pose-variant";

export type V2 = [number, number];
export type TJ = Partial<Record<JointName, V2>>;
/** A variant's edit, worked out on the base's joints (starting-pose space) */
export type Edit = {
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
export type Base = { j: Record<JointName, V2>; props: { kind: Prop["kind"]; a: V2; b: V2 }[] };

// ─── Geometry helpers ─────────────────────────────────────────────────────────

export const add = (a: V2, b: V2): V2 => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: V2, b: V2): V2 => [a[0] - b[0], a[1] - b[1]];
export const mid = (a: V2, b: V2): V2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
export const rot = ([x, y]: V2, deg: number): V2 => {
  const t = (deg * Math.PI) / 180;
  return [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
};
export type Xf = (v: V2) => V2;
export const UPRIGHT: Xf = (v) => v;
/** Lying seen from above: the body's axis runs along x (feet right), her left is +y */
export const LYING: Xf = ([x, y]) => [y, x];
/** Upside down: the legs point up */
export const INVERTED: Xf = ([x, y]) => [x, -y];

export type Rel = { l?: Partial<Record<string, V2>>; r?: Partial<Record<string, V2>>; depth?: Record<string, Level> };
export const mirrorRel = (r: Partial<Record<string, V2>>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, [-(v as V2)[0], (v as V2)[1]]])) as Partial<Record<string, V2>>;
export const both = (l: Partial<Record<string, V2>>, depth?: Record<string, Level>): Rel => ({ l, r: mirrorRel(l), depth: depth && { ...depth, ...Object.fromEntries(Object.entries(depth).map(([k, v]) => [`r${k.slice(1)}`, v])) } });

/** A limb set relative to its anchors (Shoulder / Hip), in the standing frame, turned by xf */
export function limbs(b: Base, anchor: "Shoulder" | "Hip", rel: Rel, xf: Xf): Edit {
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
export const headAt = (b: Base, v: V2, xf: Xf): Edit => ({ joints: { head: add(mid(b.j.lShoulder, b.j.rShoulder), xf(v)) } });

export const merge = (...es: Edit[]): Edit => ({
  ...Object.assign({}, ...es),
  joints: Object.assign({}, ...es.map((e) => e.joints ?? {})),
  depth: Object.assign({}, ...es.map((e) => e.depth ?? {})),
});


// ─── Applying an edit ───────────────────────────────────────────────────────

export const toFig = (f: PoseFigure, [dx, y]: V2): Pt => [(0.5 * f.aspect + dx * 0.8) / f.aspect, 0.1 + y * 0.8];
export const fromFig = (f: PoseFigure, [x, y]: Pt): V2 => [(x * f.aspect - 0.5 * f.aspect) / 0.8, (y - 0.1) / 0.8];

export function baseOf(f: PoseFigure): Base {
  const j = {} as Record<JointName, V2>;
  for (const [k, p] of Object.entries(f.joints)) if (p) j[k as JointName] = fromFig(f, p as Pt);
  return { j, props: (f.props ?? []).map((p) => ({ kind: p.kind, a: fromFig(f, p.a), b: fromFig(f, p.b) })) };
}

export function apply_(fig: PoseFigure, e: Edit): PoseFigure {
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

