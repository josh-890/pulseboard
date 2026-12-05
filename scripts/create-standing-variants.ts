/**
 * Pose sketch sets (2026-12-06): the variants of standing, derived from its base sketches
 * (scripts/create-base-sketches.ts). Each value moves only what it changes — joints given in the
 * starting poses' space (x from the centre, y 0–1 down; her left = +x on the front view, the side
 * view faces right). A torso change carries head and arms (followAnchors); a variant already drawn
 * for a value is left alone. "split" (on the ground) is dismissed for standing.
 *
 *     npx tsx scripts/create-standing-variants.ts --dev [--apply]
 *     npx tsx scripts/create-standing-variants.ts xpulse [--apply]     # after a backup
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
  console.error("usage: npx tsx scripts/create-standing-variants.ts --dev | <tenant> [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });
const url = dev ? process.env.DATABASE_URL : process.env[`TENANT_${tenant!.toUpperCase()}_DATABASE_URL`];
if (!url) {
  console.error(`no database URL for ${dev ? "dev" : tenant}`);
  process.exit(1);
}

type J = Partial<Record<JointName, [number, number]>>;
type Spec = {
  tag: string;
  view: PoseView;
  /** Torso joints first — head and arms follow them */
  torso?: J;
  joints?: J;
  depth?: Record<string, Level>;
  props?: { kind: Prop["kind"]; a: [number, number]; b: [number, number] }[];
  feet?: boolean;
};

const mirror = (j: J): J =>
  Object.fromEntries(
    Object.entries(j).map(([k, [x, y]]) => [k.startsWith("l") ? `r${k.slice(1)}` : k.startsWith("r") ? `l${k.slice(1)}` : k, [-x, y]]),
  ) as J;
const both = (j: J): J => ({ ...j, ...mirror(j) });
const depthBoth = (d: Record<string, Level>) => ({ ...d, ...Object.fromEntries(Object.entries(d).map(([k, v]) => [`r${k.slice(1)}`, v])) });

const F: PoseView = "front";
const S: PoseView = "side";

