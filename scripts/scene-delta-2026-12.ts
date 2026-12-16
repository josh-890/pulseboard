/**
 * Delta (decided with the user 2026-12-16): the port "Delta" (pussy, perineum and anus in one view) took show with a
 * flat +1.5 and none of the two ports' own modifiers (the labia axes at Pussy, the anus premium) — Delta D5 came out
 * above D7. Now: what is shown is two sentences, show Pussy Dx + show Anus Dx, each with its own modifiers; that the
 * triangle is the picture's subject is the photo's FOCUS — Delta stays as a focus target only (+0.3, below the anus's
 * +0.5: the broader region). The photos that showed Delta are carried over and tagged to-re-rate (the labia axes are
 * still open). "Showing mound" gets its own port Mons (the mons pubis, show only, 0) — it pointed at Delta.
 * Only data. Dry run by default.
 *
 *     npx tsx scripts/scene-delta-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-delta-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const FOCUS = 0.3;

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
        const [delta, pussy, anus, show] = await Promise.all([
          tx.intensitySite.findFirst({ where: { name: "Delta" } }), tx.intensitySite.findFirst({ where: { name: "Pussy" }, select: { id: true } }),
          tx.intensitySite.findFirst({ where: { name: "Anus" }, select: { id: true } }), tx.intensityAction.findUnique({ where: { name: "show" }, select: { id: true } }),
        ]);
        if (!delta || !pussy || !anus || !show) { changes.push("Delta, Pussy, Anus or show missing — nothing to do"); throw new DryRun(); }

        // Mons — "Showing mound" moves there
        let mons = await tx.intensitySite.findFirst({ where: { name: "Mons" }, select: { id: true } });
        if (!mons) {
          mons = await tx.intensitySite.create({ data: { name: "Mons", owner: "WOMAN", area: delta.area, closeness: "GENITAL", description: "The mons pubis — the mound above the pussy; shown only", sortOrder: delta.sortOrder }, select: { id: true } });
          await tx.intensitySiteAction.create({ data: { siteId: mons.id, actionId: show.id, points: 0 } });
          changes.push("+ port Mons (the mons pubis, show only, 0)");
        }
        for (const n of await tx.intensitySentenceName.findMany({ where: { toSiteIds: { has: delta.id } }, select: { id: true, name: true, toSiteIds: true } })) {
          await tx.intensitySentenceName.update({ where: { id: n.id }, data: { toSiteIds: n.toSiteIds.map((x) => (x === delta.id ? mons!.id : x)) } });
          changes.push(`name ${n.name}: Delta → Mons`);
        }

        // the sentences that showed Delta → show Pussy + show Anus; the description's focus → Delta (where none is set)
        const shown = await tx.descriptionSentence.findMany({ where: { toSiteId: delta.id, actionId: show.id }, include: { description: { select: { id: true, mediaItemId: true, focusSiteId: true } } } });
        const touched = new Set<string>();
        const photos = new Set<string>();
        for (const s of shown) {
          const { id, description, ...rest } = s;
          const base = { ...rest, toSiteId: pussy.id, extraOptionIds: [] as string[] };
          await tx.descriptionSentence.update({ where: { id }, data: { toSiteId: pussy.id, extraOptionIds: [] } });
          const { createdAt: _c, sortOrder, ...copy } = base as typeof base & { createdAt?: Date };
          void _c;
          await tx.descriptionSentence.create({ data: { ...copy, toSiteId: anus.id, sortOrder: sortOrder + 1 } as never });
          if (!description.focusSiteId && s.toContributionId) await tx.photoDescription.update({ where: { id: description.id }, data: { focusContributionId: s.toContributionId, focusSiteId: delta.id } });
          touched.add(description.id);
          if (description.mediaItemId) photos.add(description.mediaItemId);
        }
        changes.push(`sentences show Delta → show Pussy + show Anus: ${shown.length} (focus Delta set where none was)`);
        // templates that show Delta
        for (const t of await tx.descriptionTemplate.findMany({ select: { id: true, name: true, draft: true } })) {
          const d = t.draft as { sentences?: Record<string, unknown>[]; focus?: { w: string; siteId: string } | null };
          if (!(d.sentences ?? []).some((s) => s.toSiteId === delta.id && s.actionId === show.id)) continue;
          const next: Record<string, unknown>[] = [];
          for (const s of d.sentences ?? []) {
            if (s.toSiteId === delta.id && s.actionId === show.id) { next.push({ ...s, toSiteId: pussy.id, extraOptionIds: [] }, { ...s, toSiteId: anus.id, extraOptionIds: [] }); if (!d.focus && (s.to as { w?: string })?.w) d.focus = { w: (s.to as { w: string }).w, siteId: delta.id }; }
            else next.push(s);
          }
          d.sentences = next;
          await tx.descriptionTemplate.update({ where: { id: t.id }, data: { draft: d as never } });
          changes.push(`template ${t.name}: Delta → Pussy + Anus, focus Delta`);
        }
        // Delta: a focus only
        await tx.intensitySiteAction.deleteMany({ where: { siteId: delta.id, actionId: show.id } });
        await tx.intensitySite.update({ where: { id: delta.id }, data: { focusPoints: FOCUS, description: "The triangle pussy – perineum – anus as the picture's subject — a focus only (show Pussy and Anus each)" } });
        changes.push(`Delta: no longer shown (was +1.5) — a focus of +${FOCUS}`);
        if (photos.size) {
          const tagId = await ensureReRateTag(tx);
          await tx.mediaItemTag.createMany({ data: [...photos].map((mediaItemId) => ({ mediaItemId, tagDefinitionId: tagId })), skipDuplicates: true });
          changes.push(`tagged to-re-rate: ${photos.size} photos (their labia axes are open)`);
        }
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
    console.log(`# Delta → Pussy + Anus + focus — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
