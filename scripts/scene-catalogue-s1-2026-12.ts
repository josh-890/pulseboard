/**
 * Scene-description model S1 (2026-12-14, decided one by one with the user): the catalogue's starting stock for the
 * ports, the action families and what a port does as a means. Everything here is the user's to keep afterwards in the
 * catalogue editor (Settings › Catalogs › Intensity › Places & actions).
 *
 * - ports: the sites become ports — body area, closeness (drives the Nähe rule), depth reach (shallow first, with
 *   "barely inside"), fluids; "Body" → "Trunk"; new ports from the review (hair, neck, thighs, hand, wrists/ankles,
 *   feet; his face, his body, testicles). Hand and feet are anyone's.
 * - families with their rule, and every action placed in one; new verbs from the review (+ unfold, arrange).
 * - what each port does as a means (the hand with its sizes), and what each port takes (receiving) — new pairs with 0
 *   points: the value comes from the derived step, calibrated later. Existing pairs and their points stay.
 *
 * No act value may move (checked: getSphereValues before → after). Dry run by default (a transaction rolled back).
 *
 *     npx tsx scripts/scene-catalogue-s1-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-catalogue-s1-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}

type Owner = "WOMAN" | "MAN" | "BOTH";
type Closeness = "NONE" | "INTIMATE" | "GENITAL";
type Rule = "SHOW" | "CONTACT" | "INSERT" | "MANIPULATE" | "FLUID" | "AUDIENCE" | "NONE";

/** name, owner (only when created), area, closeness, depth reach, fluids, renamed from */
const PORTS: [string, Owner, string, Closeness, string[], string[], string?][] = [
  ["Hair", "WOMAN", "Head", "NONE", [], []],
  ["Face", "WOMAN", "Head", "NONE", [], []],
  ["Mouth", "WOMAN", "Head", "NONE", ["barely inside", "throat"], ["saliva"]],
  ["Neck", "WOMAN", "Head", "NONE", [], []],
  ["Breasts", "WOMAN", "Upper body", "INTIMATE", [], []],
  ["Nipples", "WOMAN", "Upper body", "INTIMATE", [], ["milk"]],
  ["Trunk", "WOMAN", "Upper body", "NONE", [], [], "Body"],
  ["Delta", "WOMAN", "Pelvis", "GENITAL", [], []],
  ["Outer labia", "WOMAN", "Pelvis", "GENITAL", [], []],
  ["Inner labia", "WOMAN", "Pelvis", "GENITAL", [], []],
  ["Clitoris", "WOMAN", "Pelvis", "GENITAL", [], []],
  ["Pussy", "WOMAN", "Pelvis", "GENITAL", ["barely inside", "deep", "cervix"], ["expelled"]],
  ["Urethra", "WOMAN", "Pelvis", "GENITAL", [], ["urine", "squirt"]],
  ["Perineum", "WOMAN", "Pelvis", "GENITAL", [], []],
  ["Anus", "WOMAN", "Pelvis", "GENITAL", ["barely inside", "deep", "very deep"], ["expelled"]],
  ["Buttocks", "WOMAN", "Pelvis", "INTIMATE", [], []],
  ["Thighs", "WOMAN", "Limbs", "INTIMATE", [], []],
  ["Hand", "BOTH", "Limbs", "NONE", [], []],
  ["Wrists/ankles", "BOTH", "Limbs", "NONE", [], []],
  ["Feet", "BOTH", "Limbs", "NONE", [], []],
  ["His face", "MAN", "Head", "NONE", [], []],
  ["His mouth", "MAN", "Head", "NONE", ["barely inside", "throat"], ["saliva"]],
  ["His nipples", "MAN", "Upper body", "INTIMATE", [], []],
  ["His body", "MAN", "Upper body", "NONE", [], []],
  ["Penis", "MAN", "Pelvis", "GENITAL", [], ["cum", "urine"]],
  ["Testicles", "MAN", "Pelvis", "GENITAL", [], []],
  ["His anus", "MAN", "Pelvis", "GENITAL", ["barely inside", "deep"], []],
];

