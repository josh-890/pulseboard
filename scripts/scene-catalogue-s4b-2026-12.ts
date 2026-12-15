/**
 * Scene-description S4b (2026-12-15, decided with the user after the verb analysis): the input verbs told from the
 * other side (stored in the canonical form, the side that acted leading) and the starting names — patterns on the
 * canonical sentence. The user keeps both in Settings › … › Places & actions (Actions · Names). Nothing reads them for
 * values: no act value may move (checked). Dry run by default.
 *
 *     npx tsx scripts/scene-catalogue-s4b-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-catalogue-s4b-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}

type Lead = "SOURCE" | "TARGET" | "BOTH" | null;
/** input verb, description, done by (means), at (takes), stored as, at which ports it turns, depth it gives */
const INVERSES: [string, string, string[], string[], string, string[], string | null][] = [
  ["suck", "", [], [], "insert", ["Penis"], null],
  ["deepthroat", "She takes him into her throat", ["Mouth"], ["Penis"], "insert", ["Penis"], "maxed out"],
  ["ride", "She rides him — she leads", ["Pussy", "Anus"], ["Penis"], "insert", ["Penis"], null],
  ["take", "She takes it in — she leads", ["Mouth", "Pussy", "Anus"], ["Hand", "Penis", "Feet"], "insert", ["Hand", "Penis", "Feet"], null],
  ["sit on", "She sits on his face — she leads", ["Pussy", "Anus"], ["His mouth"], "lick", ["His mouth"], null],
];
/** name, aliases, verb, with (means ports), sizes, object, at (target ports), leads, another person, depth */
const NAMES: [string, string[], string, string[], string[], string | null, string[], Lead, boolean | null, string | null][] = [
  ["Deepthroat", [], "insert", ["Penis"], [], "none", ["Mouth"], "TARGET", null, "maxed out"],
  ["Blowjob", [], "insert", ["Penis"], [], "none", ["Mouth"], "TARGET", null, null],
  ["Facefuck", [], "insert", ["Penis"], [], "none", ["Mouth"], "SOURCE", null, null],
  ["Riding", [], "insert", ["Penis"], [], "none", ["Pussy", "Anus"], "TARGET", null, null],
  ["Vaginal sex", [], "insert", ["Penis"], [], "none", ["Pussy"], null, null, null],
  ["Anal sex", [], "insert", ["Penis"], [], "none", ["Anus"], null, null, null],
  ["Fingering", [], "insert", ["Hand"], ["1 finger", "2 fingers", "3 fingers", "4 fingers"], "none", ["Pussy", "Anus"], null, null, null],
  ["Fisting", [], "insert", ["Hand"], ["fist", "two hands"], "none", ["Pussy", "Anus"], null, null, null],
  ["Toying", [], "insert", [], [], "held", ["Pussy", "Anus"], null, null, null],
  ["Strap-on", [], "insert", [], [], "worn", ["Pussy", "Anus"], null, null, null],
  ["Pegging", [], "insert", [], [], "worn", ["His anus"], null, null, null],
  ["Cunnilingus", [], "lick", ["Mouth", "His mouth"], [], null, ["Pussy", "Clitoris", "Inner labia", "Outer labia"], null, null, null],
  ["Facesitting", [], "lick", ["His mouth"], [], null, ["Pussy", "Anus"], "TARGET", null, null],
  ["Anilingus", ["Rimming"], "lick", ["Mouth", "His mouth"], [], null, ["Anus", "His anus"], null, null, null],
  ["Kiss", [], "kiss", ["Mouth", "His mouth"], [], null, ["Mouth", "His mouth"], null, null, null],
  ["Petting", [], "touch", ["Hand"], [], null, ["Breasts"], null, null, null],
  ["Handjob", [], "touch", ["Hand"], [], null, ["Penis"], null, true, null],
  ["Footjob", [], "touch", ["Feet"], [], null, ["Penis"], null, null, null],
  ["Tribbing", ["Scissoring"], "touch", ["Pussy"], [], null, ["Pussy"], null, true, null],
  ["Spreading pussy", [], "spread", ["Hand"], [], null, ["Pussy"], null, null, null],
  ["Spanking", [], "slap", ["Hand"], [], null, ["Buttocks"], null, null, null],
  ["Facial", [], "ejaculates", ["Penis"], [], null, ["Face"], null, null, null],
  ["Creampie", [], "ejaculates", ["Penis"], [], null, ["Pussy", "Anus"], null, null, null],
  ["Golden shower", [], "lets go", ["Urethra", "Penis"], [], null, [], null, true, null],
];

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");

  const run = async () => {
    const changes: { area: string; line: string }[] = [];
    const note = (area: string, line: string) => changes.push({ area, line });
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

        const site = new Map((await tx.intensitySite.findMany({ select: { id: true, name: true } })).map((x) => [x.name, x.id]));
        const sid = (n: string) => { const v = site.get(n); if (!v) throw new Error(`no port ${n}`); return v; };
        const action = async (n: string) => (await tx.intensityAction.findUnique({ where: { name: n } }))?.id ?? null;

        // ── input verbs told from the other side ──
        let order = (await tx.intensityAction.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0;
        for (const [name, desc, means, takes, canonical, at, depth] of INVERSES) {
          let id = await action(name);
          if (!id) {
            id = (await tx.intensityAction.create({ data: { name, description: desc, sortOrder: ++order } })).id;
            note("Input verbs", `+ ${name}`);
          }
          const canonId = await action(canonical);
          if (!canonId) throw new Error(`no verb ${canonical}`);
          for (const m of means) {
            const had = await tx.intensitySiteMeans.findUnique({ where: { siteId_actionId: { siteId: sid(m), actionId: id } } });
            if (!had) { await tx.intensitySiteMeans.create({ data: { siteId: sid(m), actionId: id } }); note("Input verbs", `${name}: by ${m}`); }
          }
          for (const t of takes) {
            const had = await tx.intensitySiteAction.findUnique({ where: { siteId_actionId: { siteId: sid(t), actionId: id } } });
            if (!had) { await tx.intensitySiteAction.create({ data: { siteId: sid(t), actionId: id, points: 0 } }); note("Input verbs", `${name}: at ${t} (0 points — stored as ${canonical})`); }
          }
          const cur = await tx.intensityAction.findUniqueOrThrow({ where: { id } });
          const atIds = at.map(sid);
          if (cur.inverseOfId !== canonId || JSON.stringify(cur.inverseAtSiteIds) !== JSON.stringify(atIds) || cur.inverseDepth !== depth) {
            await tx.intensityAction.update({ where: { id }, data: { inverseOfId: canonId, inverseAtSiteIds: atIds, inverseDepth: depth } });
            note("Inverses", `${name} at ${at.join("/")} → ${canonical}${depth ? ` + ${depth}` : ""}, the side that acted leads`);
          }
        }

        // ── names ──
        for (const [i, [name, aliases, verb, withPorts, sizes, object, at, leads, other, depth]] of NAMES.entries()) {
          if (await tx.intensitySentenceName.findUnique({ where: { name } })) continue;
          const actionId = await action(verb);
          if (!actionId) throw new Error(`no verb ${verb}`);
          await tx.intensitySentenceName.create({
            data: { name, aliases, actionId, fromSiteIds: withPorts.map(sid), sizes, object, toSiteIds: at.map(sid), leads, otherPerson: other, depth, sortOrder: i },
          });
          note("Names", `+ ${name}${aliases.length ? ` (also ${aliases.join(", ")})` : ""}: ${verb}${withPorts.length ? ` with ${withPorts.join("/")}` : ""}${sizes.length ? ` ${sizes.join("/")}` : ""}${object ? ` · object ${object}` : ""}${at.length ? ` at ${at.join("/")}` : ""}${leads ? ` · ● ${leads.toLowerCase()}` : ""}${other != null ? (other ? " · another person" : " · herself") : ""}${depth ? ` · ${depth}` : ""}`);
        }

        const after = await valuesOf();
        moved = [...after].filter(([k, v]) => before.get(k) !== v).map(([k, v]) => `${k}: ${before.get(k)} → ${v}`);
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) await recomputeSphereValues();
    console.log(`# Scene catalogue S4b — names and inverse verbs — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    if (!changes.length) console.log("Nothing to do — the starting stock is in place.\n");
    for (const area of [...new Set(changes.map((c) => c.area))]) {
      const lines = changes.filter((c) => c.area === area);
      console.log(`## ${area} (${lines.length})\n`);
      for (const c of lines) console.log(`- ${c.line}`);
      console.log("");
    }
    console.log(`## Act values that move: ${moved.length}${moved.length ? "" : " ✓"}\n`);
    for (const m of moved.slice(0, 40)) console.log(`- ${m}`);
    if (!apply) console.log("\nNothing was changed — run with --apply.");
  };

  if (TENANT === "default") await run();
  else await runWithTenant(TENANT, run);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
