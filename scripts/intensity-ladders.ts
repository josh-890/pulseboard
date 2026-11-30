/**
 * Intensity ladders (2026-12-01): the eleven ladders of the overview "Intensity
 * Act Ladders" (grilling round 2) — created with their colour and order, and
 * the acts put on them by column and name. Acts already on a ladder keep it;
 * acts not named here stay without one (the report lists them).
 *
 *     npx tsx scripts/intensity-ladders.ts xpulse            # dry run
 *     npx tsx scripts/intensity-ladders.ts xpulse --apply
 *     npx tsx scripts/intensity-ladders.ts --dev [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");
if (!TENANT || TENANT === "pulse") {
  console.error("usage: npx tsx scripts/intensity-ladders.ts xpulse [--apply] | --dev [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });

const LADDERS: { name: string; color: string; acts: Record<string, string[]> }[] = [
  { name: "Nudity", color: "orange", acts: { Solo: ["Lingerie", "Topless", "Implied Nude", "Nude Posing"] } },
  { name: "Display", color: "rose", acts: { Solo: ["Crotch Shot", "Visible", "Showing", "Exhibiting"] } },
  {
    name: "Hand",
    color: "blue",
    acts: {
      Solo: ["Unfolding", "Insertion", "Opening", "Stretching Open", "Experimenting"],
      Partner: ["Unfolding", "Insertion", "Opening", "Stretching Open", "Experimenting"],
    },
  },
  { name: "Stimulation", color: "fuchsia", acts: { Solo: ["Stimulation"], Partner: ["Stimulation"] } },
  { name: "Body limit", color: "teal", acts: { Solo: ["Extreme Insertion", "Fisting", "Gaping", "Prolapse"], Partner: ["Extreme Insertion", "Fisting"] } },
  { name: "Disgust", color: "yellow", acts: { Solo: ["Pissing"], Partner: ["Rimming", "Pissing", "Ass to Mouth"] } },
  { name: "Closeness", color: "lime", acts: { Partner: ["Touching", "Kissing", "Light Petting"] } },
  { name: "Partner sex", color: "indigo", acts: { Partner: ["Cunnilingus", "Handjob", "Blowjob", "Sex", "Deepthroat", "Facefuck", "Rough Sex"] } },
  { name: "Finish", color: "amber", acts: { Partner: ["Cumshot", "Creampie"] } },
  { name: "Several at once", color: "slate", acts: { Group: ["Spitroast", "Double Penetration", "Gangbang", "Bukkake"] } },
  {
    name: "Control & Dignity",
    color: "red",
    acts: { "Control & Dignity": ["Rough Treatment", "Forced Orgasm", "Severe Treatment", "Humiliation", "Degradation"] },
  },
];

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  await runWithTenant(TENANT, async () => {
    console.log(`${apply ? "Applying" : "Dry run —"} ladders on ${TENANT}`);
    const acts = await prisma.intensityAct.findMany({ select: { id: true, name: true, ladderId: true, scenario: { select: { name: true } } } });
    const byKey = new Map(acts.map((a) => [`${a.scenario.name}|${a.name}`, a]));
    const named = new Set<string>();
    for (const [i, l] of LADDERS.entries()) {
      const existing = await prisma.intensityLadder.findUnique({ where: { name: l.name } });
      const ladder = existing ?? (apply ? await prisma.intensityLadder.create({ data: { name: l.name, color: l.color, sortOrder: i } }) : null);
      const put: string[] = [];
      for (const [scenario, names] of Object.entries(l.acts)) {
        for (const name of names) {
          const key = `${scenario}|${name}`;
          named.add(key);
          const act = byKey.get(key);
          if (!act) {
            console.log(`  ! ${scenario} · ${name} — not in the catalogue`);
            continue;
          }
          if (act.ladderId) continue;
          put.push(`${scenario} · ${name}`);
          if (apply && ladder) await prisma.intensityAct.update({ where: { id: act.id }, data: { ladderId: ladder.id } });
        }
      }
      console.log(`- ${l.name} (${l.color})${existing ? " — exists" : ""}: ${put.length ? put.join(", ") : "nothing new"}`);
    }
    const left = acts.filter((a) => !named.has(`${a.scenario.name}|${a.name}`) && !a.ladderId);
    if (left.length) console.log(`Without a ladder: ${left.map((a) => `${a.scenario.name} · ${a.name}`).join(", ")}`);
    console.log(apply ? "Done." : "Nothing changed — run with --apply.");
  });
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