/** family, rule, description, verbs [name, description (only when created), manners] */
const FAMILIES: [string, Rule, string, [string, string | null, string[]][]][] = [
  ["Show", "SHOW", "Showing herself — the step is her show grade; spreading, unfolding and arranging are hints", [
    ["show", null, []], ["spread", null, []], ["unfold", "Opened out, less than spread", []], ["arrange", "Touched with an intention — laid, set in place", []],
  ]],
  ["Contact", "CONTACT", "A hand or foot touching: Berühren / Petting by the port's closeness; at a genital port play (On the body)", [
    ["touch", null, ["stroke", "rub"]], ["tickle", "Tickled", []],
  ]],
  ["Mouth", "CONTACT", "The mouth: Küssen / Petting by the port's closeness; at a genital port Oral", [
    ["kiss", "Kissed", []], ["lick", null, []], ["suck", "Sucked", []], ["bite", "Bitten", []],
  ]],
  ["Insert", "INSERT", "Into an opening: Openings; a penis in pussy or anus is Penetration, in the mouth by who leads", [
    ["insert", null, []], ["expel", null, []],
  ]],
  ["Manipulate", "MANIPULATE", "On the body — playing, pulling, deforming; nothing goes in", [
    ["squeeze", "Squeezed, kneaded", ["pinch"]], ["pull", null, []], ["twist", "Twisted", []], ["clamp", null, []], ["weight", null, []], ["pump", null, []],
  ]],
  ["Impact", "NONE", "Hit — with the hand or an implement (the object says which)", [["slap", "Slapped, spanked, hit", []]]],
  ["Control", "NONE", "Restrained, held, deprived", [
    ["tie", "Tied, cuffed", []], ["hold", "Held down or in place", []], ["choke", "Choked", []], ["blindfold", "Blindfolded", []], ["leash", "On a leash or collar", []],
  ]],
  ["Fluid", "FLUID", "A fluid flows from a port and lands — where it lands is the step", [
    ["ejaculates", "Cum", []], ["lets go", null, []], ["squirts", "Squirt", []], ["spits", "Saliva", []], ["lactates", "Milk", []], ["lands", null, []],
  ]],
  ["Own", "NONE", "What she does without another target", [
    ["kneels", "Kneels", []], ["crawls", "Crawls", []], ["resists", "Resists", []], ["orgasm", "Comes (orgasm)", []],
  ]],
  ["Mark", "NONE", "Marks left on the body", [["writes on", "Written on", []], ["drips wax", "Wax dripped on", []]]],
  ["Audience", "AUDIENCE", "Someone watching: her acts at herself count as in front of someone", [["watches", "Watches her", []]]],
];

const FINGERS = ["1 finger", "2 fingers", "3 fingers", "4 fingers", "hand", "fist", "two hands"];
/** port, verb, sizes — what a port does as a means */
const MEANS: [string, string, string[]][] = [
  ...["touch", "tickle", "squeeze", "spread", "unfold", "arrange", "pull", "twist", "clamp", "weight", "pump", "slap", "hold", "choke", "tie", "blindfold", "leash", "writes on", "drips wax"].map((v): [string, string, string[]] => ["Hand", v, []]),
  ["Hand", "insert", FINGERS],
  ...["kiss", "lick", "suck", "bite", "spits"].flatMap((v): [string, string, string[]][] => [["Mouth", v, []], ["His mouth", v, []]]),
  ["Penis", "insert", []], ["Penis", "touch", []], ["Penis", "slap", []], ["Penis", "ejaculates", []], ["Penis", "lets go", []],
  ["Pussy", "touch", []], ["Pussy", "expel", []],
  ["Urethra", "lets go", []], ["Urethra", "squirts", []],
  ["Anus", "expel", []],
  ["Nipples", "lactates", []],
  ["Feet", "touch", []], ["Feet", "insert", []],
  ["Face", "watches", []], ["His face", "watches", []],
];

