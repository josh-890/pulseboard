/**
 * Labia refiners (decided with the user 2026-12-16, plan §"Labia refiners"): the visible state of the labia, on show ·
 * Pussy at D4–D6, in two axes — Outer labia (closed · parted · yawning · wide open) × Inner labia (hidden · visible ·
 * standing free · separated · arranged · view inside) — combined as an additive MATRIX at the port (the strongest cell
 * +1.0: D6 reaches 4.5 = D7+; D7 stays the active opening at the opening). The cause of the tension does not count —
 * only what is visible. "Lips…" is absorbed: the clear values carry over, the ambiguous ones get a proposal and the tag
 * to-re-rate. Draft cells — the Display optimiser run calibrates them. Dry run by default.
 *
 *     npx tsx scripts/scene-labia-matrix-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-labia-matrix-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}

const OUTER: [string, string][] = [
  ["closed", "The outer labia lie together"],
  ["parted", "Slightly apart"],
  ["yawning", "They gape and come away from the inner labia"],
  ["wide open", "Pulled wide apart by strong tension"],
];
const INNER: [string, string][] = [
  ["hidden", "The inner labia are not visible"],
  ["visible", "Visible, but clinging together — not told apart"],
  ["standing free", "They stand free, exposed like a comb in the gap"],
  ["separated", "The two inner labia come apart from each other"],
  ["arranged", "Visibly laid apart on purpose — up to opened like a book (butterfly)"],
  ["view inside", "The tension lets one see into the entrance"],
];
/** draft cells (outer × inner); null = does not occur */
const CELLS: (number | null)[][] = [
  [0, 0.1, null, null, null, null],
  [0.1, 0.2, 0.3, 0.4, 0.5, null],
  [0.2, 0.3, 0.4, 0.5, 0.6, 0.8],
  [0.3, 0.4, 0.5, 0.6, 0.7, 1.0],
];
/** Lips… option → [outer, inner, unsure] */
const FROM_LIPS: Record<string, [string, string, boolean]> = {
  "One entity": ["closed", "hidden", false],
  "Together, both clear": ["closed", "visible", false],
  "Naturally apart / Innie Free": ["yawning", "standing free", true],
  "Arranged appart / Yawning Standing Free": ["yawning", "separated", true],
  "Butterfly / Curtain riff": ["parted", "arranged", true],
};

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  const { writeDescriptionCacheInTx, loadSceneCatalogue } = await import("../src/lib/services/scene-description-service");
  const { ensureReRateTag } = await import("../src/lib/services/re-rate-tag-service");
  const { recomputeTemplateValues } = await import("../src/lib/services/description-template-service");

  const run = async () => {
    const changes: string[] = [];
    let moved: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const sessions = (await tx.photoAct.findMany({ distinct: ["sessionId"], select: { sessionId: true } })).map((x) => x.sessionId);
        const photoValues = async () => {
          const r = new Map<string, number>();
          for (let i = 0; i < sessions.length; i += 200) for (const rows of (await getSphereValues(sessions.slice(i, i + 200), tx)).values()) for (const row of rows) for (const a of row.acts) { const k = `${a.mediaItemId ?? a.photoActId}|${row.contributionId}`; r.set(k, Math.max(r.get(k) ?? 0, a.value)); }
          return r;
        };
        const before = await photoValues();
        const [show, pussy] = await Promise.all([
          tx.intensityAction.findUnique({ where: { name: "show" }, select: { id: true } }),
          tx.intensitySite.findFirst({ where: { name: "Pussy" }, select: { id: true } }),
        ]);
        if (!show || !pussy) { changes.push("show or Pussy missing — nothing to do"); throw new DryRun(); }
        const steps = (await tx.intensityStep.findMany({ where: { code: { in: ["D4", "D5", "D6"] }, strand: { name: "Showing herself" } }, select: { id: true } })).map((s) => s.id);

        // ── the two axes ──
        const group = async (name: string, hint: string, opts: [string, string][], sortOrder: number) => {
          const g = await tx.intensityActionExtraGroup.upsert({
            where: { actionId_name: { actionId: show.id, name } },
            create: { actionId: show.id, name, hint, siteIds: [pussy.id], stepIds: steps, withWhat: [], sortOrder },
            update: {}, select: { id: true },
          });
          const ids: string[] = [];
          for (const [i, [o, h]] of opts.entries()) {
            const x = await tx.intensityActionExtraOption.upsert({ where: { groupId_name: { groupId: g.id, name: o } }, create: { groupId: g.id, name: o, hint: h, points: 0, pointsGiver: null, sortOrder: i }, update: {}, select: { id: true } });
            ids.push(x.id);
          }
          return ids;
        };
        const outer = await group("Outer labia", "How far the outer labia are apart (D4–D6) — what is visible, whatever the tension comes from", OUTER, 10);
        const inner = await group("Inner labia", "What the inner labia and the entrance show (D4–D6)", INNER, 11);
        const k = { siteId_actionId: { siteId: pussy.id, actionId: show.id } };
        const pair = await tx.intensitySiteAction.findUnique({ where: k });
        if (!pair) { changes.push("show at Pussy is not possible here"); throw new DryRun(); }
        if (!pair.matrix) { await tx.intensitySiteAction.update({ where: k, data: { matrix: { rows: outer, cols: inner, cells: CELLS } as never } }); changes.push("+ matrix Outer labia × Inner labia at Pussy (draft cells, strongest +1.0)"); }
        changes.push(`+ Outer labia: ${OUTER.map(([o]) => o).join(" · ")}`, `+ Inner labia: ${INNER.map(([o]) => o).join(" · ")}`);

        // ── Lips… carried over ──
        const lips = await tx.intensityActionExtraGroup.findFirst({ where: { actionId: show.id, name: { startsWith: "Lips" } }, include: { options: true } });
        if (lips) {
          const outerId = new Map(OUTER.map(([o], i) => [o, outer[i]!])), innerId = new Map(INNER.map(([o], i) => [o, inner[i]!]));
          const map = new Map(lips.options.map((o) => { const m = FROM_LIPS[o.name]; return [o.id, m ? { ids: [outerId.get(m[0])!, innerId.get(m[1])!], unsure: m[2], name: o.name } : null] as const; }));
          const lipIds = lips.options.map((o) => o.id);
          const sentences = await tx.descriptionSentence.findMany({ where: { extraOptionIds: { hasSome: lipIds } }, select: { id: true, extraOptionIds: true, descriptionId: true, description: { select: { mediaItemId: true } } } });
          const counts = new Map<string, number>();
          const unsure = new Set<string>();
          for (const s of sentences) {
            const old = s.extraOptionIds.find((x) => lipIds.includes(x))!;
            const m = map.get(old);
            const next = [...s.extraOptionIds.filter((x) => !lipIds.includes(x)), ...(m?.ids ?? [])];
            await tx.descriptionSentence.update({ where: { id: s.id }, data: { extraOptionIds: next } });
            const label = m ? `${m.name} → ${FROM_LIPS[m.name]![0]} × ${FROM_LIPS[m.name]![1]}${m.unsure ? " (to-re-rate)" : ""}` : "unknown option dropped";
            counts.set(label, (counts.get(label) ?? 0) + 1);
            if (m?.unsure && s.description.mediaItemId) unsure.add(s.description.mediaItemId);
          }
          for (const [l, n] of counts) changes.push(`${l}: ${n}`);
          // templates that carry it
          for (const t of await tx.descriptionTemplate.findMany({ select: { id: true, name: true, draft: true } })) {
            const d = t.draft as { sentences?: { extraOptionIds?: string[] }[] };
            let hit = false;
            for (const s of d.sentences ?? []) {
              const old = (s.extraOptionIds ?? []).find((x) => lipIds.includes(x));
              if (!old) continue;
              hit = true;
              s.extraOptionIds = [...s.extraOptionIds!.filter((x) => !lipIds.includes(x)), ...(map.get(old)?.ids ?? [])];
            }
            if (hit) { await tx.descriptionTemplate.update({ where: { id: t.id }, data: { draft: d as never } }); changes.push(`template ${t.name}: Lips… carried over`); }
          }
          if (unsure.size) {
            const tagId = await ensureReRateTag(tx);
            await tx.mediaItemTag.createMany({ data: [...unsure].map((mediaItemId) => ({ mediaItemId, tagDefinitionId: tagId })), skipDuplicates: true });
            changes.push(`tagged to-re-rate: ${unsure.size} photos`);
          }
          await tx.intensityActionExtraGroup.delete({ where: { id: lips.id } });
          changes.push(`− the extra group ${lips.name}`);
          const cat = await loadSceneCatalogue(tx);
          for (const id of new Set(sentences.map((s) => s.descriptionId))) await writeDescriptionCacheInTx(tx, id, cat);
          changes.push(`re-derived ${new Set(sentences.map((s) => s.descriptionId)).size} descriptions`);
        }
        const now = await photoValues();
        moved = [...now].filter(([k2, v]) => before.has(k2) && before.get(k2) !== v).map(([k2, v]) => `${before.get(k2)} → ${v}`);
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) { await recomputeSphereValues(); changes.push(`references re-valued: ${(await recomputeTemplateValues()).count}`); }
    console.log(`# Labia matrix — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    for (const c of changes) console.log(`- ${c}`);
    const groups = new Map<string, number>();
    for (const m of moved) groups.set(m, (groups.get(m) ?? 0) + 1);
    console.log(`\n## Photo values that move: ${moved.length}\n`);
    for (const [k2, n] of [...groups].sort()) console.log(`- ${k2}: ${n}`);
  };

  if (TENANT === "default") await run();
  else await runWithTenant(TENANT, run);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
