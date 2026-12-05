/**
 * Pose sketch sets (2026-12-06, ADR-0043 amendment): the base sketches of the Base postures, from
 * their starting poses — one per posture × view where a starting pose exists (sitting-front,
 * sitting-side …). A taken slot is left alone. The side base sketch is linked to its posture's
 * tag (★ when the tag has no primary yet) — the Base posture tile.
 *
 *     npx tsx scripts/create-base-sketches.ts --dev [--apply]
 *     npx tsx scripts/create-base-sketches.ts xpulse [--apply]     # after a backup
 *
 * Without --apply it only reports.
 */

import dotenv from "dotenv";
import { Client } from "pg";
import { POSE_TEMPLATES, poseTemplate, type PoseTemplate, type PoseView } from "../src/lib/pose-figure";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const tenant = args.filter((a) => !a.startsWith("--"))[0];
if (!dev && !tenant) {
  console.error("usage: npx tsx scripts/create-base-sketches.ts --dev | <tenant> [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });
const url = dev ? process.env.DATABASE_URL : process.env[`TENANT_${tenant!.toUpperCase()}_DATABASE_URL`];
if (!url) {
  console.error(`no database URL for ${dev ? "dev" : tenant}`);
  process.exit(1);
}

const VIEWS: PoseView[] = ["side", "front"];
/** The tile's view: the Base posture section's (side unless set) */
const TILE_VIEW: PoseView = "side";

async function main() {
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    const bases = (
      await db.query<{ id: string; name: string }>(
        `SELECT t.id, t.name FROM tag_definition t
           JOIN composer_section_group sg ON sg."groupId" = t."groupId"
           JOIN composer_section s ON s.id = sg."sectionId"
          WHERE lower(s.name) = 'base posture'
          ORDER BY sg."sortOrder", t."sortOrder", t.name`,
      )
    ).rows;
    if (bases.length === 0) {
      console.log("No Base posture section — nothing to do.");
      return;
    }
    await db.query("BEGIN");
    const report: string[] = [];
    for (const b of bases) {
      for (const view of VIEWS) {
        const template = `${b.name.toLowerCase()}-${view}`;
        if (!(POSE_TEMPLATES as readonly string[]).includes(template)) {
          report.push(`  ${b.name} · ${view}: no starting pose — draw it by hand`);
          continue;
        }
        const taken = await db.query(`SELECT id FROM pose_sketch WHERE kind = 'base' AND "baseTagId" = $1 AND view = $2`, [b.id, view]);
        if (taken.rowCount) {
          report.push(`  ${b.name} · ${view}: already drawn — left alone`);
          continue;
        }
        const id = `psb_${b.id}_${view}`;
        const figure = poseTemplate(template as PoseTemplate, 1);
        await db.query(
          `INSERT INTO pose_sketch (id, name, figure, "baseTagId", kind, view, "updatedAt") VALUES ($1, $2, $3, $4, 'base', $5, now())`,
          [id, `${b.name} · ${view}`, JSON.stringify(figure), b.id, view],
        );
        let line = `  ${b.name} · ${view}: created from ${template}`;
        if (view === TILE_VIEW) {
          const primary = await db.query(`SELECT 1 FROM pose_sketch_tag WHERE "tagId" = $1 AND "isPrimary"`, [b.id]);
          const last = await db.query<{ m: number | null }>(`SELECT max("sortOrder") AS m FROM pose_sketch_tag WHERE "tagId" = $1`, [b.id]);
          await db.query(`INSERT INTO pose_sketch_tag ("sketchId", "tagId", "isPrimary", "sortOrder") VALUES ($1, $2, $3, $4)`, [
            id,
            b.id,
            !primary.rowCount,
            (last.rows[0].m ?? -1) + 1,
          ]);
          line += primary.rowCount ? `; linked to ${b.name} (its ★ stays)` : `; ★ on the ${b.name} tile`;
        }
        report.push(line);
      }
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
