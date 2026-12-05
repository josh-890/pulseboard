/**
 * Intensity round 5c (2026-12-05): Double — in pussy and anus at the same time (plan "Intensity catalogue round 5",
 * ADR-0036 amendment).
 *
 *     npx tsx scripts/intensity-double.ts xpulse            # dry run → report
 *     npx tsx scripts/intensity-double.ts xpulse --apply    # after the report is approved (xpulse backup first)
 *     npx tsx scripts/intensity-double.ts --dev [--apply]
 *
 * New things only — no value changes. A loose actlet Double +1 on Insertion and Stimulation (Solo + Partner), on top
 * of the Region's highest: Region says which boundary, Double says both at once (two ticked regions only say both are
 * in view — Delta ticks both). Implies the tag double-penetration.
 */

import dotenv from "dotenv";
import { ensureActlets, log, needAct, runMigration, type Tx } from "./lib/intensity-migration";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");
if (!TENANT || TENANT === "pulse") {
  console.error("usage: npx tsx scripts/intensity-double.ts xpulse [--apply] | --dev [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });

const DOUBLE = "In pussy and anus at the same time — a toy in each, or a toy and fingers. Tick the Region's Anus too.";

async function steps(tx: Tx) {
  log("\n## Double +1 — Insertion und Stimulation, Solo und Partner\n");
  for (const scenario of ["Solo", "Partner"]) {
    for (const name of ["Insertion", "Stimulation"]) {
      const act = await needAct(tx, scenario, name);
      await ensureActlets(tx, act, null, [{ name: "Double", points: 1, tags: ["double-penetration"] }]);
      if (act) await tx.intensityActlet.updateMany({ where: { actId: act.id, name: "Double", description: null }, data: { description: DOUBLE } });
    }
  }
}

runMigration({ title: "Intensity Double", tenant: TENANT, apply, steps }).catch((e) => {
  console.error(e);
  process.exit(1);
});
