/**
 * Presentation poses (2026-12-06): the common poses of glamour, boudoir, pin-up and adult photography,
 * drawn as free sketches of the library for review — named, grouped under their Base posture, not
 * linked to any tag yet. Sources: Danbooru's posture tag group (m legs, spread eagle, top-down
 * bottom-up, presenting own body …) and glamour / boudoir posing guides. Only the posture is drawn;
 * what is shown or done belongs to Acts / Exposure. Poses that already exist as variants are not
 * repeated. A sketch already there (same id) is left alone.
 *
 *     npx tsx scripts/create-presentation-sketches.ts --dev [--apply]
 *     npx tsx scripts/create-presentation-sketches.ts xpulse [--apply]
 */

import dotenv from "dotenv";
import { Client } from "pg";
import { poseTemplate, type PoseTemplate } from "../src/lib/pose-figure";
import { apply_, baseOf, both, limbs, LYING, merge, UPRIGHT, type Base, type Edit } from "./lib/pose-seed";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const tenant = args.filter((a) => !a.startsWith("--"))[0];
if (!dev && !tenant) {
  console.error("usage: npx tsx scripts/create-presentation-sketches.ts --dev | <tenant> [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });
const url = dev ? process.env.DATABASE_URL : process.env[`TENANT_${tenant!.toUpperCase()}_DATABASE_URL`];
if (!url) {
  console.error(`no database URL for ${dev ? "dev" : tenant}`);
  process.exit(1);
}

/** `tags`: the values it illustrates (decided in review, 2026-12-06) — linked, ★ where the value has none */
/** `preset`: a Composer preset of these tags, named like the pose, showing the sketch (decided in review) */
type Pose = { slug: string; name: string; posture: string; template: PoseTemplate; edit: (b: Base) => Edit; note: string; tags?: string[]; preset?: string[] };

const FLOOR_SIT: Edit = { shift: [0, 0.27] };

/**
 * Named forms the review added (2026-12-06): poses with a name of their own (Danbooru / common use) that no
 * combination of existing values pins down. Created in the "Named forms" facet when missing; parents in order.
 */
const NEW_FORMS: { name: string; description: string; parents: string[] }[] = [
  { name: "forward-fold", description: "Standing, folded forward from the hips, legs straight, hands toward the feet or the floor.", parents: ["standing", "bent-over"] },
  { name: "spread-eagle", description: "On the back, arms and legs stretched out wide and apart (dainoji).", parents: ["lying", "on-back", "spread-legs", "spread-arms"] },
  { name: "bridge", description: "On the back, feet on the floor, hips lifted high, shoulders staying down.", parents: ["lying", "on-back", "knees-up"] },
];

const POSES: Pose[] = [
  // ── Standing ──
  {
    slug: "wall-lean-foot-on-wall",
    preset: ["standing", "leaning-against-wall", "knee-up"],
    name: "Wall lean, foot on the wall",
    posture: "standing",
    template: "standing-side",
    note: "Back against the wall, one knee bent, its foot set back on the wall",
    edit: () => ({
      lean: -8,
      joints: { lKnee: [0.13, 0.63], lAnkle: [-0.1, 0.72] },
      props: [{ kind: "line", a: [-0.13, -0.02], b: [-0.13, 1] }],
    }),
  },
  {
    slug: "hands-on-wall-hips-back",
    preset: ["standing", "leaning-forward", "arched-back"],
    name: "Hands on the wall, hips back",
    posture: "standing",
    template: "standing-side",
    note: "Facing a wall, leaning in on straight arms, hips pushed back, back arched",
    edit: () => ({
      lean: 55,
      bulge: 0.04,
      joints: { lElbow: [0.36, 0.32], lWrist: [0.45, 0.28], rElbow: [0.34, 0.33], rWrist: [0.43, 0.29], lKnee: [-0.01, 0.75], lAnkle: [-0.07, 0.97], rKnee: [-0.03, 0.75], rAnkle: [-0.09, 0.97] },
      props: [{ kind: "line", a: [0.47, -0.02], b: [0.47, 1] }],
    }),
  },
  {
    slug: "bent-over-hands-on-knees",
    preset: ["standing", "bent-over", "hands-on-own-knees"],
    name: "Bent over, hands on the knees",
    posture: "standing",
    template: "standing-side",
    note: "Upper body bent forward, hands resting on the knees, head up",
    edit: () => ({ lean: 70, joints: { head: [0.44, 0.3], lElbow: [0.2, 0.6], lWrist: [0.06, 0.72], rElbow: [0.18, 0.6], rWrist: [0.04, 0.72] } }),
  },
  {
    slug: "forward-fold",
    tags: ["forward-fold"],
    name: "Forward fold, hands to the feet",
    posture: "standing",
    template: "standing-side",
    note: "Folded forward from the hips, legs straight, hands hanging to the feet",
    // The torso hangs almost straight down before the legs, the head near the shins, the arms to the floor
    edit: () => ({
      lean: 150,
      joints: { head: [0.17, 0.93], lElbow: [0.2, 0.9], lWrist: [0.26, 0.99], rElbow: [0.18, 0.9], rWrist: [0.24, 0.99] },
      props: [{ kind: "line", a: [-0.3, 1.02], b: [0.4, 1.02] }],
    }),
  },
  {
    slug: "foot-up-on-a-step",
    preset: ["standing", "knee-up"],
    name: "One foot up on a step",
    posture: "standing",
    template: "standing-side",
    note: "One knee raised, its foot on a block in front",
    edit: () => ({ joints: { lKnee: [0.2, 0.58], lAnkle: [0.22, 0.75] }, props: [{ kind: "block", a: [0.12, 0.77], b: [0.42, 1] }] }),
  },
  {
    slug: "legs-apart-hands-behind-head",
    preset: ["standing", "legs-apart", "arms-behind-head"],
    name: "Legs apart, hands behind the head",
    posture: "standing",
    template: "standing-front",
    note: "Facing the camera, feet apart, elbows up, hands behind the head",
    edit: (b) =>
      merge(
        limbs(b, "Shoulder", both({ Elbow: [0.15, -0.14], Wrist: [-0.05, -0.18] }, { lForearm: -1 }), UPRIGHT),
        limbs(b, "Hip", both({ Knee: [0.06, 0.22], Ankle: [0.11, 0.44] }), UPRIGHT),
      ),
  },
  {
    slug: "s-curve-hand-on-hip",
    preset: ["standing", "contrapposto", "hand-on-hip"],
    name: "S-curve, hand on the hip",
    posture: "standing",
    template: "standing-front",
    note: "Weight on one leg, hip out, hand on that hip, the other knee bent in",
    edit: (b) =>
      merge(
        { joints: { lShoulder: [0.1, 0.19], rShoulder: [-0.1, 0.21], lHip: [0.08, 0.535], rHip: [-0.06, 0.505] } },
        { joints: { lKnee: [0.04, 0.76], lAnkle: [0.01, 0.97], rKnee: [-0.05, 0.75], rAnkle: [-0.03, 0.97] } },
        limbs(b, "Shoulder", { r: { Elbow: [-0.14, 0.16], Wrist: [0.01, 0.3] } }, UPRIGHT),
      ),
  },

  // ── Sitting ──
  {
    slug: "floor-sit-knees-apart",
    preset: ["sitting", "on-floor", "knees-up", "knees-apart-feet-together", "arm-support"],
    name: "Floor sit, knees up and apart, leaning back on the hands",
    posture: "sitting",
    template: "sitting-front",
    note: "On the floor, knees raised and falling out, feet near the hips, hands on the floor behind",
    // The hips on the floor line, the knees low and wide, the feet in front close together, the hands behind
    edit: () => ({
      ...FLOOR_SIT,
      joints: { lKnee: [0.24, 0.7], lAnkle: [0.19, 0.95], rKnee: [-0.24, 0.7], rAnkle: [-0.19, 0.95], lElbow: [0.17, 0.74], lWrist: [0.24, 0.92], rElbow: [-0.17, 0.74], rWrist: [-0.24, 0.92] },
      depth: { lThigh: 2, rThigh: 2, lShin: 2, rShin: 2, lUpperArm: -1, lForearm: -1, rUpperArm: -1, rForearm: -1 },
      props: [{ kind: "line", a: [-0.5, 0.97], b: [0.5, 0.97] }],
    }),
  },
  {
    slug: "edge-of-seat-legs-spread",
    preset: ["sitting", "spread-legs", "arm-support"],
    name: "Edge of the seat, legs spread, hands on the seat",
    posture: "sitting",
    template: "sitting-front",
    note: "Sitting forward on a seat, thighs open to the sides, hands beside the hips",
    edit: (b) =>
      merge(
        limbs(b, "Hip", both({ Knee: [0.18, -0.03], Ankle: [0.23, 0.25] }), UPRIGHT),
        limbs(b, "Shoulder", both({ Elbow: [0.06, 0.16], Wrist: [0.07, 0.31] }), UPRIGHT),
      ),
  },
  {
    slug: "reclining-on-elbows",
    preset: ["sitting", "reclining", "knees-up"],
    name: "Reclining on the elbows, knees bent",
    posture: "sitting",
    template: "sitting-side",
    note: "On the floor, leaning far back onto the forearms, knees up",
    edit: () => ({
      ...FLOOR_SIT,
      lean: -60,
      joints: { lElbow: [-0.2, 0.92], lWrist: [-0.04, 0.92], rElbow: [-0.21, 0.92], rWrist: [-0.05, 0.92], lKnee: [0.18, 0.72], lAnkle: [0.32, 0.92], rKnee: [0.16, 0.73], rAnkle: [0.3, 0.92] },
      props: [{ kind: "line", a: [-0.5, 0.95], b: [0.5, 0.95] }],
    }),
  },
  {
    slug: "mermaid-sit",
    tags: ["yokozuwari"],
    name: "Mermaid sit — legs to one side, on one hand",
    posture: "sitting",
    template: "sitting-front",
    note: "On the floor, both legs folded to one side, leaning on the opposite hand",
    edit: () => ({
      ...FLOOR_SIT,
      joints: { lKnee: [0.2, 0.87], lAnkle: [0.38, 0.93], rKnee: [0.12, 0.9], rAnkle: [0.3, 0.94], rElbow: [-0.16, 0.73], rWrist: [-0.22, 0.91] },
      depth: { rThigh: -1, rShin: -1 },
      props: [{ kind: "line", a: [-0.5, 0.96], b: [0.55, 0.96] }],
    }),
  },
  {
    slug: "hugging-knees",
    tags: ["hugging-own-legs"],
    name: "Hugging the knees",
    posture: "sitting",
    template: "sitting-side",
    note: "On the floor, knees drawn to the chest, arms around the shins",
    edit: () => ({
      ...FLOOR_SIT,
      lean: 10,
      joints: { lKnee: [0.13, 0.66], lAnkle: [0.17, 0.92], rKnee: [0.11, 0.67], rAnkle: [0.15, 0.92], lElbow: [0.16, 0.8], lWrist: [0.2, 0.74], rElbow: [0.14, 0.8], rWrist: [0.18, 0.75] },
      props: [{ kind: "line", a: [-0.4, 0.95], b: [0.45, 0.95] }],
    }),
  },

  // ── Kneeling ──
  {
    slug: "kneeling-knees-wide-hands-behind-head",
    preset: ["kneeling", "legs-apart", "arms-behind-head"],
    name: "Kneeling upright, knees wide, hands behind the head",
    posture: "kneeling",
    template: "kneeling-front",
    note: "Kneeling tall, knees apart, elbows up",
    edit: (b) =>
      merge(
        limbs(b, "Shoulder", both({ Elbow: [0.15, -0.14], Wrist: [-0.05, -0.18] }, { lForearm: -1 }), UPRIGHT),
        limbs(b, "Hip", both({ Knee: [0.12, 0.21], Ankle: [0.125, 0.225] }), UPRIGHT),
      ),
  },
  {
    slug: "sitting-back-on-heels-knees-wide",
    preset: ["seiza", "knees-apart-feet-together"],
    name: "Sitting back on the heels, knees wide",
    posture: "kneeling",
    template: "kneeling-front",
    note: "Kneeling, seat lowered onto the heels, thighs open, hands on the thighs",
    edit: () =>
      merge(
        { shift: [0, 0.16] },
        { joints: { lKnee: [0.24, 0.9], lAnkle: [0.09, 0.93], rKnee: [-0.24, 0.9], rAnkle: [-0.09, 0.93] }, depth: { lShin: -1, rShin: -1 } },
        { joints: { lElbow: [0.13, 0.67], lWrist: [0.15, 0.82], rElbow: [-0.13, 0.67], rWrist: [-0.15, 0.82] }, depth: { lForearm: 2, rForearm: 2 } },
      ),
  },
  {
    slug: "kneeling-backbend-hands-on-heels",
    preset: ["kneeling", "bent-back"],
    name: "Kneeling backbend, hands on the heels",
    posture: "kneeling",
    template: "kneeling-side",
    note: "Kneeling tall, hips forward, leaning back, hands reaching the heels, head back",
    edit: () => ({ lean: -45, joints: { lElbow: [-0.18, 0.66], lWrist: [-0.2, 0.86], rElbow: [-0.2, 0.66], rWrist: [-0.22, 0.86] } }),
  },

  // ── All fours / face down ──
  {
    slug: "face-down-hips-up",
    tags: ["top-down-bottom-up"],
    name: "Face down, hips up (top-down bottom-up)",
    posture: "all-fours",
    template: "all-fours-side",
    note: "Knees under the hips, chest and head down on the floor, arms stretched forward",
    edit: () => ({
      joints: {
        lShoulder: [0.2, 0.78], rShoulder: [0.19, 0.79], spine: [0.0, 0.62], head: [0.33, 0.8],
        // Forearms on the floor beside the head — the figure stays compact and fills its tile
        lElbow: [0.3, 0.84], lWrist: [0.42, 0.84], rElbow: [0.28, 0.84], rWrist: [0.4, 0.84],
      },
    }),
  },

  // ── Lying ──
  {
    slug: "spread-eagle",
    tags: ["spread-eagle"],
    name: "Spread eagle",
    posture: "lying",
    template: "lying-front",
    note: "On the back, arms and legs stretched out and apart (dainoji)",
    edit: (b) =>
      merge(
        limbs(b, "Shoulder", both({ Elbow: [0.13, -0.1], Wrist: [0.26, -0.2] }), LYING),
        limbs(b, "Hip", both({ Knee: [0.13, 0.19], Ankle: [0.25, 0.38] }), LYING),
      ),
  },
  {
    slug: "m-legs-on-back",
    tags: ["m-legs"],
    name: "M legs on the back",
    posture: "lying",
    template: "lying-front",
    note: "On the back, knees bent and falling out to the sides, feet near the hips",
    edit: (b) => limbs(b, "Hip", both({ Knee: [0.2, 0.12], Ankle: [0.08, 0.22] }, { lThigh: 2, lShin: 2 }), LYING),
  },
  {
    slug: "on-back-holding-legs-back",
    preset: ["lying", "on-back", "knees-to-chest", "holding-own-legs-back"],
    name: "On the back, knees to the chest, holding the legs",
    posture: "lying",
    template: "lying-side",
    note: "On the back, thighs pulled to the chest, hands behind the knees",
    edit: () => ({
      joints: { lKnee: [-0.06, 0.62], lAnkle: [0.12, 0.54], rKnee: [-0.05, 0.63], rAnkle: [0.13, 0.55], lElbow: [-0.2, 0.74], lWrist: [-0.07, 0.65], rElbow: [-0.21, 0.75], rWrist: [-0.08, 0.66] },
    }),
  },
  {
    slug: "on-stomach-feet-up",
    preset: ["lying", "on-stomach", "legs-up"],
    name: "On the stomach, propped on the elbows, feet up",
    posture: "lying",
    template: "lying-side",
    note: "Lying face down, upper body raised on the forearms, knees bent, feet in the air",
    edit: () => ({
      lean: 22,
      joints: { lElbow: [-0.26, 0.88], lWrist: [-0.42, 0.88], rElbow: [-0.27, 0.88], rWrist: [-0.43, 0.88], lKnee: [0.26, 0.84], lAnkle: [0.3, 0.62], rKnee: [0.26, 0.85], rAnkle: [0.38, 0.66] },
    }),
  },
  {
    slug: "side-lying-top-leg-raised",
    preset: ["lying", "on-side", "leg-up"],
    name: "Lying on the side, top leg raised",
    posture: "lying",
    template: "lying-front",
    note: "On the side facing the camera, the upper leg lifted high",
    edit: (b) => limbs(b, "Hip", { r: { Knee: [-0.2, 0.12], Ankle: [-0.4, 0.22] } }, LYING),
  },
  {
    slug: "bridge-hips-raised",
    tags: ["bridge"],
    name: "Bridge — hips raised",
    posture: "lying",
    template: "lying-side",
    note: "On the back, feet on the floor, hips lifted, shoulders down",
    edit: () => ({
      joints: { lHip: [0.03, 0.66], rHip: [0.03, 0.67], spine: [-0.13, 0.74], lKnee: [0.22, 0.62], lAnkle: [0.25, 0.85], rKnee: [0.21, 0.63], rAnkle: [0.24, 0.86] },
    }),
  },

  // ── Squatting ──
  {
    slug: "deep-squat-hands-between-feet",
    preset: ["squatting", "spread-legs", "hands-on-ground"],
    name: "Deep squat, knees wide, hands between the feet",
    posture: "squatting",
    template: "squatting-front",
    note: "Low squat, knees far apart, hands down on the floor between the feet",
    edit: (b) =>
      merge(
        limbs(b, "Hip", both({ Knee: [0.26, 0], Ankle: [0.26, 0.2] }), UPRIGHT),
        limbs(b, "Shoulder", both({ Elbow: [-0.02, 0.16], Wrist: [-0.05, 0.31] }, { lForearm: 2 }), UPRIGHT),
      ),
  },
];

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
    const forms = (await db.query<{ id: string }>(`SELECT id FROM tag_group WHERE name = 'Named forms' LIMIT 1`)).rows[0]?.id;
    for (const f of NEW_FORMS) {
      if (await tagId(f.name)) continue;
      if (!forms) {
        report.push(`  ${f.name}: no "Named forms" facet — not created`);
        continue;
      }
      const parents: string[] = [];
      for (const n of f.parents) {
        const t = await tagId(n);
        if (t) parents.push(t);
        else report.push(`  ${f.name}: parent ${n} missing — left out`);
      }
      const id = `tag_nf_${f.name}`;
      const order = await db.query<{ m: number | null }>(`SELECT max("sortOrder") AS m FROM tag_definition WHERE "groupId" = $1`, [forms]);
      await db.query(`INSERT INTO tag_definition (id, "groupId", name, slug, "nameNorm", description, "parentId", "sortOrder") VALUES ($1, $2, $3, $3, $3, $4, $5, $6)`, [
        id,
        forms,
        f.name,
        f.description,
        parents[0] ?? null,
        (order.rows[0].m ?? 0) + 1,
      ]);
      for (const [i, pid] of parents.slice(1).entries())
        await db.query(`INSERT INTO tag_extra_parent ("tagId", "parentId", "sortOrder") VALUES ($1, $2, $3)`, [id, pid, i]);
      report.push(`  new named form ${f.name} (${f.parents.join(" + ")})`);
    }
    for (const p of POSES) {
      const id = `psp_${p.slug}`;
      const links = async () => {
        for (const name of p.tags ?? []) {
          const tag = await tagId(name);
          if (!tag) {
            report.push(`    ${name}: no such Composer value — not linked`);
            continue;
          }
          if ((await db.query(`SELECT 1 FROM pose_sketch_tag WHERE "sketchId" = $1 AND "tagId" = $2`, [id, tag])).rowCount) continue;
          const primary = await db.query(`SELECT 1 FROM pose_sketch_tag WHERE "tagId" = $1 AND "isPrimary"`, [tag]);
          const last = await db.query<{ m: number | null }>(`SELECT max("sortOrder") AS m FROM pose_sketch_tag WHERE "tagId" = $1`, [tag]);
          await db.query(`INSERT INTO pose_sketch_tag ("sketchId", "tagId", "isPrimary", "sortOrder") VALUES ($1, $2, $3, $4)`, [id, tag, !primary.rowCount, (last.rows[0].m ?? -1) + 1]);
          report.push(`    → linked to ${name}${primary.rowCount ? "" : " (★)"}`);
        }
      };
      const preset = async () => {
        if (!p.preset) return;
        const ids: string[] = [];
        for (const name of p.preset) {
          const t = await tagId(name);
          if (t) ids.push(t);
          else report.push(`    preset: ${name} — no such Composer value, left out`);
        }
        const had = (await db.query<{ id: string; sketchId: string | null }>(`SELECT id, "sketchId" FROM composer_preset WHERE name = $1`, [p.name])).rows[0];
        if (had) {
          if (!had.sketchId) {
            await db.query(`UPDATE composer_preset SET "sketchId" = $1 WHERE id = $2`, [id, had.id]);
            report.push(`    → preset “${p.name}” existed — it shows the sketch now`);
          }
          return;
        }
        const order = await db.query<{ m: number | null }>(`SELECT max("sortOrder") AS m FROM composer_preset`);
        await db.query(`INSERT INTO composer_preset (id, name, adds, removes, "sortOrder", "sketchId") VALUES ($1, $2, $3, '{}', $4, $5)`, [
          `cpp_${p.slug}`,
          p.name,
          ids,
          (order.rows[0].m ?? 0) + 1,
          id,
        ]);
        report.push(`    → preset “${p.name}”: ${p.preset.join(" + ")}`);
      };
      if ((await db.query(`SELECT 1 FROM pose_sketch WHERE id = $1`, [id])).rowCount) {
        report.push(`  ${p.name}: already there — left alone`);
        await links();
        await preset();
        continue;
      }
      const base = poseTemplate(p.template, 1);
      const figure = apply_(base, p.edit(baseOf(base)));
      await db.query(`INSERT INTO pose_sketch (id, name, note, figure, "baseTagId", kind, "updatedAt") VALUES ($1, $2, $3, $4, $5, 'free', now())`, [
        id,
        p.name,
        p.note,
        JSON.stringify(figure),
        await tagId(p.posture),
      ]);
      report.push(`  ${p.posture} · ${p.name}`);
      await links();
      await preset();
      made++;
    }
    console.log(`${dev ? "dev" : tenant} — ${apply ? "APPLIED" : "dry run (nothing written)"} — ${made} sketches`);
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
