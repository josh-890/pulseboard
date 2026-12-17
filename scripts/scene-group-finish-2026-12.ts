/**
 * Group scenes and cum (decided with the user 2026-12-16):
 * - "Amount" at ejaculates (every port): nothing chosen = a few drops · covered +0.3 · drenched +0.6 — three men on her
 *   face counted no more than one (an act's value is its highest), "drenched" had no place.
 *   The Finish modifier "Amount" (covered +0.3 · drenched +0.6) carries the points: the derivation sets it from the
 *   strongest Amount on the photo's fluid sentences.
 * - Verb "waits" (Audience, like watches): waiting his turn.
 * - Templates with a group of men ("men × n", 2026-12-16): Train (new — M1 in her pussy, men × 5 waiting), Blowbang (one
 *   penis in her mouth, she leads; her hand on men × 2, who wait their turn), Bukkake (men × 5 on her face, covered), Cum drenched (new — men
 *   × 5 on face and breasts, drenched). New templates' targets = their value now; changed ones keep theirs (the drift
 *   shows).
 * - Person mark "used" (used as an object, spent, put aside) — brings at least P1 Humiliation (not a mood: a mood is
 *   her own attitude).
 * Only data. Dry run by default. The sandbox valuation removes itself; the run checks that nothing SANDBOX stays.
 *
 *     npx tsx scripts/scene-group-finish-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-group-finish-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
type Ref = { w: string } | { m: number };
type S = Record<string, unknown>;

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  const { valueTemplatesInTx, recomputeTemplateValues } = await import("../src/lib/services/description-template-service");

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
        const site = async (name: string) => (await tx.intensitySite.findFirst({ where: { name }, select: { id: true } }))?.id ?? null;
        const action = async (name: string) => (await tx.intensityAction.findUnique({ where: { name }, select: { id: true } }))?.id ?? null;
        const [penis, pussy, mouth, hand, face, breasts, trunk] = await Promise.all(["Penis", "Pussy", "Mouth", "Hand", "Face", "Breasts", "Trunk"].map(site));
        const [insert, touch, ejaculates, watches] = await Promise.all(["insert", "touch", "ejaculates", "watches"].map(action));
        if (!penis || !pussy || !mouth || !hand || !face || !breasts || !trunk || !insert || !touch || !ejaculates || !watches) { changes.push("a port or verb is missing — nothing to do"); throw new DryRun(); }

        // the verb "waits" — like watches (Audience): waiting his turn
        let waits = await action("waits");
        if (!waits) {
          const w = await tx.intensityAction.findUniqueOrThrow({ where: { id: watches } });
          waits = (await tx.intensityAction.create({ data: { name: "waits", description: "Waits for his turn", familyId: w.familyId, sortOrder: w.sortOrder, manners: [], instruments: [], fills: false }, select: { id: true } })).id;
          for (const x of await tx.intensitySiteAction.findMany({ where: { actionId: watches }, select: { siteId: true, points: true } })) await tx.intensitySiteAction.create({ data: { siteId: x.siteId, actionId: waits, points: x.points } });
          for (const x of await tx.intensitySiteMeans.findMany({ where: { actionId: watches }, select: { siteId: true, sizes: true } })) await tx.intensitySiteMeans.create({ data: { siteId: x.siteId, actionId: waits, sizes: x.sizes } });
          changes.push("+ verb waits (Audience, like watches): waiting his turn");
        }

        // Amount at ejaculates
        let covered: string | null = null, drenched: string | null = null;
        const had = await tx.intensityActionExtraGroup.findUnique({ where: { actionId_name: { actionId: ejaculates, name: "Amount" } }, include: { options: true } });
        if (had) { covered = had.options.find((o) => o.name === "covered")?.id ?? null; drenched = had.options.find((o) => o.name === "drenched")?.id ?? null; changes.push("Amount is already there"); }
        else {
          const g = await tx.intensityActionExtraGroup.create({ data: { actionId: ejaculates, name: "Amount", hint: "How much — nothing chosen: a few drops", siteIds: [], stepIds: [], withWhat: [], sortOrder: 0 } });
          covered = (await tx.intensityActionExtraOption.create({ data: { groupId: g.id, name: "covered", hint: "Visibly covered", points: 0.3, sortOrder: 0 }, select: { id: true } })).id;
          drenched = (await tx.intensityActionExtraOption.create({ data: { groupId: g.id, name: "drenched", hint: "Drenched, dripping", points: 0.6, sortOrder: 1 }, select: { id: true } })).id;
          changes.push("+ Amount at ejaculates: a few drops (nothing chosen) · covered · drenched — chosen per sentence");
        }
        // the Finish modifier "Amount" carries the points (the derivation sets it from the sentences)
        const finish = await tx.intensityStrand.findFirst({ where: { name: "Finish" }, select: { id: true } });
        if (finish && !(await tx.intensityModifier.findFirst({ where: { strandId: finish.id, name: "Amount" } }))) {
          const last = await tx.intensityModifier.aggregate({ where: { strandId: finish.id }, _max: { sortOrder: true } });
          await tx.intensityModifier.create({ data: { strandId: finish.id, name: "Amount", hint: "How much — set from the sentences (nothing: a few drops)", kind: "ONE", sortOrder: (last._max.sortOrder ?? 0) + 1,
            options: { create: [{ name: "covered", points: 0.3, sortOrder: 0 }, { name: "drenched", points: 0.6, sortOrder: 1 }] } } });
          changes.push("+ Finish modifier Amount: covered +0.3 · drenched +0.6");
        }

        // the mark "used"
        // "used" brings Objectified since the psychological ladder (2026-12-17); before it, the one P1 Humiliation
        const p1 = await tx.intensityStep.findFirst({ where: { strand: { sphere: "ABUSE" }, OR: [{ name: "Objectified" }, { code: "P1", name: { contains: "Humiliat" } }] }, orderBy: { valueReceives: "asc" }, select: { id: true } });
        if (!(await tx.intensityMark.findUnique({ where: { name: "used" } }))) {
          const last = await tx.intensityMark.aggregate({ _max: { sortOrder: true } });
          await tx.intensityMark.create({ data: { name: "used", description: "Used as an object — spent, put aside (how she is treated, not her mood)", bringsAbuseStepId: p1?.id ?? null, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
          changes.push(`+ mark used${p1 ? " (brings P1 Humiliation)" : " (no P1 step here — no frame)"}`);
        } else changes.push("mark used is already there");

        // sentences
        const W: Ref = { w: "W1" };
        const men = (n: number) => ({ men: n }) as unknown as Ref;
        const sent = (from: Ref | null, fromSiteId: string | null, to: Ref, toSiteId: string, actionId: string, extra: Partial<S> = {}): S => ({
          from, fromSiteId, objectId: null, size: null, fluid: null, to, toSiteId, actionId, leads: null, depth: null, manners: [], result: null, gradeStepId: null, extraOptionIds: [], ...extra,
        });
        const cum = (who: Ref, to: string, opt: string | null) => sent(who, penis, W, to, ejaculates, { fluid: "cum", extraOptionIds: opt ? [opt] : [] });
        const draftOf = (sentences: S[]) => ({ persons: [], sentences, focus: null, exposure: null, details: null, exposureChecked: true, publicId: null, sitsOff: [] });
        const plans: { name: string; strand: string; draft: ReturnType<typeof draftOf>; keepTarget: boolean }[] = [
          { name: "Train", strand: "Penetration", keepTarget: false, draft: draftOf([sent({ m: 1 }, penis, W, pussy, insert), sent(men(5), null, W, trunk, waits)]) },
          { name: "Blowbang", strand: "Oral", keepTarget: true, draft: draftOf([sent({ m: 1 }, penis, W, mouth, insert, { leads: "TARGET" }), sent(W, hand, men(2), penis, touch, { manners: ["stroke"] }), sent(men(2), null, W, trunk, waits)]) },
          { name: "Bukkake", strand: "Finish", keepTarget: true, draft: draftOf([cum(men(5), face, covered)]) },
          { name: "Cum drenched", strand: "Finish", keepTarget: false, draft: draftOf([cum(men(5), face, drenched), cum(men(5), breasts, drenched)]) },
        ];
        const values = await valueTemplatesInTx(tx, plans.map((p) => ({ key: p.name, draft: p.draft as never })));
        const strands = new Map((await tx.intensityStrand.findMany({ select: { id: true, name: true } })).map((x) => [x.name, x.id]));
        const last = await tx.descriptionTemplate.aggregate({ _max: { sortOrder: true } });
        let order = (last._max.sortOrder ?? 0) + 1;
        for (const p of plans) {
          const v = values.get(p.name) ?? [];
          const now = Math.max(0, ...v.filter((x) => x.person === "W1" && x.strand === p.strand).map((x) => x.value));
          const t = await tx.descriptionTemplate.findUnique({ where: { name: p.name }, select: { id: true, targets: true } });
          const oldTarget = ((t?.targets ?? []) as { value: number }[])[0]?.value ?? null;
          const targets = p.keepTarget && t ? t.targets : [{ person: "W1", strand: p.strand, value: now }];
          if (t) await tx.descriptionTemplate.update({ where: { id: t.id }, data: { draft: p.draft as never, targets: targets as never } });
          else await tx.descriptionTemplate.create({ data: { name: p.name, strandId: strands.get(p.strand) ?? null, draft: p.draft as never, targets: targets as never, sortOrder: order++ } });
          changes.push(`${t ? "~" : "+"} template ${p.name}: ${p.strand} ${now}${p.keepTarget && oldTarget != null ? ` (target stays ${oldTarget}${Math.abs(now - oldTarget) >= 0.1 ? ` — drift ${(now - oldTarget).toFixed(1)}` : ""})` : " (target = now)"}`);
        }

        const after = await photoValues();
        moved = [...after].filter(([k, v]) => before.has(k) && before.get(k) !== v).length;
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) { await recomputeSphereValues(); changes.push(`references re-valued: ${(await recomputeTemplateValues()).count}`); }
    const leaked = await prisma.session.count({ where: { name: { startsWith: "SANDBOX-" } } }) + await prisma.person.count({ where: { icgId: { startsWith: "SANDBOX-" } } });
    console.log(`# Group scenes and cum — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    for (const c of changes) console.log(`- ${c}`);
    console.log(`\n## Photo values that move: ${moved} · SANDBOX left: ${leaked}`);
  };

  if (TENANT === "default") await run();
  else await runWithTenant(TENANT, run);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
