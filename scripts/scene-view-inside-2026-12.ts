/**
 * View inside (decided with the user 2026-12-16): at the Open grades D7–D9 the D grade says how far she opens; "View
 * inside" says how deep one sees — the examining view from the outside into the depth, in five anatomical steps, a port
 * modifier at "show" (additive, 0 … +0.8, starting values for the optimiser). Pussy and Anus each have their own steps,
 * so two groups. The Inner labia option "open" (a peek into the entrance at D4–D6) stays; from D7 this takes over. Only
 * data. Dry run by default.
 *
 *     npx tsx scripts/scene-view-inside-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-view-inside-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const GROUPS: { name: string; site: string; hint: string; steps: [string, number, string][] }[] = [
  {
    name: "View inside", site: "Pussy", hint: "How deep one sees inside (D7–D9) — from the entrance to the cervix",
    steps: [
      ["entrance", 0, "The entrance (introitus) and the hymenal rim"],
      ["walls", 0.2, "The folded walls (rugae) just inside"],
      ["canal", 0.4, "The canal, about halfway in"],
      ["vault", 0.6, "Deep, up to the vaginal vault (fornix)"],
      ["cervix", 0.8, "The cervix (portio) at the end, visible"],
    ],
  },
  {
    name: "View inside anus", site: "Anus", hint: "How deep one sees inside (D7–D9) — from the ring into the rectum",
    steps: [
      ["ring", 0, "The sphincter ring opened, its edge"],
      ["canal", 0.2, "The lining of the anal canal"],
      ["rectum", 0.4, "The rectal lining beyond the canal"],
      ["deep", 0.6, "Deep into the rectum, its folds"],
      ["far end", 0.8, "Into the dark depth, to the bend"],
    ],
  },
];

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  const { recomputeTemplateValues } = await import("../src/lib/services/description-template-service");

  const run = async () => {
    const changes: string[] = [];
    let moved = 0;
    try {
      await prisma.$transaction(async (tx) => {
        const sessions = (await tx.photoAct.findMany({ distinct: ["sessionId"], select: { sessionId: true } })).map((x) => x.sessionId);
        const photoValues = async () => {
          const r = new Map<string, number>();
          for (let i = 0; i < sessions.length; i += 200) for (const rows of (await getSphereValues(sessions.slice(i, i + 200), tx)).values()) for (const row of rows) for (const a of row.acts) { const k = `${a.mediaItemId ?? a.photoActId}|${row.contributionId}`; r.set(k, Math.max(r.get(k) ?? 0, a.value)); }
          return r;
        };
        const before = await photoValues();
        const show = await tx.intensityAction.findUnique({ where: { name: "show" }, select: { id: true } });
        const open = await tx.intensityStep.findMany({ where: { code: { in: ["D7", "D8", "D9"] }, strand: { name: "Showing herself" } }, select: { id: true, code: true } });
        if (!show || open.length !== 3) { changes.push("show or the steps D7–D9 missing — nothing to do"); throw new DryRun(); }
        let order = ((await tx.intensityActionExtraGroup.aggregate({ where: { actionId: show.id }, _max: { sortOrder: true } }))._max.sortOrder ?? 0) + 1;
        for (const g of GROUPS) {
          const site = await tx.intensitySite.findFirst({ where: { name: g.site }, select: { id: true } });
          if (!site) { changes.push(`no port ${g.site} — ${g.name} skipped`); continue; }
          if (await tx.intensityActionExtraGroup.findUnique({ where: { actionId_name: { actionId: show.id, name: g.name } } })) { changes.push(`${g.name} is already there`); continue; }
          const group = await tx.intensityActionExtraGroup.create({ data: { actionId: show.id, name: g.name, hint: g.hint, siteIds: [site.id], stepIds: open.map((s) => s.id), withWhat: [], sortOrder: order++ } });
          for (const [i, [name, points, hint]] of g.steps.entries()) await tx.intensityActionExtraOption.create({ data: { groupId: group.id, name, hint, points, sortOrder: i } });
          changes.push(`+ ${g.name} at show · ${g.site} (D7–D9): ${g.steps.map(([n, p]) => `${n} ${p ? `+${p}` : "0"}`).join(" · ")}`);
        }
        const now = await photoValues();
        moved = [...now].filter(([k, v]) => before.has(k) && before.get(k) !== v).length;
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) { await recomputeSphereValues(); changes.push(`references re-valued: ${(await recomputeTemplateValues()).count}`); }
    console.log(`# View inside — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    for (const c of changes) console.log(`- ${c}`);
    console.log(`\n## Photo values that move: ${moved}`);
  };

  if (TENANT === "default") await run();
  else await runWithTenant(TENANT, run);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
