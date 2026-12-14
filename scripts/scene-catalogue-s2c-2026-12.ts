/**
 * Scene-description model S2c (2026-12-14, decided one by one with the user): the catalogue's starting stock for the
 * moods, the focus value and the public frame. Everything is the user's to keep afterwards in the catalogue editor
 * (Settings › Catalogs › Intensity › Places & actions › Moods / Ports; Extras).
 *
 * - moods: playful, experimenting, seductive with today's points carried 1:1 from the modifiers they replace
 *   (Openings Mood, On the body Experimenting, Showing herself Seductive on D1–D3); nasty and naughty open ("?").
 * - focus value: Anus 0.5 (= today's Anal focus); the other ports stay "?".
 * - the extra group Location becomes "Public" with the user's grades (points unchanged).
 *
 * Left for the switch day, so the old card never offers a thing twice: the port extra Lips… (show at Pussy, D4–D6)
 * and the public grade "People watching".
 *
 * Nothing reads moods or the focus value before the switch, and a rename moves no points: no act value may move
 * (checked: getSphereValues before → after). Dry run by default (a transaction rolled back). Notes only what changes.
 *
 *     npx tsx scripts/scene-catalogue-s2c-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-catalogue-s2c-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}

/** mood, description, [strand, points (null = ?), step codes (empty = all)] */
const MOODS: [string, string, [string, number | null, string[]][]][] = [
  ["playful", "Light, teasing, having fun with it", [["Openings", 0.2, []]]],
  ["experimenting", "Curious trying out — her body as a playground, up to 'does it still fit?'", [["Openings", 1.1, []], ["On the body", 1, []]]],
  ["seductive", "Visible erotic engagement without the genitals — sensual, inviting", [["Showing herself", 0.5, ["D1", "D2", "D3"]]]],
  ["nasty", "Crude, dirty, provocative on purpose", []],
  ["naughty", "Cheeky, mischievous, a little forbidden", []],
];
/** port → focus value */
const FOCUS: Record<string, number> = { Anus: 0.5 };
const PUBLIC_GROUP = { from: "Location", to: "Public" };
/** old name (lower case) → new name */
const PUBLIC_GRADES: Record<string, string> = {
  "private / studio": "Private",
  "secluded outdoors": "Secluded / hidden",
  "semi-public": "Risk of being seen",
  public: "Crowded",
};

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

        // ── moods ──
        const strands = await tx.intensityStrand.findMany({ select: { id: true, name: true, steps: { select: { id: true, code: true } } } });
        for (const [i, [name, description, points]] of MOODS.entries()) {
          let mood = await tx.intensityMood.findUnique({ where: { name }, include: { points: true } });
          if (!mood) {
            mood = await tx.intensityMood.create({ data: { name, description, sortOrder: i }, include: { points: true } });
            note("Moods", `+ ${name}${points.length ? "" : " (no strand yet — ?)"}`);
          }
          for (const [strandName, value, codes] of points) {
            const strand = strands.find((s) => s.name === strandName);
            if (!strand) throw new Error(`no strand ${strandName}`);
            const stepIds = codes.map((c) => {
              const t = strand.steps.find((s) => s.code === c);
              if (!t) throw new Error(`no step ${c} in ${strandName}`);
              return t.id;
            });
            if (mood.points.some((p) => p.strandId === strand.id)) continue;
            await tx.intensityMoodPoints.create({ data: { moodId: mood.id, strandId: strand.id, points: value, stepIds } });
            note("Moods", `${name} in ${strandName}: ${value ?? "?"}${codes.length ? ` (${codes.join(", ")})` : ""}`);
          }
        }

        // ── focus value ──
        for (const [port, value] of Object.entries(FOCUS)) {
          const site = await tx.intensitySite.findUnique({ where: { name: port } });
          if (!site) throw new Error(`no port ${port}`);
          if (site.focusPoints != null) continue;
          await tx.intensitySite.update({ where: { id: site.id }, data: { focusPoints: value } });
          note("Focus value", `${port}: ${value}`);
        }

        // ── the public frame ──
        const group = (await tx.intensityExtraGroup.findUnique({ where: { name: PUBLIC_GROUP.from } })) ?? (await tx.intensityExtraGroup.findUnique({ where: { name: PUBLIC_GROUP.to } }));
        if (!group) note("Public", `no group “${PUBLIC_GROUP.from}” — nothing to rename`);
        else {
          if (group.name !== PUBLIC_GROUP.to) {
            await tx.intensityExtraGroup.update({ where: { id: group.id }, data: { name: PUBLIC_GROUP.to } });
            note("Public", `group ${group.name} → ${PUBLIC_GROUP.to}`);
          }
          for (const e of await tx.intensityExtra.findMany({ where: { groupId: group.id }, orderBy: { sortOrder: "asc" } })) {
            const to = PUBLIC_GRADES[e.name.toLowerCase()];
            if (!to || to === e.name) continue;
            await tx.intensityExtra.update({ where: { id: e.id }, data: { name: to } });
            note("Public", `${e.name} → ${to} (${e.points})`);
          }
        }

        const after = await valuesOf();
        moved = [...after].filter(([k, v]) => before.get(k) !== v).map(([k, v]) => `${k}: ${before.get(k)} → ${v}`);
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) await recomputeSphereValues();
    console.log(`# Scene catalogue S2c — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
