/**
 * Condition — the traces of use an opening shows (decided with the user 2026-12-16): a port modifier at "show" of Pussy
 * and Anus, on every grade (how far she shows it and what state the port is in are two questions), an ordinal ladder:
 * neutral (nothing chosen, 0) · reddened +0.2 · swollen +0.4 · wrecked +1.0 (what the industry calls "destroyed") ·
 * prolapse (calibrated so that the Prolapse template keeps its value). Skin reddened by blows stays the result "marks".
 * The Prolapse template was "insert Anus O3" — a prolapse is a state of the port, not an insert: it becomes
 * "show Anus D9 + Condition: prolapse", its target moving to Showing herself at the same value. Only data. Dry run by
 * default.
 *
 *     npx tsx scripts/scene-condition-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-condition-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const LADDER: [string, number | null, string][] = [
  ["reddened", 0.2, "Reddened from use"],
  ["swollen", 0.4, "Swollen from use"],
  ["wrecked", 1.0, "Heavy traces of use — what the industry calls \"destroyed\""],
  ["prolapse", null, "Prolapsed — the inside turned out (rosebud)"],
];

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  const { valueTemplatesInTx, recomputeTemplateValues } = await import("../src/lib/services/description-template-service");
  type Draft = { sentences: Record<string, unknown>[] } & Record<string, unknown>;
  type Target = { person: string; strand: string; value: number };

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
        const [show, pussy, anus] = await Promise.all([
          tx.intensityAction.findUnique({ where: { name: "show" }, select: { id: true } }),
          tx.intensitySite.findFirst({ where: { name: "Pussy" }, select: { id: true } }),
          tx.intensitySite.findFirst({ where: { name: "Anus" }, select: { id: true } }),
        ]);
        if (!show || !pussy || !anus) { changes.push("show, Pussy or Anus missing — nothing to do"); throw new DryRun(); }
        if (await tx.intensityActionExtraGroup.findUnique({ where: { actionId_name: { actionId: show.id, name: "Condition" } } })) { changes.push("Condition is already there — nothing to do"); throw new DryRun(); }

        const last = await tx.intensityActionExtraGroup.aggregate({ where: { actionId: show.id }, _max: { sortOrder: true } });
        const group = await tx.intensityActionExtraGroup.create({
          data: { actionId: show.id, name: "Condition", hint: "The traces of use the opening shows — nothing chosen: neutral", siteIds: [pussy.id, anus.id], stepIds: [], withWhat: [], sortOrder: (last._max.sortOrder ?? 0) + 1 },
        });
        const option = new Map<string, string>();
        for (const [i, [name, points, hint]] of LADDER.entries()) option.set(name, (await tx.intensityActionExtraOption.create({ data: { groupId: group.id, name, hint, points: points ?? 0, sortOrder: i }, select: { id: true } })).id);
        changes.push(`+ Condition at show · Pussy, Anus (every grade): neutral 0 · ${LADDER.filter(([, p]) => p != null).map(([n, p]) => `${n} +${p}`).join(" · ")} · prolapse (below)`);

        // the Prolapse template: show Anus D9 + prolapse, its value kept
        const t = await tx.descriptionTemplate.findUnique({ where: { name: "Prolapse" }, select: { id: true, draft: true, targets: true } });
        const d9 = await tx.intensityStep.findFirst({ where: { code: "D9", strand: { name: "Showing herself" } }, select: { id: true } });
        if (t && d9) {
          const old = t.draft as unknown as Draft;
          const targets = (t.targets as unknown as Target[]) ?? [];
          const keep = targets[0]?.value ?? null;
          const s0 = old.sentences[0] ?? {};
          const to = (s0.to as { w?: string } | undefined)?.w ? s0.to : { w: "W1" };
          const sentence = { from: to, fromSiteId: null, objectId: null, size: null, fluid: null, to, toSiteId: anus.id, actionId: show.id, leads: null, depth: null, manners: [], result: null, gradeStepId: d9.id, extraOptionIds: [option.get("prolapse")!] };
          const draft = { ...old, sentences: [sentence] } as unknown as Draft;
          // what D9 Anus is worth without the prolapse → the prolapse's points close the gap to the target
          const base = (await valueTemplatesInTx(tx, [{ key: "p", draft: draft as never }])).get("p") ?? [];
          const baseValue = Math.max(0, ...base.filter((v) => v.strand === "Showing herself").map((v) => v.value));
          const points = keep != null ? Math.round((keep - baseValue) * 10) / 10 : 1.5;
          await tx.intensityActionExtraOption.update({ where: { id: option.get("prolapse")! }, data: { points } });
          const after = (await valueTemplatesInTx(tx, [{ key: "p", draft: draft as never }])).get("p") ?? [];
          const now = Math.max(0, ...after.filter((v) => v.strand === "Showing herself").map((v) => v.value));
          await tx.descriptionTemplate.update({ where: { id: t.id }, data: { draft: draft as never, targets: (keep != null ? [{ person: "W1", strand: "Showing herself", value: keep }] : targets) as never } });
          changes.push(`prolapse +${points} (show Anus D9 is ${baseValue}; the template keeps ${keep})`);
          changes.push(`template Prolapse: insert Anus O3 (Openings ${keep}) → show Anus D9 + Condition: prolapse (Showing herself ${now})`);
        } else changes.push("no Prolapse template (or no D9) — prolapse stays at 0, to be set by hand");

        const now = await photoValues();
        moved = [...now].filter(([k, v]) => before.has(k) && before.get(k) !== v).length;
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) { await recomputeSphereValues(); changes.push(`references re-valued: ${(await recomputeTemplateValues()).count}`); }
    console.log(`# Condition — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