const SPECS: Spec[] = [
  // ── Legs (front) ──
  { tag: "legs-together", view: F, joints: both({ lKnee: [0.03, 0.75], lAnkle: [0.03, 0.97] }) },
  { tag: "legs-apart", view: F, joints: both({ lKnee: [0.13, 0.74], lAnkle: [0.18, 0.96] }) },
  { tag: "spread-legs", view: F, joints: both({ lKnee: [0.2, 0.71], lAnkle: [0.32, 0.9] }) },
  { tag: "crossed-legs", view: F, joints: { lKnee: [-0.05, 0.74], lAnkle: [-0.1, 0.97], rKnee: [-0.05, 0.75], rAnkle: [0, 0.97] }, depth: { lThigh: 2, lShin: 2 } },
  { tag: "crossed-ankles", view: F, joints: { lKnee: [0.04, 0.75], lAnkle: [-0.03, 0.97], rKnee: [-0.04, 0.75], rAnkle: [0.03, 0.97] }, depth: { lShin: 2 } },
  { tag: "leg-up", view: F, joints: { lKnee: [0.29, 0.5], lAnkle: [0.51, 0.48] } },
  { tag: "standing-on-one-leg", view: F, joints: { lKnee: [0.14, 0.7], lAnkle: [-0.02, 0.69], rKnee: [-0.05, 0.75], rAnkle: [-0.03, 0.97] }, depth: { lShin: -1 } },
  { tag: "standing-split", view: F, joints: { lKnee: [0.12, 0.3], lAnkle: [0.14, 0.08], rKnee: [-0.04, 0.75], rAnkle: [-0.02, 0.97] } },
  // Knees and Feet are drawn from the side (2026-12-06); the left / right ones stay front
  { tag: "knees-together-feet-apart", view: F, joints: both({ lKnee: [0.015, 0.75], lAnkle: [0.12, 0.97] }) },
  { tag: "knees-apart-feet-together", view: F, joints: both({ lKnee: [0.16, 0.73], lAnkle: [0.03, 0.97] }) },
  { tag: "pigeon-toed", view: F, feet: true, joints: both({ lKnee: [0.06, 0.75], lAnkle: [0.08, 0.97], lToe: [0.03, 1] }) },
  // ── Arms (front) ──
  { tag: "arms-up", view: F, joints: both({ lElbow: [0.14, 0.04], lWrist: [0.16, -0.12] }) },
  { tag: "arm-up", view: F, joints: { lElbow: [0.14, 0.04], lWrist: [0.16, -0.12] } },
  { tag: "arms-behind-head", view: F, joints: both({ lElbow: [0.25, 0.06], lWrist: [0.05, 0.02] }), depth: depthBoth({ lForearm: -1 }) },
  { tag: "arms-behind-back", view: F, joints: both({ lElbow: [0.12, 0.36], lWrist: [0.04, 0.5] }), depth: depthBoth({ lForearm: -1 }) },
  { tag: "arms-at-sides", view: F, joints: both({ lElbow: [0.115, 0.36], lWrist: [0.12, 0.5] }) },
  { tag: "spread-arms", view: F, joints: both({ lElbow: [0.26, 0.2], lWrist: [0.4, 0.2] }) },
  { tag: "reaching", view: F, joints: { lElbow: [0.2, 0.08], lWrist: [0.28, -0.03] } },
  {
    tag: "crossed-arms",
    view: F,
    joints: { lElbow: [0.15, 0.33], lWrist: [-0.1, 0.3], rElbow: [-0.15, 0.33], rWrist: [0.1, 0.32] },
    depth: { lForearm: 2, rForearm: 1 },
  },
  // ── Hands (front) ──
  { tag: "hand-on-hip", view: F, joints: { lElbow: [0.24, 0.36], lWrist: [0.09, 0.5] } },
  { tag: "hands-on-hips", view: F, joints: both({ lElbow: [0.24, 0.36], lWrist: [0.09, 0.5] }) },
  { tag: "hand-in-pocket", view: F, joints: { lElbow: [0.15, 0.37], lWrist: [0.07, 0.53] }, depth: { lForearm: 2 } },
  { tag: "hands-in-pockets", view: F, joints: both({ lElbow: [0.15, 0.37], lWrist: [0.07, 0.53] }), depth: depthBoth({ lForearm: 2 }) },
  // The upper arm points at the camera (traced short, kept short), the forearm up to the face
  { tag: "hand-on-own-chin", view: F, joints: { lElbow: [0.105, 0.215], lWrist: [0.02, 0.12] }, depth: { lUpperArm: 2, lForearm: 2 } },
  { tag: "hand-on-own-face", view: F, joints: { lElbow: [0.105, 0.215], lWrist: [0.05, 0.07] }, depth: { lUpperArm: 2, lForearm: 2 } },
  { tag: "hand-in-own-hair", view: F, joints: { lElbow: [0.2, 0.06], lWrist: [0.06, -0.02] } },
  { tag: "hand-on-own-chest", view: F, joints: { lElbow: [0.13, 0.35], lWrist: [0.02, 0.27] }, depth: { lForearm: 2 } },
  { tag: "hands-on-own-thighs", view: F, joints: both({ lElbow: [0.1, 0.36], lWrist: [0.07, 0.5] }), depth: depthBoth({ lForearm: 2 }) },
  { tag: "hand-between-legs", view: F, joints: { lElbow: [0.09, 0.36], lWrist: [0, 0.55] }, depth: { lForearm: 2 } },
  { tag: "own-hands-together", view: F, joints: both({ lElbow: [0.11, 0.36], lWrist: [0.005, 0.47] }), depth: depthBoth({ lForearm: 2 }) },
  { tag: "covering-breasts", view: F, joints: { lElbow: [0.13, 0.36], lWrist: [-0.1, 0.27] }, depth: { lForearm: 2 } },
  { tag: "covering-crotch", view: F, joints: { lElbow: [0.1, 0.37], lWrist: [0.02, 0.5], rElbow: [-0.1, 0.37], rWrist: [-0.02, 0.5] }, depth: depthBoth({ lForearm: 2 }) },
  {
    tag: "holding-own-leg",
    view: F,
    joints: { lKnee: [0.12, 0.3], lAnkle: [0.14, 0.08], rKnee: [-0.04, 0.75], rAnkle: [-0.02, 0.97], lElbow: [0.2, 0.08], lWrist: [0.14, 0.1] },
    depth: { lForearm: 2 },
  },
  { tag: "contrapposto", view: F, torso: { lShoulder: [0.1, 0.19], rShoulder: [-0.1, 0.21], lHip: [0.07, 0.535], rHip: [-0.07, 0.505] }, joints: { lKnee: [0.05, 0.76], lAnkle: [0.02, 0.97], rKnee: [-0.06, 0.75], rAnkle: [-0.04, 0.97] } },
  // ── Knees and Feet (side; facing right) ──
  { tag: "knee-up", view: S, joints: { lKnee: [0.24, 0.5], lAnkle: [0.24, 0.72] } },
  { tag: "tiptoes", view: S, feet: true, joints: { lToe: [0.05, 1.04], rToe: [0.03, 1.04] }, props: [{ kind: "line", a: [-0.3, 1.07], b: [0.3, 1.07] }] },
  {
    tag: "pointed-toes",
    view: S,
    feet: true,
    joints: { lKnee: [0.08, 0.74], lAnkle: [0.15, 0.95], lToe: [0.2, 1.03], rToe: [0.08, 0.98] },
    props: [{ kind: "line", a: [-0.3, 1.04], b: [0.35, 1.04] }],
  },
  // ── Head (front) ──
  { tag: "head-tilt", view: F, joints: { head: [0.05, 0.065] } },
  // ── Torso (side; facing right) ──
  { tag: "upright", view: S, torso: { lShoulder: [0.01, 0.2], rShoulder: [-0.01, 0.2], spine: [0, 0.36] } },
  { tag: "leaning-forward", view: S, torso: { lShoulder: [0.12, 0.22], rShoulder: [0.1, 0.22], spine: [0.055, 0.37] } },
  { tag: "bent-over", view: S, torso: { lShoulder: [0.31, 0.46], rShoulder: [0.3, 0.47], spine: [0.16, 0.49] }, joints: { head: [0.45, 0.42] } },
  { tag: "leaning-back", view: S, torso: { lShoulder: [-0.07, 0.21], rShoulder: [-0.09, 0.21], spine: [-0.04, 0.365] } },
  // The mid-back forward: the torso bows to the belly side, the back hollow
  { tag: "arched-back", view: S, torso: { lShoulder: [0.01, 0.2], rShoulder: [-0.01, 0.2], spine: [0.05, 0.37] } },
  { tag: "bent-back", view: S, torso: { lShoulder: [-0.25, 0.3], rShoulder: [-0.26, 0.31], spine: [-0.12, 0.38] }, joints: { head: [-0.36, 0.38] } },
  { tag: "slouching", view: S, torso: { lShoulder: [0.05, 0.23], rShoulder: [0.03, 0.23], spine: [-0.03, 0.37] }, joints: { head: [0.1, 0.1] } },
  { tag: "twisted-torso", view: S, torso: { lShoulder: [0.09, 0.2], rShoulder: [-0.09, 0.2] } },
  // ── Rest point (side) ──
  {
    tag: "leaning-against-wall",
    view: S,
    torso: { lShoulder: [-0.07, 0.21], rShoulder: [-0.09, 0.21], spine: [-0.06, 0.37], lHip: [-0.02, 0.52], rHip: [-0.04, 0.52] },
    joints: { lKnee: [0.03, 0.75], lAnkle: [0.09, 0.97], rKnee: [0.01, 0.75], rAnkle: [0.07, 0.97] },
    props: [{ kind: "line", a: [-0.17, -0.02], b: [-0.17, 1] }],
  },
  {
    tag: "arm-support",
    view: S,
    torso: { lShoulder: [0.22, 0.3], rShoulder: [0.2, 0.31], spine: [0.11, 0.41] },
    joints: { head: [0.34, 0.2], lElbow: [0.24, 0.45], lWrist: [0.27, 0.59], rElbow: [0.22, 0.45], rWrist: [0.25, 0.59] },
    props: [{ kind: "block", a: [0.18, 0.61], b: [0.5, 0.97] }],
  },
];

