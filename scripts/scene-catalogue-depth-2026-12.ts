/**
 * Depth grades (2026-12-15, the user's idea): every opening port gets the same three grades — barely inside ·
 * significant · maxed out — with points (seeded 0 · 0 · 1, kept in Settings › … › Places & actions › Ports) and what
 * "maxed out" means there. Nothing reads them before the switch (the Depth extras are retired in the S3 migration):
 * no act value may move (checked). Dry run by default.
 *
 *     npx tsx scripts/scene-catalogue-depth-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-catalogue-depth-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}

const GRADES = ["barely inside", "significant", "maxed out"] as const;
/** what "maxed out" means at each opening port */
const ANCHOR: Record<string, string> = { Mouth: "throat", "His mouth": "throat", Pussy: "cervix", Anus: "very deep", "His anus": "very deep" };

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");

  const run = async () => {
    const changes: { area: string; line: string }[] = [];
    const note = (area: string, line: string) => changes.push({ area, line });
    let moved: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const sessions = (await tx.photoAct.findMany({ distinct: ["sessionId"], select: { sessionId: true } })).map((x) => x.sessionId);
        const valuesOf = async () => {
          const r = new Map<string, number>();
          for (let i = 0; i < sessions.length; i += 200) for (const rows of (await getSphereValues(sessions.slice(i, i + 200), tx)).values()) for (const row of rows) for (const a of row.acts) r.set(`${a.photoActId}|${row.contributionId}`, a.value);
          return r;
        };
        const before = await valuesOf();

        for (const site of await tx.intensitySite.findMany({ where: { NOT: { depthReach: { isEmpty: true } } }, orderBy: { sortOrder: "asc" } })) {
          const anchor = ANCHOR[site.name] ?? null;
          const same = JSON.stringify(site.depthReach) === JSON.stringify(GRADES) && site.depthPoints.length === 3 && site.depthAnchor === anchor;
          if (same) continue;
          await tx.intensitySite.update({ where: { id: site.id }, data: { depthReach: [...GRADES], depthPoints: site.depthPoints.length === 3 ? site.depthPoints : [0, 0, 1], depthAnchor: anchor } });
          note("Depth grades", `${site.name}: ${site.depthReach.join(", ")} → ${GRADES.join(" · ")} (0 · 0 · 1)${anchor ? `, maxed out = ${anchor}` : ""}`);
        }

        const after = await valuesOf();
        moved = [...after].filter(([k, v]) => before.get(k) !== v).map(([k, v]) => `${k}: ${before.get(k)} → ${v}`);
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) await recomputeSphereValues();
    console.log(`# Scene catalogue — depth grades — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    if (!changes.length) console.log("Nothing to do — the starting stock is in place.\n");
    for (const area of [...new Set(changes.map((c) => c.area))]) {
      const lines = changes.filter((c) => c.area === area);
      console.log(`## ${area} (${lines.length})\n`);
      for (const c of lines) console.log(`- ${c.line}`);
      console.log("");
    }
    console.log(`## Act values that move: ${moved.length}${moved.length ? "" : " ✓"}\n`);
    for (const m of moved.slice(0, 40)) console.log(`- ${m}`);
    if (!apply) console.log("\nNothing was changed — run with --apply.");
  };

  if (TENANT === "default") await run();
  else await runWithTenant(TENANT, run);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
