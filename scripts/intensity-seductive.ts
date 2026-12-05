/**
 * Intensity round 5d (2026-12-05): Sensual → Seductive (plan "Intensity catalogue round 5", ADR-0036 amendment).
 *
 *     npx tsx scripts/intensity-seductive.ts xpulse            # dry run → report
 *     npx tsx scripts/intensity-seductive.ts xpulse --apply    # after the report is approved (xpulse backup first)
 *     npx tsx scripts/intensity-seductive.ts --dev [--apply]
 *
 * No value changes. The actlet Sensual (+0.5 on the nudity acts and Crotch Shot) measures her visible erotic
 * engagement without the genitals — sensual and naughty alike — so it is renamed Seductive and its description
 * carries the other words (the picker searches actlet descriptions). Saved filters naming actlet:Sensual are
 * rewritten (actlet renames are not rewritten by the catalogue yet). Moods of the picture (weird, romantic, dark …)
 * are Mood tags, not intensity.
 */

import dotenv from "dotenv";
import { log, runMigration, skipped, type Tx } from "./lib/intensity-migration";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");
if (!TENANT || TENANT === "pulse") {
  console.error("usage: npx tsx scripts/intensity-seductive.ts xpulse [--apply] | --dev [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });

const DESCRIPTION =
  "Visibly into it, without the genitals — caressing herself, an inviting look, cheeky or provocative. Sensual, naughty, inviting, seductive, flirty.";

async function steps(tx: Tx) {
  log("\n## Sensual → Seductive\n");
  const found = await tx.intensityActlet.findMany({ where: { name: "Sensual" }, select: { id: true, actId: true, act: { select: { name: true, scenario: { select: { name: true } } } } } });
  if (!found.length) skipped.push("No actlet Sensual — renamed already?");
  for (const x of found) {
    if (await tx.intensityActlet.findUnique({ where: { actId_name: { actId: x.actId, name: "Seductive" } } })) {
      skipped.push(`${x.act.scenario.name} · ${x.act.name} has Seductive already — Sensual left as it is`);
      continue;
    }
    await tx.intensityActlet.update({ where: { id: x.id }, data: { name: "Seductive", description: DESCRIPTION } });
    log(`- **${x.act.scenario.name} · ${x.act.name}**: Sensual → Seductive`);
  }

  // Saved filters: actlet:Sensual (bare or quoted, with or without |act) → Seductive
  const re = /(actlet:"?)Sensual(?=["|\s)]|$)/gi;
  const rows = await tx.savedFilter.findMany({ where: { params: { contains: "tags=" } }, select: { id: true, name: true, params: true } });
  for (const r of rows) {
    const params = new URLSearchParams(r.params);
    const text = params.get("tags");
    if (!text || !re.test(text)) continue;
    re.lastIndex = 0;
    params.set("tags", text.replace(re, "$1Seductive"));
    await tx.savedFilter.update({ where: { id: r.id }, data: { params: params.toString() } });
    log(`- Filter **${r.name}** umgeschrieben`);
  }
}

runMigration({ title: "Intensity Seductive", tenant: TENANT, apply, steps }).catch((e) => {
  console.error(e);
  process.exit(1);
});
