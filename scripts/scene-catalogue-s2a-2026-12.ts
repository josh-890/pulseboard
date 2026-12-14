/**
 * Scene-description model S2a (2026-12-14, decided with the user): the starting stock of the played role pairs
 * (relation level 2 — staged, value 0). The user keeps them afterwards in Settings › Catalogs › Intensity ›
 * Places & actions › Played roles. Nothing reads them before the switch: no act value may move (checked). Dry run by
 * default. Notes only what changes.
 *
 *     npx tsx scripts/scene-catalogue-s2a-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-catalogue-s2a-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}

/** side A, side B, the side that leads, description */
const PLAYED: [string, string, "A" | "B" | null, string][] = [
  ["Dom", "Sub", "A", "A power exchange: one directs, the other submits"],
  ["Master", "Slave", "A", "Ownership play — the strongest power exchange"],
  ["Teacher", "Student", null, "A lesson as the scenario"],
  ["Boss", "Employee", null, "Workplace scenario"],
  ["Stepmother", "Stepdaughter", null, "Played family — its value waits for the moral / taboo topic"],
  ["Stranger", "Stranger", null, "They play not knowing each other"],
];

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

        for (const [i, [sideA, sideB, leads, description]] of PLAYED.entries()) {
          if (await tx.intensityPlayedRole.findUnique({ where: { sideA_sideB: { sideA, sideB } } })) continue;
          await tx.intensityPlayedRole.create({ data: { sideA, sideB, leads, description, sortOrder: i } });
          note("Played roles", `+ ${sideA} / ${sideB}${leads ? ` (${leads === "A" ? sideA : sideB} leads)` : ""}`);
        }

        const after = await valuesOf();
        moved = [...after].filter(([k, v]) => before.get(k) !== v).map(([k, v]) => `${k}: ${before.get(k)} → ${v}`);
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) await recomputeSphereValues();
    console.log(`# Scene catalogue S2a — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
