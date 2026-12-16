/**
 * Removes template-valuation sandboxes that were committed by mistake (2026-12-16): scripts that called
 * valueTemplatesInTx inside a transaction they then committed (--apply) left "SANDBOX-… template values" sessions with
 * their people, photo copies, descriptions and acts. The photo copies share the storage keys of a real photo — they are
 * removed by SQL only, never through the app's delete (which would delete the real photo's files). Dry run by default.
 *
 *     npx tsx scripts/cleanup-sandbox-leaks-2026-12.ts <tenant|default> [--apply]
 */
import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) { console.error("usage: npx tsx scripts/cleanup-sandbox-leaks-2026-12.ts <tenant|default> [--apply]"); process.exit(1); }
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });
class DryRun extends Error {}

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { cascadeHardDeleteMediaItems } = await import("../src/lib/services/cascade-helpers");
  const { recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  const run = async () => {
    const out: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const sessions = (await tx.session.findMany({ where: { name: { startsWith: "SANDBOX-" }, AND: { name: { endsWith: " template values" } } }, select: { id: true } })).map((s) => s.id);
        const persons = (await tx.person.findMany({ where: { icgId: { startsWith: "SANDBOX-" } }, select: { id: true } })).map((p) => p.id);
        // a sandbox person is only in sandbox sessions — otherwise stop
        const elsewhere = await tx.sessionContribution.count({ where: { personId: { in: persons }, sessionId: { notIn: sessions } } });
        if (elsewhere) { out.push(`STOP: ${elsewhere} contributions of SANDBOX persons outside sandbox sessions`); throw new DryRun(); }
        const media = (await tx.mediaItem.findMany({ where: { sessionId: { in: sessions } }, select: { id: true } })).map((m) => m.id);
        const acts = await tx.photoAct.deleteMany({ where: { sessionId: { in: sessions } } });
        await tx.descriptionBlock.deleteMany({ where: { description: { sessionId: { in: sessions } } } });
        const desc = await tx.photoDescription.deleteMany({ where: { sessionId: { in: sessions } } });
        await tx.sessionScene.deleteMany({ where: { sessionId: { in: sessions } } });
        if (media.length) await cascadeHardDeleteMediaItems(tx, media); // records only — no storage file is touched here
        await tx.sessionContribution.deleteMany({ where: { sessionId: { in: sessions } } });
        await tx.sessionMan.deleteMany({ where: { sessionId: { in: sessions } } });
        await tx.session.deleteMany({ where: { id: { in: sessions } } });
        await tx.personAlias.deleteMany({ where: { personId: { in: persons } } });
        await tx.person.deleteMany({ where: { id: { in: persons } } });
        out.push(`sessions ${sessions.length} · persons ${persons.length} · photo copies ${media.length} · descriptions ${desc.count} · acts ${acts.count} (storage untouched)`);
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) { if (!(e instanceof DryRun)) throw e; }
    if (apply) { await recomputeSphereValues(); out.push("values recomputed"); }
    console.log(`# sandbox leaks — ${TENANT} — ${apply ? "APPLIED" : "dry run"}`);
    for (const l of out) console.log(`- ${l}`);
  };
  if (TENANT === "default") await run(); else await runWithTenant(TENANT, run);
  process.exit(0);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
