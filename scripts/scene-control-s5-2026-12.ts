/**
 * Scene-description S5 — Control (decided with the user 2026-12-15, plan be-my-senior-software-parallel-stallman.md §S5):
 *   1 a verb brings a minimum abuse frame (tie · hold · blindfold · lock → C0; choke · slap · shock → B1; drips wax ·
 *     pierce → B2; leash · writes on → P1); her frame = the highest of set and brought
 *   2 the Own family dissolves: marks "resists" (→ C2) and "crawls" (→ P1); kneels = the posture tag; the 4 Own verbs go
 *   3 Impact and Mark derive like Manipulate (On the body); new verbs shock (Impact), pierce + cut (Mark)
 *   4 Control gets its rule: On the body where port × verb has points (Breasts · tie = 1), else only the frame
 *   5 the 13 bondage / pain templates get sentences; frames set by hand drop where a verb brings the same
 *   + the sign groups Bondage and Pain retire (no sign used)
 * No photo uses any of these verbs: no act value may move (checked). Dry run by default — the templates are valued in
 * the sandbox and shown before → after; --apply writes, then re-values every reference.
 *
 *     npx tsx scripts/scene-control-s5-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-control-s5-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}

type Ref = { w: string } | { m: number } | { someone: true };

/** verb → the frame it brings (by step code) */
const BRINGS: Record<string, string> = {
  tie: "C0", hold: "C0", blindfold: "C0", lock: "C0",
  choke: "B1", slap: "B1", shock: "B1",
  "drips wax": "B2", pierce: "B2",
  leash: "P1", "writes on": "P1",
};
/** new verbs: family, description, the ports that take it */
const NEW_VERBS: [string, string, string, string[]][] = [
  ["lock", "Control", "Locked — a chastity belt, a cage, cuffs that lock", ["Pussy", "Wrists/ankles", "Neck"]],
  ["shock", "Impact", "Electric shock — e-stim, a wand", ["Nipples", "Breasts", "Clitoris", "Pussy", "Trunk", "Thighs"]],
  ["pierce", "Mark", "Pierced — needles", ["Breasts", "Nipples", "Outer labia", "Trunk"]],
  ["cut", "Mark", "A blade on the skin", ["Trunk", "Breasts", "Thighs", "Buttocks"]],
];
/** ports that take an existing verb in addition (0 points) */
const MORE_TAKES: [string, string[]][] = [["tie", ["Trunk"]]];
/** port × verb points that make Control load the body (On the body) */
const LOADS: [string, string, number][] = [["Breasts", "tie", 1]];
const MARKS: [string, string, string][] = [
  ["resists", "C2", "She resists, says no or tries to stop it — her stop is overridden"],
  ["crawls", "P1", "She crawls — on all fours, led"],
];
const OWN_VERBS = ["kneels", "crawls", "resists", "orgasm"];

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  const { valueTemplatesInTx, recomputeTemplateValues, TEMPLATE_VALUES_KEY } = await import("../src/lib/services/description-template-service");
  type Draft = Parameters<typeof valueTemplatesInTx>[1][number]["draft"];
  type SDraft = Draft["sentences"][number];

  const run = async () => {
    const changes: { area: string; line: string }[] = [];
    const note = (area: string, line: string) => { if (!changes.some((c) => c.area === area && c.line === line)) changes.push({ area, line }); };
    let moved: string[] = [];
    const report: { name: string; target: string; before: string; after: string }[] = [];
    const touched: { id: string; name: string; target: string }[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const sessions = (await tx.photoAct.findMany({ distinct: ["sessionId"], select: { sessionId: true } })).map((x) => x.sessionId);
        const valuesOf = async () => {
          const r = new Map<string, number>();
          for (let i = 0; i < sessions.length; i += 200) for (const rows of (await getSphereValues(sessions.slice(i, i + 200), tx)).values()) for (const row of rows) for (const a of row.acts) r.set(`${a.photoActId}|${row.contributionId}`, a.value);
          return r;
        };
        const before = await valuesOf();

        // ── the abuse steps by code ──
        const abuse = new Map((await tx.intensityStep.findMany({ where: { strand: { sphere: "ABUSE" } }, select: { id: true, code: true } })).map((s) => [s.code, s.id]));
        const stepOf = (code: string) => { const id = abuse.get(code) ?? null; if (!id) note("Missing", `abuse step ${code} is not in this catalogue — what brings it brings nothing here`); return id; };
        const sites = new Map((await tx.intensitySite.findMany({ select: { id: true, name: true } })).map((s) => [s.name, s.id]));
        const siteOf = (n: string) => { const id = sites.get(n); if (!id) throw new Error(`port ${n} missing`); return id; };
        const family = new Map((await tx.intensityActionFamily.findMany({ select: { id: true, name: true, rule: true } })).map((f) => [f.name, f]));

        // ── 4 + 3 family rules ──
        for (const [name, rule] of [["Control", "CONTROL"], ["Impact", "MANIPULATE"], ["Mark", "MANIPULATE"]] as const) {
          const f = family.get(name);
          if (!f) throw new Error(`family ${name} missing`);
          if (f.rule !== rule) { await tx.intensityActionFamily.update({ where: { id: f.id }, data: { rule } }); note("Families", `${name}: rule ${f.rule.toLowerCase()} → ${rule.toLowerCase()}`); }
        }

        // ── 3 new verbs ──
        const lastSort = (await tx.intensityAction.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0;
        for (const [k, [name, fam, description, ports]] of NEW_VERBS.entries()) {
          let a = await tx.intensityAction.findUnique({ where: { name }, select: { id: true } });
          if (!a) {
            a = await tx.intensityAction.create({ data: { name, description, familyId: family.get(fam)!.id, sortOrder: lastSort + 1 + k }, select: { id: true } });
            note("Verbs", `+ ${name} (${fam}) — ${description}`);
          }
          await tx.intensitySiteMeans.upsert({ where: { siteId_actionId: { siteId: siteOf("Hand"), actionId: a.id } }, create: { siteId: siteOf("Hand"), actionId: a.id, sizes: [] }, update: {} });
          for (const p of ports) {
            const had = await tx.intensitySiteAction.findUnique({ where: { siteId_actionId: { siteId: siteOf(p), actionId: a.id } } });
            if (!had) { await tx.intensitySiteAction.create({ data: { siteId: siteOf(p), actionId: a.id, points: 0 } }); note("Ports take", `${p} takes ${name} (0)`); }
          }
        }
        const action = new Map((await tx.intensityAction.findMany({ select: { id: true, name: true, bringsAbuseStepId: true } })).map((a) => [a.name, a]));
        const actionOf = (n: string) => { const a = action.get(n); if (!a) throw new Error(`verb ${n} missing`); return a.id; };
        for (const [verb, ports] of MORE_TAKES) for (const p of ports) {
          const had = await tx.intensitySiteAction.findUnique({ where: { siteId_actionId: { siteId: siteOf(p), actionId: actionOf(verb) } } });
          if (!had) { await tx.intensitySiteAction.create({ data: { siteId: siteOf(p), actionId: actionOf(verb), points: 0 } }); note("Ports take", `${p} takes ${verb} (0)`); }
        }
        for (const [p, verb, points] of LOADS) {
          const k = { siteId_actionId: { siteId: siteOf(p), actionId: actionOf(verb) } };
          const had = await tx.intensitySiteAction.findUnique({ where: k });
          if (!had || had.points === 0) {
            await tx.intensitySiteAction.upsert({ where: k, create: { siteId: siteOf(p), actionId: actionOf(verb), points }, update: { points } });
            note("Ports take", `${p} · ${verb}: ${had?.points ?? "—"} → ${points} (Control loads the body here → On the body)`);
          }
        }

        // ── 1 brought frames ──
        for (const [verb, code] of Object.entries(BRINGS)) {
          const a = action.get(verb);
          if (!a) throw new Error(`verb ${verb} missing`);
          const id = stepOf(code);
          if (id && a.bringsAbuseStepId !== id) { await tx.intensityAction.update({ where: { id: a.id }, data: { bringsAbuseStepId: id } }); note("Brought frames", `${verb} → ${code}`); }
        }

        // ── 2 marks, the Own family ──
        const lastMark = (await tx.intensityMark.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0;
        for (const [k, [name, code, description]] of MARKS.entries()) {
          const m = await tx.intensityMark.findUnique({ where: { name }, select: { id: true, bringsAbuseStepId: true } });
          const id = stepOf(code);
          if (!m) { await tx.intensityMark.create({ data: { name, description, bringsAbuseStepId: id, sortOrder: lastMark + 1 + k } }); note("Marks", `+ ${name}${id ? ` → brings ${code}` : ""}`); }
          else if (id && m.bringsAbuseStepId !== id) { await tx.intensityMark.update({ where: { id: m.id }, data: { bringsAbuseStepId: id } }); note("Marks", `${name} → brings ${code}`); }
        }
        for (const v of OWN_VERBS) {
          const a = action.get(v);
          if (!a) continue;
          const [sentences, names] = await Promise.all([
            tx.descriptionSentence.count({ where: { actionId: a.id } }),
            tx.intensitySentenceName.count({ where: { actionId: a.id } }),
          ]);
          const inTemplates = (await tx.descriptionTemplate.findMany({ select: { draft: true } })).filter((t) => JSON.stringify(t.draft).includes(a.id)).length;
          if (sentences || names || inTemplates) { note("Own family", `${v} KEPT — used (${sentences} sentences, ${names} names, ${inTemplates} templates)`); continue; }
          await tx.intensityAction.delete({ where: { id: a.id } });
          note("Own family", `− ${v}`);
        }
        const own = family.get("Own");
        if (own && !(await tx.intensityAction.count({ where: { familyId: own.id } }))) { await tx.intensityActionFamily.delete({ where: { id: own.id } }); note("Own family", "− the family Own (empty)"); }

        // ── signs Bondage + Pain retire ──
        for (const g of await tx.intensitySignGroup.findMany({ where: { name: { in: ["Bondage", "Pain"] } }, include: { signs: { select: { id: true, name: true, _count: { select: { marks: true } } } } } })) {
          const used = g.signs.filter((s) => s._count.marks);
          if (used.length) { note("Signs", `${g.name} KEPT — used: ${used.map((s) => s.name).join(", ")}`); continue; }
          await tx.intensitySign.deleteMany({ where: { groupId: g.id } });
          await tx.intensitySignGroup.delete({ where: { id: g.id } });
          note("Signs", `− group ${g.name} (${g.signs.map((s) => s.name).join(", ")})`);
        }

        // ── 5 the templates ──
        const D = (code: string) => tx.intensityStep.findFirst({ where: { code, strand: { name: "Showing herself" } }, select: { id: true } }).then((s) => s?.id ?? null);
        const d3 = await D("D3");
        const W1: Ref = { w: "W1" }, M1: Ref = { m: 1 }, someone: Ref = { someone: true };
        const mk = (from: Ref | null, fromPort: string | null, verb: string, to: Ref, toPort: string, more: Partial<SDraft> = {}): SDraft => ({
          from, fromSiteId: fromPort ? siteOf(fromPort) : null, objectId: null, size: null, fluid: null, to, toSiteId: siteOf(toPort), actionId: actionOf(verb),
          leads: null, depth: null, manners: [], result: null, gradeStepId: null, extraOptionIds: [], sits: false, ...more,
        } as SDraft);
        const showBody = () => mk(W1, null, "show", W1, "Body", { gradeStepId: d3 });
        const tieTrunk = () => mk(someone, "Hand", "tie", W1, "Trunk");
        type Plan = { add?: SDraft[]; replace?: SDraft[]; marks?: string[]; strand?: string };
        const PLAN: Record<string, Plan> = {
          "Rope bondage": { add: [tieTrunk()] },
          "Bondage sex": { add: [mk(someone, "Hand", "tie", W1, "Wrists/ankles")] },
          "Breast bondage": { replace: [mk(M1, "Hand", "tie", W1, "Breasts")] },
          Suspension: { replace: [showBody(), mk(someone, "Hand", "tie", W1, "Wrists/ankles"), tieTrunk()] },
          Chastity: { replace: [showBody(), mk(someone, "Hand", "lock", W1, "Pussy")] },
          "Collar and leash": { replace: [showBody(), mk(M1, "Hand", "leash", W1, "Neck")], marks: ["crawls"] },
          Humiliation: { replace: [showBody(), mk(someone, "Hand", "writes on", W1, "Trunk")] },
          Spanking: { replace: [mk(M1, "Hand", "slap", W1, "Buttocks")], strand: "On the body" },
          "Hard spanking": { replace: [mk(M1, "Hand", "slap", W1, "Buttocks")], strand: "On the body" },
          "Wax play": { replace: [mk(someone, "Hand", "drips wax", W1, "Trunk")], strand: "On the body" },
          "Electro play": { replace: [mk(someone, "Hand", "shock", W1, "Nipples")] },
          "Needle play": { replace: [mk(someone, "Hand", "pierce", W1, "Breasts")] },
          "Knife play": { replace: [mk(someone, "Hand", "cut", W1, "Trunk")] },
          "Hair pulling": { add: [mk(M1, "Hand", "pull", W1, "Hair")] },
        };
        const markId = new Map((await tx.intensityMark.findMany({ select: { id: true, name: true } })).map((m) => [m.name, m.id]));
        const bringsOf = new Map((await tx.intensityAction.findMany({ select: { id: true, bringsAbuseStepId: true } })).map((a) => [a.id, a.bringsAbuseStepId]));
        const codeOf = new Map([...abuse].map(([c, id]) => [id, c]));
        for (const t of await tx.descriptionTemplate.findMany({ where: { name: { in: Object.keys(PLAN) } }, select: { id: true, name: true, draft: true, targets: true } })) {
          const p = PLAN[t.name]!;
          const d = JSON.parse(JSON.stringify(t.draft)) as Draft;
          d.persons ??= []; d.sentences ??= [];
          if (p.replace) d.sentences = p.replace;
          if (p.add) d.sentences = [...d.sentences, ...p.add];
          const w1 = d.persons.find((x) => "w" in x.ref && x.ref.w === "W1") ?? (() => { const x = { ref: { w: "W1" }, aroused: false, visibleSigns: false, moodId: null, abuseStepId: null } as Draft["persons"][number]; d.persons.push(x); return x; })();
          for (const m of p.marks ?? []) { const id = markId.get(m); if (id) w1.markIds = [...new Set([...(w1.markIds ?? []), id])]; }
          // a frame set by hand drops where a verb brings the same
          const brought = new Set(d.sentences.filter((s) => "w" in s.to && s.to.w === "W1").map((s) => bringsOf.get(s.actionId)).filter(Boolean));
          const dropped = w1.abuseStepId && brought.has(w1.abuseStepId) ? codeOf.get(w1.abuseStepId) : null;
          if (dropped) w1.abuseStepId = null;
          let targets = (t.targets ?? []) as { person: string; strand: string; value: number }[];
          if (p.strand) targets = targets.map((x) => ({ ...x, strand: p.strand! }));
          await tx.descriptionTemplate.update({ where: { id: t.id }, data: { draft: d as never, targets: targets as never } });
          const target = targets.map((x) => `${x.person} ${x.strand} ${x.value}`).join(", ") || "—";
          touched.push({ id: t.id, name: t.name, target });
          note("Templates", `${t.name}: ${d.sentences.length} sentences${p.marks ? ` + mark ${p.marks.join(", ")}` : ""}${dropped ? ` · frame ${dropped} set by hand dropped (brought)` : w1.abuseStepId ? ` · frame ${codeOf.get(w1.abuseStepId)} set stays` : ""}${p.strand ? ` · target → ${p.strand}` : ""}`);
        }
        const missing = Object.keys(PLAN).filter((n) => !touched.some((t) => t.name === n));
        if (missing.length) note("Templates", `not on this tenant: ${missing.join(", ")}`);

        // the references before (stored) → after (the sandbox, dry run only — on --apply every reference is re-valued after)
        const stored = await tx.setting.findUnique({ where: { key: TEMPLATE_VALUES_KEY } });
        const was = (stored ? JSON.parse(stored.value).values : {}) as Record<string, { person: string; strand: string; value: number }[]>;
        const fmt = (xs: { person: string; strand: string; value: number }[]) => xs.map((x) => `${x.person} ${x.strand} ${x.value}`).join(", ") || "—";
        if (!apply && touched.length) {
          const drafts = await tx.descriptionTemplate.findMany({ where: { id: { in: touched.map((t) => t.id) } }, select: { id: true, draft: true } });
          const values = await valueTemplatesInTx(tx, drafts.map((x) => ({ key: x.id, draft: x.draft as unknown as Draft })));
          for (const t of touched) {
            const peak = new Map<string, { person: string; strand: string; value: number }>();
            for (const v of values.get(t.id) ?? []) { const k = `${v.person}|${v.strand}`; if ((peak.get(k)?.value ?? -1) < v.value) peak.set(k, { person: v.person, strand: v.strand, value: v.value }); }
            report.push({ name: t.name, target: t.target, before: fmt(was[t.id] ?? []), after: fmt([...peak.values()]) });
          }
        }

        const after = await valuesOf();
        moved = [...after].filter(([k, v]) => before.has(k) && before.get(k) !== v).map(([k, v]) => `${k}: ${before.get(k)} → ${v}`);
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) {
      await recomputeSphereValues();
      const r = await recomputeTemplateValues();
      note("References", `re-valued ${r.count} templates`);
    }
    console.log(`# Scene description S5 — Control — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    for (const area of [...new Set(changes.map((c) => c.area))]) {
      console.log(`## ${area}\n`);
      for (const c of changes.filter((x) => x.area === area)) console.log(`- ${c.line}`);
      console.log("");
    }
    if (report.length) {
      console.log("## Templates — target · reference before → after\n");
      console.log("| Template | Target | Before | After |\n|---|---|---|---|");
      for (const r of report) console.log(`| ${r.name} | ${r.target} | ${r.before} | ${r.after} |`);
      console.log("");
    }
    console.log(`## Act values on photos that move: ${moved.length}${moved.length ? "" : " ✓"}\n`);
    for (const m of moved.slice(0, 40)) console.log(`- ${m}`);
  };

  if (TENANT === "default") await run();
  else await runWithTenant(TENANT, run);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
