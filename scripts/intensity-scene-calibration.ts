/**
 * Scene calibration (ADR-0036 amendment 2026-12-09/10): writes the catalogue the calibration settled on —
 * scripts/data/scene-calibration.json, by names — onto the spheres catalogue: changed values, the Control ladder
 * (C0 Restrained, C2 No stop), the frame surcharges, the new options (Passed on, In a group) and extra (Gagging),
 * the step texts, and the scene presets (upserted by name). Nothing is deleted.
 *
 * The dry run does everything inside a transaction and rolls it back, so its report — every catalogue change,
 * every preset, every act whose value moves — is exactly what --apply will do. After --apply the value cache is
 * written again.
 *
 *     npx tsx scripts/intensity-scene-calibration.ts --dev            # dry run on dev
 *     npx tsx scripts/intensity-scene-calibration.ts --dev --apply
 *     npx tsx scripts/intensity-scene-calibration.ts xpulse [--apply] # after the prod migrations
 *
 * After a backup; when no rating is going on.
 */

import dotenv from "dotenv";
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");
if (!TENANT) {
  console.error("usage: npx tsx scripts/intensity-scene-calibration.ts <tenant> [--apply] | --dev [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });

class DryRun extends Error {}

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { applySceneCalibration } = await import("../src/lib/services/intensity-scene-calibration");
  const { recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  type Data = Parameters<typeof applySceneCalibration>[1];
  type Report = Awaited<ReturnType<typeof applySceneCalibration>>;
  const data = JSON.parse(readFileSync(new URL("./data/scene-calibration.json", import.meta.url), "utf8")) as Data;
  await runWithTenant(TENANT, async () => {
    let report: Report | null = null;
    try {
      await prisma.$transaction(
        async (tx) => {
          report = await applySceneCalibration(tx, data);
          if (!apply) throw new DryRun();
        },
        { timeout: 1_800_000, maxWait: 30_000 },
      );
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    const r = report as Report | null;
    if (!r) return;
    if (apply) await recomputeSphereValues();
    console.log(`# Scene calibration — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"} — ${new Date().toISOString().slice(0, 16)}\n`);
    const list = (title: string, rows: string[], max = Infinity) => {
      console.log(`## ${title} (${rows.length})\n`);
      for (const x of rows.slice(0, max)) console.log(`- ${x}`);
      if (rows.length > max) console.log(`- … ${rows.length - max} more`);
      if (rows.length === 0) console.log("—");
      console.log("");
    };
    list("Catalogue: new", r.created);
    list("Catalogue: changed values", r.changes);
    list("Presets: new", r.presets.created);
    list("Presets: changed", r.presets.changed);
    list("Presets: the research maps differently — yours kept (only aliases added)", r.presets.kept);
    console.log(`Presets unchanged: ${r.presets.unchanged}\n`);
    list("Stored values that the new cap and rules move (stored → now, before the catalogue changes)", r.capMoves, 40);
    console.log(`## Acts whose value the calibration moves (${r.moves.length})\n`);
    for (const [by, n] of Object.entries(r.movesBy).sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(`- ${by}: ${n}`);
    console.log("\nLargest moves:\n");
    for (const m of r.moves.slice(0, 40)) console.log(`- ${m.line}`);
    console.log("");
    if (!apply) console.log("Nothing was changed — run with --apply.");
  });
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
