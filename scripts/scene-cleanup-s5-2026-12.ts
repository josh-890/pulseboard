/**
 * Scene-description S5 clean-up (decided with the user 2026-12-15, plan be-my-senior-software-parallel-stallman.md):
 *   1 the strand Stimulation → Caressing (St1 Touching · St2 Kissing · St3 Petting); St4 Pleasuring goes (no act may use
 *     it — its frozen presets lose their step); the template "Caressing" → "Stroking" (alias Caressing); templates listed
 *     under the strand whose target lies in another strand move there; targets on "Stimulation" read "Caressing"
 *   2 extras: Bondage ×3, Man present, Several partners in turn go (only while unused); a woman's Public extra becomes
 *     her session's public frame (when it has none) and comes off her
 *   (3 the template link of descriptions and acts is the migration 20261215240000)
 * No photo value may move (checked). Dry run by default; --apply writes, then recomputes values and the references.
 *
 *     npx tsx scripts/scene-cleanup-s5-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-cleanup-s5-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}

const OLD = "Stimulation", NEW = "Caressing";
const RETIRE_EXTRAS = ["Man present", "Several partners in turn"];

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  const { recomputeTemplateValues } = await import("../src/lib/services/description-template-service");

  const run = async () => {
    const changes: { area: string; line: string }[] = [];
    const note = (area: string, line: string) => { if (!changes.some((c) => c.area === area && c.line === line)) changes.push({ area, line }); };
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

        // ── 1 the strand ──
        const strand = (await tx.intensityStrand.findFirst({ where: { name: OLD }, include: { steps: { orderBy: { sortOrder: "asc" } } } }))
          ?? (await tx.intensityStrand.findFirst({ where: { name: NEW }, include: { steps: { orderBy: { sortOrder: "asc" } } } }));
        if (!strand) note("Strand", `neither ${OLD} nor ${NEW} on this tenant`);
        else {
          if (strand.name === OLD) { await tx.intensityStrand.update({ where: { id: strand.id }, data: { name: NEW } }); note("Strand", `${OLD} → ${NEW}`); }
          const st4 = strand.steps.find((s) => s.code === "St4");
          if (st4) {
            const [acts, abuse, places, presets] = await Promise.all([
              tx.photoAct.count({ where: { stepId: st4.id } }), tx.photoAct.count({ where: { abuseStepId: st4.id } }),
              tx.photoActParticipant.count({ where: { placeStepId: st4.id } }), tx.intensityPreset.findMany({ where: { stepId: st4.id }, select: { name: true } }),
            ]);
            if (acts || abuse || places) note("Strand", `St4 ${st4.name} KEPT — used by ${acts + abuse + places} acts`);
            else {
              // step lists that name it lose it (moods, modifiers, extras, names)
              for (const m of await tx.intensityMoodPoints.findMany({ where: { stepIds: { has: st4.id } } })) await tx.intensityMoodPoints.update({ where: { id: m.id }, data: { stepIds: m.stepIds.filter((x) => x !== st4.id) } });
              for (const m of await tx.intensityModifier.findMany({ where: { stepIds: { has: st4.id } } })) await tx.intensityModifier.update({ where: { id: m.id }, data: { stepIds: m.stepIds.filter((x) => x !== st4.id) } });
              for (const g of await tx.intensityActionExtraGroup.findMany({ where: { stepIds: { has: st4.id } } })) await tx.intensityActionExtraGroup.update({ where: { id: g.id }, data: { stepIds: g.stepIds.filter((x) => x !== st4.id) } });
              for (const n of await tx.intensitySentenceName.findMany({ where: { gradeStepIds: { has: st4.id } } })) await tx.intensitySentenceName.update({ where: { id: n.id }, data: { gradeStepIds: n.gradeStepIds.filter((x) => x !== st4.id) } });
              await tx.intensityStep.delete({ where: { id: st4.id } });
              note("Strand", `− St4 ${st4.name} (0 acts)${presets.length ? ` — ${presets.length} frozen presets lose their step: ${presets.map((p) => p.name).join(", ")}` : ""}`);
            }
          }
          // templates: the one named like the strand, the listing, the targets
          const caressing = await tx.descriptionTemplate.findUnique({ where: { name: NEW }, select: { id: true, aliases: true } });
          if (caressing && !(await tx.descriptionTemplate.findUnique({ where: { name: "Stroking" } }))) {
            await tx.descriptionTemplate.update({ where: { id: caressing.id }, data: { name: "Stroking", aliases: [...new Set([...caressing.aliases, NEW])] } });
            note("Templates", `"${NEW}" → "Stroking" (alias ${NEW})`);
          }
          const strandIdByName = new Map((await tx.intensityStrand.findMany({ select: { id: true, name: true } })).map((s) => [s.name, s.id]));
          for (const t of await tx.descriptionTemplate.findMany({ select: { id: true, name: true, strandId: true, targets: true } })) {
            const targets = ((t.targets ?? []) as { person: string; strand: string; value: number }[]);
            const renamed = targets.map((x) => (x.strand === OLD ? { ...x, strand: NEW } : x));
            const data: { targets?: never; strandId?: string } = {};
            if (targets.some((x) => x.strand === OLD)) data.targets = renamed as never;
            const home = renamed[0]?.strand;
            if (t.strandId === strand.id && home && home !== NEW && strandIdByName.has(home)) data.strandId = strandIdByName.get(home)!;
            if (!Object.keys(data).length) continue;
            await tx.descriptionTemplate.update({ where: { id: t.id }, data });
            note("Templates", `${t.name}:${data.targets ? ` target strand → ${NEW}` : ""}${data.strandId ? ` listed under ${home}` : ""}`);
          }
        }

        // ── 2 extras ──
        const isUsed = async (id: string) =>
          (await tx.contributionExtra.count({ where: { extraId: id } })) + (await tx.personIntensityExtra.count({ where: { extraId: id } })) + (await tx.contributionActExtra.count({ where: { extraId: id } }));
        const bondage = await tx.intensityExtraGroup.findUnique({ where: { name: "Bondage" }, include: { extras: { select: { id: true, name: true } } } });
        for (const e of [...(bondage?.extras ?? []), ...(await tx.intensityExtra.findMany({ where: { name: { in: RETIRE_EXTRAS } }, select: { id: true, name: true } }))]) {
          const n = await isUsed(e.id);
          if (n) { note("Extras", `${e.name} KEPT — used ${n}×`); continue; }
          await tx.intensityExtra.delete({ where: { id: e.id } });
          note("Extras", `− ${e.name}`);
        }
        if (bondage && !(await tx.intensityExtra.count({ where: { groupId: bondage.id } }))) { await tx.intensityExtraGroup.delete({ where: { id: bondage.id } }); note("Extras", "− the group Bondage"); }
        const pub = await tx.intensityExtraGroup.findUnique({ where: { name: "Public" }, select: { id: true } });
        if (pub) for (const x of await tx.contributionExtra.findMany({ where: { extra: { groupId: pub.id } }, include: { extra: { select: { name: true } }, contribution: { select: { session: { select: { id: true, name: true, scenePublicId: true } } } } } })) {
          const s = x.contribution.session;
          if (!s.scenePublicId) await tx.session.update({ where: { id: s.id }, data: { scenePublicId: x.extraId } });
          await tx.contributionExtra.delete({ where: { contributionId_extraId: { contributionId: x.contributionId, extraId: x.extraId } } });
          note("Public", `${s.name}: ${x.extra.name} ${s.scenePublicId ? "taken off her (the session has its own frame)" : "→ the session's public frame"}`);
        }

        const after = await valuesOf();
        moved = [...after].filter(([k, v]) => before.has(k) && before.get(k) !== v).map(([k, v]) => `${k}: ${before.get(k)} → ${v}`);
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) {
      await recomputeSphereValues();
      note("References", `re-valued ${(await recomputeTemplateValues()).count} templates`);
    }
    console.log(`# Scene description S5 clean-up — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    for (const area of [...new Set(changes.map((c) => c.area))]) {
      console.log(`## ${area}\n`);
      for (const c of changes.filter((x) => x.area === area)) console.log(`- ${c.line}`);
      console.log("");
    }
    console.log(`## Act values on photos that move: ${moved.length}${moved.length ? "" : " ✓"}\n`);
    for (const m of moved.slice(0, 40)) console.log(`- ${m}`);
  };

  if (TENANT === "default") await run();
  else await runWithTenant(TENANT, run);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
