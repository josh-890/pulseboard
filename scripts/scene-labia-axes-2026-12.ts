/**
 * Labia in three axes (decided with the user 2026-12-16): 1 Outer labia (closed · parted · yawning · wide open) ×
 * 2 Inner labia position — where the inner labia lie against the outer (hidden · in the gap · standing free · flared) —
 * as the MATRIX at show · Pussy, plus 3 Inner labia — what they do themselves (together · separated · arranged /
 * butterfly · open, a view into the entrance) — as an additive scale (option points). The old "Inner labia" mixed 2
 * and 3: its values are split. Draft cells and points — the optimiser calibrates them at the five anchors. Only data.
 *
 *     npx tsx scripts/scene-labia-axes-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-labia-axes-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}

const POSITION: [string, string][] = [
  ["hidden", "The inner labia are not visible"],
  ["in the gap", "Visible in the gap, flush with the outer labia"],
  ["standing free", "Out of the gap, standing free like a comb"],
  ["flared", "Fanned outward like wings, lying over the outer labia — fully exposed"],
];
/** what the inner labia do themselves: name, points, hint */
const INNER: [string, number, string][] = [
  ["together", 0, "Clinging together — not told apart"],
  ["separated", 0.1, "The two inner labia come apart from each other"],
  ["arranged", 0.2, "Laid apart on purpose — up to opened like a book (butterfly)"],
  ["open", 0.4, "Open so far that one sees into the entrance"],
];
const OUTER = ["closed", "parted", "yawning", "wide open"];
/** outer × position (draft) */
const CELLS: (number | null)[][] = [
  [0, 0.1, null, null],
  [0.1, 0.2, 0.3, null],
  [0.2, 0.3, 0.4, 0.5],
  [0.3, 0.4, 0.5, 0.6],
];
/** old "Inner labia" value → [position, inner] — arranged at a wide-open outer: flared */
const SPLIT: Record<string, [string, string | null]> = {
  hidden: ["hidden", null], visible: ["in the gap", "together"], "standing free": ["standing free", "together"],
  separated: ["standing free", "separated"], arranged: ["standing free", "arranged"], "view inside": ["standing free", "open"],
};

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  const { writeDescriptionCacheInTx, loadSceneCatalogue } = await import("../src/lib/services/scene-description-service");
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
        const [show, pussy] = await Promise.all([tx.intensityAction.findUnique({ where: { name: "show" }, select: { id: true } }), tx.intensitySite.findFirst({ where: { name: "Pussy" }, select: { id: true } })]);
        const outerG = show && await tx.intensityActionExtraGroup.findUnique({ where: { actionId_name: { actionId: show.id, name: "Outer labia" } }, include: { options: true } });
        const innerG = show && await tx.intensityActionExtraGroup.findUnique({ where: { actionId_name: { actionId: show.id, name: "Inner labia" } }, include: { options: true } });
        if (!show || !pussy || !outerG || !innerG) { changes.push("the labia groups are not here — run scene-labia-matrix first"); throw new DryRun(); }
        if (innerG.options.some((o) => o.name === "together")) { changes.push("already split — nothing to do"); throw new DryRun(); }

        // 2 · the position group
        const pos = await tx.intensityActionExtraGroup.create({ data: { actionId: show.id, name: "Inner labia position", hint: "Where the inner labia lie against the outer (D4–D6)", siteIds: innerG.siteIds, stepIds: innerG.stepIds, withWhat: [], sortOrder: innerG.sortOrder } });
        await tx.intensityActionExtraGroup.update({ where: { id: innerG.id }, data: { sortOrder: innerG.sortOrder + 1, hint: "What the inner labia do themselves (D4–D6)" } });
        const posId = new Map<string, string>();
        for (const [i, [n, h]] of POSITION.entries()) posId.set(n, (await tx.intensityActionExtraOption.create({ data: { groupId: pos.id, name: n, hint: h, points: 0, sortOrder: i }, select: { id: true } })).id);
        changes.push(`+ Inner labia position: ${POSITION.map(([n]) => n).join(" · ")}`);

        // 3 · the inner labia themselves: keep separated / arranged, "view inside" → open, + together
        const old = new Map(innerG.options.map((o) => [o.name, o.id]));
        const innerId = new Map<string, string>();
        for (const [i, [n, points, hint]] of INNER.entries()) {
          const keep = old.get(n === "open" ? "view inside" : n);
          if (keep) { await tx.intensityActionExtraOption.update({ where: { id: keep }, data: { name: n, points, hint, sortOrder: i } }); innerId.set(n, keep); }
          else innerId.set(n, (await tx.intensityActionExtraOption.create({ data: { groupId: innerG.id, name: n, hint, points, sortOrder: i }, select: { id: true } })).id);
        }
        changes.push(`Inner labia: ${INNER.map(([n, p]) => `${n} ${p ? `+${p}` : "0"}`).join(" · ")}`);

        // the matrix: outer × position
        const outerId = new Map(outerG.options.map((o) => [o.name, o.id]));
        await tx.intensitySiteAction.update({ where: { siteId_actionId: { siteId: pussy.id, actionId: show.id } }, data: { matrix: { rows: OUTER.map((n) => outerId.get(n)!), cols: POSITION.map(([n]) => posId.get(n)!), cells: CELLS } as never } });
        changes.push("matrix: Outer labia × Inner labia position (draft cells, strongest +0.6)");

        // split the old values — sentences and template drafts
        const oldIds = new Map([...old].filter(([n]) => n in SPLIT).map(([n, id]) => [id, n]));
        const split = (ids: string[]): string[] => {
          const was = ids.find((x) => oldIds.has(x));
          if (!was) return ids;
          const [p, inn] = SPLIT[oldIds.get(was)!]!;
          const wide = ids.includes(outerId.get("wide open") ?? "");
          const position = inn === "arranged" && wide ? "flared" : p;
          const kept = ids.filter((x) => x !== was && ![...innerId.values()].includes(x));
          return [...kept, posId.get(position)!, ...(inn ? [innerId.get(inn)!] : [])];
        };
        const touched = new Set<string>();
        const counts = new Map<string, number>();
        for (const s of await tx.descriptionSentence.findMany({ where: { extraOptionIds: { hasSome: [...oldIds.keys()] } }, select: { id: true, extraOptionIds: true, descriptionId: true } })) {
          const name = oldIds.get(s.extraOptionIds.find((x) => oldIds.has(x))!)!;
          await tx.descriptionSentence.update({ where: { id: s.id }, data: { extraOptionIds: split(s.extraOptionIds) } });
          counts.set(name, (counts.get(name) ?? 0) + 1);
          touched.add(s.descriptionId);
        }
        for (const [n, c] of counts) changes.push(`sentences ${n} → ${SPLIT[n]![0]} · ${SPLIT[n]![1] ?? "—"}: ${c}`);
        for (const t of await tx.descriptionTemplate.findMany({ select: { id: true, name: true, draft: true } })) {
          const d = t.draft as { sentences?: { extraOptionIds?: string[] }[] };
          let hit = false;
          for (const s of d.sentences ?? []) { const next = split(s.extraOptionIds ?? []); if (next !== (s.extraOptionIds ?? [])) { s.extraOptionIds = next; hit = true; } }
          if (hit) { await tx.descriptionTemplate.update({ where: { id: t.id }, data: { draft: d as never } }); changes.push(`template ${t.name}: split`); }
        }
        // the values that mixed both go
        for (const n of ["hidden", "visible", "standing free"]) { const id = old.get(n); if (id) await tx.intensityActionExtraOption.delete({ where: { id } }); }
        changes.push("− Inner labia: hidden · visible · standing free (now positions)");
        const cat = await loadSceneCatalogue(tx);
        for (const id of touched) await writeDescriptionCacheInTx(tx, id, cat);
        changes.push(`re-derived ${touched.size} descriptions`);

        const now = await photoValues();
        moved = [...now].filter(([k, v]) => before.has(k) && before.get(k) !== v).map(([k, v]) => `${before.get(k)} → ${v}`);
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) { await recomputeSphereValues(); changes.push(`references re-valued: ${(await recomputeTemplateValues()).count}`); }
    console.log(`# Labia in three axes — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    for (const c of changes) console.log(`- ${c}`);
    const groups = new Map<string, number>();
    for (const m of moved) groups.set(m, (groups.get(m) ?? 0) + 1);
    console.log(`\n## Photo values that move: ${moved.length}\n`);
    for (const [k, n] of [...groups].sort()) console.log(`- ${k}: ${n}`);
  };

  if (TENANT === "default") await run();
  else await runWithTenant(TENANT, run);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