const DISMISS = ["split"];

/** The value's view as the Composer has it: the value's, else its facet's, else its section's (null = none) */
const VIEW_SQL = `SELECT COALESCE(t."composerView", g."composerView", c.view) AS view
  FROM tag_definition t JOIN tag_group g ON g.id = t."groupId"
  JOIN composer_section_group sg ON sg."groupId" = g.id JOIN composer_section c ON c.id = sg."sectionId"
 WHERE t.id = $1 LIMIT 1`;


/** Starting-pose space → the figure (poseTemplate: 0.8 high from 0.1, centred) */
const at = (fig: PoseFigure, [dx, y]: [number, number]): Pt => [(0.5 * fig.aspect + dx * 0.8) / fig.aspect, 0.1 + y * 0.8];

function edit(base: PoseFigure, spec: Spec): PoseFigure {
  let f: PoseFigure = structuredClone(base);
  if (spec.torso) {
    const before = f;
    const joints = { ...f.joints };
    for (const [k, p] of Object.entries(spec.torso)) joints[k as JointName] = at(f, p as [number, number]);
    f = followAnchors(before, { ...f, joints }, []);
  }
  if (spec.feet) f = { ...f, details: { ...f.details, feet: true } };
  if (spec.joints) {
    const joints = { ...f.joints };
    for (const [k, p] of Object.entries(spec.joints)) joints[k as JointName] = at(f, p as [number, number]);
    f = { ...f, joints };
  }
  if (spec.depth) f = { ...f, depth: { ...f.depth, ...spec.depth } };
  if (spec.props) f = { ...f, props: spec.props.map((p) => ({ kind: p.kind, a: at(f, p.a), b: at(f, p.b) })) };
  return f;
}

