/**
 * Relation from the people (2026-12-03, Relation round step 3): the Relation
 * extras set on a woman's session — Life partner, Anonymous, Family, Sibling /
 * Twin — are now said where they belong: per man (the panel's Men on camera
 * row) or between women (the Connections, counting in acts they do together).
 * This takes the old ones over where it is clear, and lists the rest:
 *
 *   - men on camera and no woman of the session she has a counting relation
 *     with → the extra goes to every man there without a relation (M1 …), and
 *     leaves her session extras;
 *   - a woman of the session she has a counting relation with, worth the same
 *     extra → the Connections say it already: it leaves her session extras;
 *   - anything else (no men said, a different relation, an act's own extra)
 *     → the work list, to be done by hand; it keeps counting until then.
 *
 *     npx tsx scripts/intensity-relation-extras.ts xpulse            # dry run
 *     npx tsx scripts/intensity-relation-extras.ts xpulse --apply
 *     npx tsx scripts/intensity-relation-extras.ts --dev [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");
if (!TENANT) {
  console.error("usage: npx tsx scripts/intensity-relation-extras.ts <tenant> [--apply] | --dev [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { relationsAmong } = await import("../src/lib/services/intensity-service");
  const { LEAD_ROLE } = await import("../src/lib/services/session-contributors");
  await runWithTenant(TENANT, async () => {
    const group = await prisma.intensityExtraGroup.findUnique({ where: { name: "Relation" }, select: { id: true } });
    console.log(`# Relation extras → the people — ${TENANT} — ${apply ? "APPLIED" : "dry run (nothing changed)"} — ${new Date().toISOString().slice(0, 16)}\n`);
    if (!group) {
      console.log("No extra group called Relation — nothing to do.");
      return;
    }
    const who = (c: { person: { icgId: string; aliases: { name: string }[] } }) => `${c.person.aliases[0]?.name ?? "?"} (${c.person.icgId})`;
    const select = {
      id: true,
      sessionId: true,
      session: { select: { name: true, menOnCamera: true, men: { select: { position: true, relationExtraId: true } } } },
      person: { select: { id: true, icgId: true, aliases: { where: { isCommon: true }, take: 1, select: { name: true } } } },
    } as const;
    const set = await prisma.contributionExtra.findMany({
      where: { extra: { groupId: group.id } },
      select: { extraId: true, extra: { select: { name: true } }, contribution: { select } },
    });
    const own = await prisma.contributionActExtra.findMany({
      where: { mode: "ADD", extra: { groupId: group.id } },
      select: { extra: { select: { name: true } }, contributionAct: { select: { act: { select: { name: true } }, contribution: { select } } } },
    });

    const moved: string[] = [];
    const dropped: string[] = [];
    const work: string[] = [];
    for (const x of set) {
      const c = x.contribution;
      const label = `${c.session.name} · ${who(c)} · ${x.extra.name}`;
      const leads = await prisma.sessionContribution.findMany({ where: { sessionId: c.sessionId, roleDefinition: LEAD_ROLE }, select: { personId: true } });
      const mine = (await relationsAmong([...new Set([c.person.id, ...leads.map((l) => l.personId)])])).get(c.person.id) ?? [];
      const men = c.session.menOnCamera ?? 0;
      if (mine.length === 0 && men > 0) {
        const free = Array.from({ length: men }, (_, i) => i + 1).filter((n) => !c.session.men.some((m) => m.position === n && m.relationExtraId));
        moved.push(`${label} → ${free.length ? free.map((n) => `M${n}`).join(", ") : "the men have one already"}`);
        if (apply) {
          await prisma.$transaction([
            ...free.map((position) =>
              prisma.sessionMan.upsert({
                where: { sessionId_position: { sessionId: c.sessionId, position } },
                create: { sessionId: c.sessionId, position, relationExtraId: x.extraId },
                update: { relationExtraId: x.extraId },
              }),
            ),
            prisma.contributionExtra.delete({ where: { contributionId_extraId: { contributionId: c.id, extraId: x.extraId } } }),
          ]);
        }
      } else if (mine.some((r) => r.extraId === x.extraId)) {
        dropped.push(`${label} — the Connections say it`);
        if (apply) await prisma.contributionExtra.delete({ where: { contributionId_extraId: { contributionId: c.id, extraId: x.extraId } } });
      } else {
        work.push(
          `${label} — ${men === 0 ? "no men on camera said" : "men on camera and a relation to a woman here"}${mine.length ? "" : "; no counting relation in the Connections"}`,
        );
      }
    }
    for (const x of own) work.push(`${x.contributionAct.contribution.session.name} · ${who(x.contributionAct.contribution)} · ${x.contributionAct.act.name}: own extra ${x.extra.name}`);

    const list = (title: string, rows: string[]) => {
      console.log(`## ${title} (${rows.length})\n`);
      for (const r of rows) console.log(`- ${r}`);
      if (rows.length === 0) console.log("—");
      console.log("");
    };
    list("To the men", moved);
    list("Said by the Connections", dropped);
    list("By hand — keeps counting until then", work);
    if (!apply && moved.length + dropped.length) console.log("Nothing was changed — run with --apply.");
  });
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