const FLUID = ["ejaculates", "lets go", "squirts", "spits", "lactates"];
/** port → what it takes (receiving); only missing pairs are added, with 0 points */
const TAKES: Record<string, string[]> = {
  Hair: ["touch", "pull", ...FLUID],
  Face: ["touch", "lick", "kiss", "slap", "blindfold", ...FLUID],
  Mouth: ["insert", "touch", "kiss", ...FLUID],
  Neck: ["touch", "kiss", "lick", "choke", "leash"],
  Breasts: ["show", "touch", "lick", "kiss", "suck", "squeeze", "slap", "pump", "tie", ...FLUID],
  Nipples: ["touch", "lick", "kiss", "suck", "bite", "squeeze", "twist", "clamp", "pull", "weight", "pump"],
  Trunk: ["touch", "lick", "kiss", "slap", "writes on", "drips wax", "watches", ...FLUID],
  Delta: ["show"],
  "Outer labia": ["spread", "unfold", "arrange", "touch", "lick", "clamp", "pull", "weight"],
  "Inner labia": ["spread", "unfold", "arrange", "touch", "lick", "suck", "twist", "clamp", "pull", "weight"],
  Clitoris: ["touch", "lick", "suck", "kiss", "squeeze", "clamp", "pull", "pump", "weight"],
  Pussy: ["show", "spread", "unfold", "touch", "lick", "kiss", "insert", "pump", "expel", "slap", ...FLUID],
  Urethra: ["lets go"],
  Perineum: ["touch", "lick", "kiss"],
  Anus: ["show", "spread", "touch", "lick", "kiss", "insert", "expel", ...FLUID],
  Buttocks: ["show", "spread", "touch", "lick", "kiss", "squeeze", "slap", "writes on", "drips wax", ...FLUID],
  Thighs: ["touch", "lick", "kiss", "slap", "tie", "writes on", ...FLUID],
  Hand: ["touch", "lick", "suck", "kiss", "tie", "hold"],
  "Wrists/ankles": ["tie", "hold"],
  Feet: ["touch", "lick", "suck", "kiss", "tickle", "slap", "tie", ...FLUID],
  "His face": ["touch", "lick", "kiss", "slap", ...FLUID],
  "His mouth": ["insert", "kiss", ...FLUID],
  "His nipples": ["touch", "lick", "kiss", "suck", "bite", "twist", "clamp"],
  "His body": ["touch", "lick", "kiss", "writes on", ...FLUID],
  Penis: ["touch", "lick", "suck", "kiss", "slap"],
  Testicles: ["touch", "lick", "suck", "kiss", "squeeze", "slap"],
  "His anus": ["touch", "lick", "kiss", "insert"],
};

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  const { parsePresetPayload } = await import("../src/lib/intensity-spheres");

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

        // ── ports ──
        const portId = new Map<string, string>();
        for (const [i, [name, owner, area, closeness, depthReach, fluids, from]] of PORTS.entries()) {
          let cur = await tx.intensitySite.findUnique({ where: { name } });
          if (!cur && from) {
            const old = await tx.intensitySite.findUnique({ where: { name: from } });
            if (old) {
              cur = await tx.intensitySite.update({ where: { id: old.id }, data: { name } });
              note("Ports", `“${from}” → “${name}” (renamed)`);
              // presets keep their sentences by names
              for (const p of await tx.intensityPreset.findMany({ select: { id: true, name: true, payload: true } })) {
                const pl = parsePresetPayload(p.payload);
                if (!pl.contacts?.some((c) => c[2] === from)) continue;
                const contacts = pl.contacts.map((c) => (c[2] === from ? [c[0], c[1], name, c[3], c[4], c[5]] : c));
                await tx.intensityPreset.update({ where: { id: p.id }, data: { payload: JSON.parse(JSON.stringify({ ...(p.payload as object), contacts })) } });
                note("Presets", `${p.name}: its sentences at “${from}” now at “${name}”`);
              }
            }
          }
          const data = { area, closeness, depthReach, fluids, sortOrder: i };
          if (!cur) {
            cur = await tx.intensitySite.create({ data: { name, owner, ...data } });
            note("Ports", `+ ${name} (${owner === "BOTH" ? "anyone's" : owner === "MAN" ? "his" : "hers"}) · ${area} · ${closeness.toLowerCase()}${depthReach.length ? ` · depth ${depthReach.join(" → ")}` : ""}${fluids.length ? ` · ⇢ ${fluids.join(", ")}` : ""}`);
          } else {
            const diff = [
              cur.area !== area && `area ${cur.area} → ${area}`,
              cur.closeness !== closeness && `closeness ${cur.closeness.toLowerCase()} → ${closeness.toLowerCase()}`,
              (cur.depthReach ?? []).join("|") !== depthReach.join("|") && `depth ${depthReach.join(" → ")}`,
              (cur.fluids ?? []).join("|") !== fluids.join("|") && `⇢ ${fluids.join(", ")}`,
            ].filter(Boolean);
            await tx.intensitySite.update({ where: { id: cur.id }, data });
            if (diff.length) note("Ports", `${name}: ${diff.join(" · ")}`);
          }
          portId.set(name, cur.id);
        }
        // ports this list does not know keep their place after it
        const others = await tx.intensitySite.findMany({ where: { id: { notIn: [...portId.values()] } }, orderBy: { sortOrder: "asc" } });
        for (const [k, o] of others.entries()) {
          await tx.intensitySite.update({ where: { id: o.id }, data: { sortOrder: PORTS.length + k } });
          note("Ports", `${o.name}: not in the starting list — left as it is`);
        }

        // ── families and verbs ──
        const verbId = new Map<string, string>();
        let order = 0;
        for (const [fi, [fname, rule, fdesc, verbs]] of FAMILIES.entries()) {
          const fam = await tx.intensityActionFamily.upsert({ where: { name: fname }, create: { name: fname, rule, description: fdesc, sortOrder: fi }, update: { rule, sortOrder: fi } });
          note("Families", `${fname} — rule ${rule.toLowerCase()}: ${verbs.map((v) => v[0]).join(", ")}`);
          for (const [vname, vdesc, manners] of verbs) {
            let v = await tx.intensityAction.findUnique({ where: { name: vname } });
            if (!v) {
              v = await tx.intensityAction.create({ data: { name: vname, description: vdesc, familyId: fam.id, manners, sortOrder: order } });
              note("Verbs", `+ ${vname} (${fname})${manners.length ? ` · ways ${manners.join(", ")}` : ""}`);
            } else {
              await tx.intensityAction.update({ where: { id: v.id }, data: { familyId: fam.id, sortOrder: order, ...(manners.length && { manners }) } });
              if (manners.length) note("Verbs", `${vname}: ways ${manners.join(", ")}`);
            }
            verbId.set(vname, v.id);
            order++;
          }
        }
        for (const o of await tx.intensityAction.findMany({ where: { id: { notIn: [...verbId.values()] } }, orderBy: { sortOrder: "asc" } })) {
          await tx.intensityAction.update({ where: { id: o.id }, data: { sortOrder: order++ } });
          note("Verbs", `${o.name}: not in the starting list — no family`);
        }

        // ── means ──
        for (const [port, verb, sizes] of MEANS) {
          const siteId = portId.get(port)!, actionId = verbId.get(verb);
          if (!actionId) throw new Error(`no verb ${verb}`);
          const had = await tx.intensitySiteMeans.findUnique({ where: { siteId_actionId: { siteId, actionId } } });
          await tx.intensitySiteMeans.upsert({ where: { siteId_actionId: { siteId, actionId } }, create: { siteId, actionId, sizes }, update: { sizes } });
          if (!had) note("Means", `${port} ${verb}${sizes.length ? ` [${sizes.join(", ")}]` : ""}`);
        }

        // ── what a port takes ──
        for (const [port, verbs] of Object.entries(TAKES)) {
          const siteId = portId.get(port);
          if (!siteId) throw new Error(`no port ${port}`);
          const added: string[] = [];
          for (const verb of verbs) {
            const actionId = verbId.get(verb);
            if (!actionId) throw new Error(`no verb ${verb}`);
            const had = await tx.intensitySiteAction.findUnique({ where: { siteId_actionId: { siteId, actionId } } });
            if (had) continue;
            await tx.intensitySiteAction.create({ data: { siteId, actionId, points: 0, pointsGiver: null } });
            added.push(verb);
          }
          if (added.length) note("Takes (0 points)", `${port}: + ${added.join(", ")}`);
        }

        const after = await valuesOf();
        moved = [...after].filter(([k, v]) => before.get(k) !== v).map(([k, v]) => `${k}: ${before.get(k)} → ${v}`);
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) await recomputeSphereValues();
    console.log(`# Scene catalogue S1 — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