async function main() {
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    const tagId = async (name: string) =>
      (
        await db.query<{ id: string }>(
          `SELECT t.id FROM tag_definition t JOIN composer_section_group sg ON sg."groupId" = t."groupId" WHERE t.name = $1 LIMIT 1`,
          [name],
        )
      ).rows[0]?.id ?? null;
    const standing = await tagId("standing");
    if (!standing) throw new Error("No standing value in the Composer");
    const bases: Partial<Record<PoseView, { id: string; figure: PoseFigure }>> = {};
    for (const view of ["front", "side"] as PoseView[]) {
      const r = (await db.query(`SELECT id, figure FROM pose_sketch WHERE kind = 'base' AND "baseTagId" = $1 AND view = $2`, [standing, view])).rows[0];
      const fig = r ? parsePoseFigure(r.figure) : null;
      if (r && fig) bases[view] = { id: r.id, figure: fig };
    }
    await db.query("BEGIN");
    const report: string[] = [];
    for (const spec of SPECS) {
      const base = bases[spec.view];
      const tag = await tagId(spec.tag);
      if (!base) {
        report.push(`  ${spec.tag}: no ${spec.view} base sketch for standing — run create-base-sketches first`);
        continue;
      }
      if (!tag) {
        report.push(`  ${spec.tag}: no such Composer value — skipped`);
        continue;
      }
      const has = await db.query(
        `SELECT 1 FROM pose_sketch s JOIN pose_sketch_tag l ON l."sketchId" = s.id WHERE s.kind = 'variant' AND s."parentId" = $1 AND l."tagId" = $2`,
        [base.id, tag],
      );
      if (has.rowCount) {
        report.push(`  ${spec.tag}: already drawn — left alone`);
        continue;
      }
      const view = (await db.query<{ view: string | null }>(VIEW_SQL, [tag])).rows[0]?.view ?? null;
      if (view !== spec.view) {
        report.push(`  ${spec.tag}: drawn ${view ?? "without variants"} in the Composer, not ${spec.view} — skipped`);
        continue;
      }
      const variant = diffVariant(base.figure, edit(base.figure, spec));
      const id = `psv_${base.id}_${tag}`.slice(0, 190);
      await db.query(`INSERT INTO pose_sketch (id, figure, "baseTagId", kind, view, "parentId", "updatedAt") VALUES ($1, $2, $3, 'variant', $4, $5, now())`, [
        id,
        JSON.stringify(variant),
        standing,
        spec.view,
        base.id,
      ]);
      const primary = await db.query(`SELECT 1 FROM pose_sketch_tag WHERE "tagId" = $1 AND "isPrimary"`, [tag]);
      const last = await db.query<{ m: number | null }>(`SELECT max("sortOrder") AS m FROM pose_sketch_tag WHERE "tagId" = $1`, [tag]);
      await db.query(`INSERT INTO pose_sketch_tag ("sketchId", "tagId", "isPrimary", "sortOrder") VALUES ($1, $2, $3, $4)`, [id, tag, !primary.rowCount, (last.rows[0].m ?? -1) + 1]);
      report.push(`  ${spec.tag} (${spec.view}): parts ${overriddenParts(variant).join(", ") || "none — the base itself"}${primary.rowCount ? "" : " · ★"}`);
    }
    for (const name of DISMISS) {
      const tag = await tagId(name);
      if (!tag) continue;
      await db.query(`INSERT INTO pose_sketch_dismissal ("baseTagId", "tagId") VALUES ($1, $2) ON CONFLICT DO NOTHING`, [standing, tag]);
      report.push(`  ${name}: doesn't fit standing — placeholder hidden`);
    }
    console.log(`${dev ? "dev" : tenant} — ${apply ? "APPLIED" : "dry run (nothing written)"}`);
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
