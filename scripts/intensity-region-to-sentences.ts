/**
 * Region into sentences (2026-12-10): on strands that read sentences the card no longer offers the modifiers the
 * sentences replace (Region, Depth, …) — an act still holding one carried it invisibly, and it could not be changed.
 * This step carries a Display Region into her show sentence (Pussy, Anus, Breasts; Delta = Pussy + Anus) where she has
 * no display sentence yet, and removes every such option. The rule is the card's own (`normalise`).
 *
 * The dry run does it inside a transaction and rolls it back; its report lists every act and every value that moves.
 *
 *     npx tsx scripts/intensity-region-to-sentences.ts --dev [--apply]
 *     npx tsx scripts/intensity-region-to-sentences.ts xpulse [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");
if (!TENANT) {
  console.error("usage: npx tsx scripts/intensity-region-to-sentences.ts <tenant> [--apply] | --dev [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });

class DryRun extends Error {}

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSpheresCatalog } = await import("../src/lib/services/intensity-spheres-catalog-service");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  const { fromRow, normalise, REGION_SITES, REPLACED_BY_CONTACTS } = await import("../src/components/intensity/rating-card/rating-card-model");
  await runWithTenant(TENANT, async () => {
    const cat = await getSpheresCatalog();
    const strands = cat.strands.filter((s) => s.usesContacts);
    const hiddenIds = new Set(strands.flatMap((s) => s.modifiers.filter((m) => REPLACED_BY_CONTACTS.has(m.name)).flatMap((m) => m.options.map((o) => o.id))));
    const lines: string[] = [];
    const conditionLines: string[] = [];
    let moves: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const acts = await tx.photoAct.findMany({
          where: { strandId: { in: strands.map((s) => s.id) }, options: { some: { optionId: { in: [...hiddenIds] } } } },
          include: { participants: { include: { options: { select: { optionId: true } } } }, men: { select: { position: true } }, options: { select: { optionId: true } }, fills: true, contacts: { orderBy: { sortOrder: "asc" } } },
        });
        const sessions = [...new Set(acts.map((a) => a.sessionId))];
        const valuesOf = async () => {
          const m = new Map<string, number>();
          for (const rows of (await getSphereValues(sessions, tx)).values()) for (const r of rows) for (const a of r.acts) m.set(`${a.photoActId}|${r.contributionId}`, a.value);
          return m;
        };
        const before = await valuesOf();
        // first: a modifier offered "when Region … is chosen" is offered "when a sentence is at …" — else it would
        // never show where Region is gone (Lips … on Display)
        const PUSSY_PARTS = ["Pussy", "Inner labia", "Outer labia", "Clitoris"];
        const siteIdOf = (n: string) => cat.contacts.sites.find((x) => x.name === n)?.id;
        for (const s of strands) for (const m of s.modifiers) {
          if (!m.conditions.some((c) => c.kind === "option" && c.optionIds.some((id) => hiddenIds.has(id)))) continue;
          const next = m.conditions.map((c) => {
            if (c.kind !== "option" || !c.optionIds.some((id) => hiddenIds.has(id))) return c;
            const names = c.optionIds.flatMap((id) => { const o = s.modifiers.flatMap((x) => x.options).find((x) => x.id === id); return o ? (REGION_SITES[o.name] ?? []) : []; });
            // a pussy region asks for the pussy and its parts — not the anus a Delta also shows
            const all = names.includes("Pussy") ? PUSSY_PARTS : [...new Set(names)];
            return { kind: "site" as const, siteIds: all.map(siteIdOf).filter((x): x is string => !!x) };
          });
          await tx.intensityModifier.update({ where: { id: m.id }, data: { conditions: next as unknown as object } });
          conditionLines.push(`${s.name} · ${m.name}: offered when a sentence is at ${next.flatMap((c) => (c.kind === "site" ? c.siteIds : [])).map((id) => cat.contacts.sites.find((x) => x.id === id)?.name).join(", ")}`);
        }

        for (const a of acts) {
          const state = fromRow(a);
          const next = normalise(cat, state);
          const added = (next.contacts ?? []).slice((state.contacts ?? []).length);
          const dropped = a.options.filter((o) => hiddenIds.has(o.optionId)).map((o) => o.optionId);
          await tx.photoActOption.deleteMany({ where: { photoActId: a.id, optionId: { in: dropped } } });
          for (const [i, c] of added.entries()) {
            await tx.photoActContact.create({ data: {
              photoActId: a.id, sortOrder: a.contacts.length + i, siteId: c.siteId, actionId: c.actionId, objectId: c.objectId ?? null, instrument: c.instrument ?? null, extraOptionIds: c.extraOptionIds ?? [],
              actorContributionId: "contributionId" in c.actor ? c.actor.contributionId : null, actorManPosition: "manPosition" in c.actor ? c.actor.manPosition : null,
              targetContributionId: "contributionId" in c.target ? c.target.contributionId : null, targetManPosition: "manPosition" in c.target ? c.target.manPosition : null,
            } });
          }
          const name = (id: string) => cat.strands.flatMap((s) => s.modifiers.flatMap((m) => m.options.map((o) => ({ id: o.id, n: `${m.name}: ${o.name}` })))).find((x) => x.id === id)?.n ?? id;
          const site = (id: string) => cat.contacts.sites.find((x) => x.id === id)?.name ?? id;
          lines.push(`act ${a.id.slice(-6)} · removed ${dropped.map(name).join(", ")}${added.length ? ` · + show at ${added.map((c) => site(c.siteId)).join(", ")}` : " · (she already has a display sentence)"}`);
        }
        const after = await valuesOf();
        moves = [...after].filter(([k, v]) => before.get(k) !== v).map(([k, v]) => `act ${k.split("|")[0]!.slice(-6)}: ${before.get(k)} → ${v}`);
        if (!apply) throw new DryRun();
      }, { timeout: 600_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) await recomputeSphereValues();
    console.log(`# Region into sentences — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    console.log(`## Modifier conditions (${conditionLines.length})\n`);
    for (const l of conditionLines) console.log(`- ${l}`);
    console.log(`\n## Acts (${lines.length})\n`);
    for (const l of lines) console.log(`- ${l}`);
    console.log(`\n## Values that move (${moves.length})\n`);
    for (const m of moves) console.log(`- ${m}`);
    if (!apply) console.log("\nNothing was changed — run with --apply.");
  });
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
