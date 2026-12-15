/**
 * Reference review (decided with the user 2026-12-15 on the review page https://claude.ai/artifact/V6DJjBr4NfjrhvWdV1SRgH):
 *   - targets from the verdicts (369, Creampie gangbang, Reverse gangbang, ATOGM → W2, Fingering, Lap dance, Dry humping,
 *     Irrumatio, Pee drinking · degrading, Humiliation, Enema 7, Smothering, Breast bondage, Felching)
 *   - the verb "bind" (Manipulate, brings B1 — blood stasis hurts; with the result "marks" B2); Breast bondage uses it,
 *     a new template "Breast bondage · discoloured" carries the result
 *   - squirt is no urine: Urethra takes "squirts" at −0.6 (K1 5.5 → 4.9)
 *   - the families that act on the body offer the detail "result" (marks)
 *   - template drafts: Felching (cum passed on from her pussy), Smothering (sit on), DP with toy (the toy his),
 *     Lesbian fingering (insert), and the old stand-in verbs (slap, writes on, choke, spits, rough)
 * No photo uses these: no photo value may move (checked). Dry run values the changed templates in the sandbox;
 * --apply writes, then re-values every reference.
 *
 *     npx tsx scripts/scene-references-review-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-references-review-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
type Ref = { w: string } | { m: number } | { someone: true };
type Target = { person: string; strand: string; value: number };

/** name → its new targets: [value, the strand it must have] keeps the person (skipped where the template lies in
 * another strand — another tenant's older draft); a list replaces the targets */
const TARGETS: Record<string, [number, string] | Target[]> = {
  "369": [6.9, "Penetration"], "Creampie gangbang": [8.5, "Finish"], "Reverse gangbang": [6.9, "Penetration"], Fingering: [5.5, "Openings"],
  "Lap dance": [3, "On the body"], "Dry humping": [3, "On the body"], Irrumatio: [8.8, "Openings"], "Pee drinking · degrading": [9, "Body function"],
  Humiliation: [9, "Showing herself"], Enema: [7, "Openings"], "Squirting show": [4.9, "Body function"],
  ATOGM: [{ person: "W2", strand: "Openings", value: 8 }],
  Smothering: [{ person: "W1", strand: "Oral", value: 5 }],
  "Breast bondage": [{ person: "W1", strand: "On the body", value: 8 }],
  Felching: [{ person: "W1", strand: "Finish", value: 7.5 }],
  "Lesbian fingering": [{ person: "W1", strand: "Openings", value: 5.5 }],
  "DP with toy": [{ person: "W1", strand: "Openings", value: 6.9 }],
  "Face slapping": [{ person: "W1", strand: "On the body", value: 8 }],
  "Breast slapping": [{ person: "W1", strand: "On the body", value: 8 }],
  "Writing on the body": [{ person: "W1", strand: "On the body", value: 9 }],
};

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
    try {
      await prisma.$transaction(async (tx) => {
        const sessions = (await tx.photoAct.findMany({ distinct: ["sessionId"], select: { sessionId: true } })).map((x) => x.sessionId);
        const valuesOf = async () => {
          const r = new Map<string, number>();
          for (let i = 0; i < sessions.length; i += 200) for (const rows of (await getSphereValues(sessions.slice(i, i + 200), tx)).values()) for (const row of rows) for (const a of row.acts) r.set(`${a.photoActId}|${row.contributionId}`, a.value);
          return r;
        };
        const before = await valuesOf();
        const sites = new Map((await tx.intensitySite.findMany({ select: { id: true, name: true } })).map((s) => [s.name, s.id]));
        const siteOf = (n: string) => { const id = sites.get(n); if (!id) throw new Error(`port ${n} missing`); return id; };
        const abuse = new Map((await tx.intensityStep.findMany({ where: { strand: { sphere: "ABUSE" } }, select: { id: true, code: true } })).map((s) => [s.code, s.id]));

        // ── catalogue ──
        const manipulate = await tx.intensityActionFamily.findFirst({ where: { name: "Manipulate" }, select: { id: true } });
        let bind = await tx.intensityAction.findUnique({ where: { name: "bind" }, select: { id: true } });
        if (!bind && manipulate) {
          const last = (await tx.intensityAction.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0;
          bind = await tx.intensityAction.create({ data: { name: "bind", description: "Bound tight so the blood stays — it hurts; discoloured (result marks): B2", familyId: manipulate.id, bringsAbuseStepId: abuse.get("B1") ?? null, sortOrder: last + 1 }, select: { id: true } });
          note("Catalogue", `+ verb bind (Manipulate) → brings B1${abuse.get("B1") ? "" : " (no B1 here)"}`);
        }
        if (bind) {
          await tx.intensitySiteMeans.upsert({ where: { siteId_actionId: { siteId: siteOf("Hand"), actionId: bind.id } }, create: { siteId: siteOf("Hand"), actionId: bind.id, sizes: [] }, update: {} });
          for (const p of ["Breasts", "Nipples", "Outer labia", "Thighs"]) {
            const k = { siteId_actionId: { siteId: siteOf(p), actionId: bind.id } };
            if (!(await tx.intensitySiteAction.findUnique({ where: k }))) { await tx.intensitySiteAction.create({ data: { siteId: siteOf(p), actionId: bind.id, points: 0 } }); note("Catalogue", `${p} takes bind (0)`); }
          }
        }
        const squirts = await tx.intensityAction.findUnique({ where: { name: "squirts" }, select: { id: true } });
        if (squirts) {
          const k = { siteId_actionId: { siteId: siteOf("Urethra"), actionId: squirts.id } };
          const had = await tx.intensitySiteAction.findUnique({ where: k });
          if (!had || had.points !== -0.6) { await tx.intensitySiteAction.upsert({ where: k, create: { siteId: siteOf("Urethra"), actionId: squirts.id, points: -0.6 }, update: { points: -0.6 } }); note("Catalogue", `Urethra · squirts: ${had?.points ?? "—"} → −0.6 (squirt is no urine: K1 5.5 → 4.9)`); }
        }
        for (const f of await tx.intensityActionFamily.findMany({ where: { rule: { in: ["MANIPULATE", "CONTROL"] } }, select: { id: true, name: true, details: true } })) {
          if (f.details.length && !f.details.includes("result")) { await tx.intensityActionFamily.update({ where: { id: f.id }, data: { details: [...f.details, "result"] } }); note("Catalogue", `${f.name}: offers the detail result (marks)`); }
        }

        // ── templates ──
        const action = new Map((await tx.intensityAction.findMany({ select: { id: true, name: true, bringsAbuseStepId: true } })).map((a) => [a.name, a]));
        const actionOf = (n: string) => { const a = action.get(n); if (!a) throw new Error(`verb ${n} missing`); return a.id; };
        const objectOf = async (n: string) => (await tx.intensityObject.findFirst({ where: { name: n }, select: { id: true } }))?.id ?? null;
        const rough = (await tx.intensityActionExtraOption.findFirst({ where: { name: "rough", group: { name: "Pace", action: { name: "insert" } } }, select: { id: true } }))?.id;
        const W1: Ref = { w: "W1" }, W2: Ref = { w: "W2" }, M1: Ref = { m: 1 };
        const mk = (from: Ref | null, fromPort: string | null, verb: string, to: Ref, toPort: string, more: Partial<SDraft> = {}): SDraft => ({
          from, fromSiteId: fromPort ? siteOf(fromPort) : null, objectId: null, size: null, fluid: null, to, toSiteId: siteOf(toPort), actionId: actionOf(verb),
          leads: null, depth: null, manners: [], result: null, gradeStepId: null, extraOptionIds: [], sits: false, ...more,
        } as SDraft);
        const sex = () => mk(M1, "Penis", "insert", W1, "Pussy");
        const toyM = await objectOf("Toy M (generic)");
        const DRAFTS: Record<string, { sentences?: SDraft[]; addSentences?: SDraft[] }> = {
          Felching: { sentences: [mk(M1, "Penis", "ejaculates", W2, "Pussy", { fluid: "cum" }), mk(W2, "Pussy", "lets go", W1, "Mouth", { fluid: "cum", result: "passed on" }), mk(W1, "Mouth", "lick", W2, "Pussy")] },
          Smothering: { sentences: [mk(M1, "His mouth", "lick", W1, "Pussy", { leads: "TARGET" }), mk(W1, "Buttocks", "touch", M1, "His face", { leads: "SOURCE" })] },
          "DP with toy": { sentences: [sex(), mk(M1, "Hand", "insert", W1, "Anus", { objectId: toyM })] },
          "Lesbian fingering": { sentences: [mk(W2, "Hand", "insert", W1, "Pussy", { size: "2 fingers" })] },
          "Breast bondage": { sentences: [mk(M1, "Hand", "bind", W1, "Breasts")] },
          "Face slapping": { sentences: [mk(M1, "Hand", "slap", W1, "Face")] },
          "Breast slapping": { sentences: [mk(M1, "Hand", "slap", W1, "Breasts")] },
          "Pussy slapping": { sentences: [mk(M1, "Hand", "slap", W1, "Pussy")] },
          "Ass slapping during sex": { sentences: [sex(), mk(M1, "Hand", "slap", W1, "Buttocks")] },
          "Writing on the body": { sentences: [mk(M1, "Hand", "writes on", W1, "Trunk")] },
          Choking: { sentences: [sex(), mk(M1, "Hand", "choke", W1, "Neck")] },
          "Spit in face": { sentences: [sex(), mk(M1, "His mouth", "spits", W1, "Face", { fluid: "saliva" })] },
          "Rough sex": { sentences: [mk(M1, "Penis", "insert", W1, "Pussy", { extraOptionIds: rough ? [rough] : [] })] },
        };
        const bringsOf = new Map([...action.values()].map((a) => [a.id, a.bringsAbuseStepId]));
        const codeOf = new Map([...abuse].map(([c, id]) => [id, c]));
        const touched: { id: string; name: string; target: string }[] = [];
        for (const t of await tx.descriptionTemplate.findMany({ where: { name: { in: [...new Set([...Object.keys(TARGETS), ...Object.keys(DRAFTS)])] } }, select: { id: true, name: true, draft: true, targets: true } })) {
          const d = JSON.parse(JSON.stringify(t.draft)) as Draft;
          d.persons ??= []; d.sentences ??= [];
          const plan = DRAFTS[t.name];
          const what: string[] = [];
          if (plan?.sentences) { d.sentences = plan.sentences; what.push(`${plan.sentences.length} sentences`); }
          // a frame set by hand drops where a verb (or a result) brings the same
          const w1 = d.persons.find((p) => "w" in p.ref && p.ref.w === "W1");
          if (w1?.abuseStepId) {
            const brought = new Set(d.sentences.filter((s) => "w" in s.to && s.to.w === "W1").flatMap((s) => [bringsOf.get(s.actionId), s.result === "marks" ? abuse.get("B2") : null]).filter(Boolean));
            if (brought.has(w1.abuseStepId)) { what.push(`frame ${codeOf.get(w1.abuseStepId)} set by hand dropped (brought)`); w1.abuseStepId = null; }
            else if (t.name === "Smothering") { what.push(`frame ${codeOf.get(w1.abuseStepId)} on her dropped (the control is hers)`); w1.abuseStepId = null; }
          }
          let targets = (t.targets ?? []) as Target[];
          const nt = TARGETS[t.name];
          const isPair = (x: unknown): x is [number, string] => Array.isArray(x) && typeof x[0] === "number";
          if (isPair(nt)) {
            if (targets[0]?.strand === nt[1]) { targets = targets.map((x, i) => (i === 0 ? { ...x, value: nt[0] } : x)); what.push(`target → ${targets.map((x) => `${x.person} ${x.strand} ${x.value}`).join(", ")}`); }
            else what.push(`target left (it lies in ${targets[0]?.strand ?? "—"}, not ${nt[1]})`);
          } else if (nt) { targets = nt; what.push(`target → ${targets.map((x) => `${x.person} ${x.strand} ${x.value}`).join(", ")}`); }
          await tx.descriptionTemplate.update({ where: { id: t.id }, data: { draft: d as never, targets: targets as never } });
          touched.push({ id: t.id, name: t.name, target: targets.map((x) => `${x.person} ${x.strand} ${x.value}`).join(", ") });
          note("Templates", `${t.name}: ${what.join(" · ")}`);
        }
        // the discoloured variant
        const bb = await tx.descriptionTemplate.findUnique({ where: { name: "Breast bondage" }, select: { strandId: true, sortOrder: true } });
        if (bb && !(await tx.descriptionTemplate.findUnique({ where: { name: "Breast bondage · discoloured" } }))) {
          const draft = { persons: [], sentences: [mk(M1, "Hand", "bind", W1, "Breasts", { result: "marks" })], focus: null, exposure: null, details: null, exposureChecked: false, publicId: null, sitsOff: [] };
          const n = await tx.descriptionTemplate.create({ data: { name: "Breast bondage · discoloured", aliases: ["Tit bondage purple"], description: "Breasts bound until they turn purple — visible marks (B2).", strandId: bb.strandId, sortOrder: bb.sortOrder, draft: draft as never, targets: [{ person: "W1", strand: "On the body", value: 8.5 }] as never }, select: { id: true } });
          touched.push({ id: n.id, name: "Breast bondage · discoloured", target: "W1 On the body 8.5" });
          note("Templates", "+ Breast bondage · discoloured (bind · result marks → B2), target 8.5");
        }
        // the model's new rules move these without a change of their own — shown in the report
        for (const t of await tx.descriptionTemplate.findMany({ where: { name: { in: ["Cum swap", "Orgy", "Squirting orgasm"] } }, select: { id: true, name: true, targets: true } }))
          if (!touched.some((x) => x.id === t.id)) touched.push({ id: t.id, name: t.name, target: ((t.targets ?? []) as Target[]).map((x) => `${x.person} ${x.strand} ${x.value}`).join(", ") });
        const missing = [...new Set([...Object.keys(TARGETS), ...Object.keys(DRAFTS)])].filter((n) => !touched.some((t) => t.name === n));
        if (missing.length) note("Templates", `not on this tenant: ${missing.join(", ")}`);

        // references before → after (dry run: in the sandbox; --apply re-values every reference after the commit)
        const stored = await tx.setting.findUnique({ where: { key: TEMPLATE_VALUES_KEY } });
        const was = (stored ? JSON.parse(stored.value).values : {}) as Record<string, Target[]>;
        const fmt = (xs: Target[]) => xs.map((x) => `${x.person} ${x.strand} ${x.value}`).join(", ") || "—";
        if (!apply && touched.length) {
          const drafts = await tx.descriptionTemplate.findMany({ where: { id: { in: touched.map((t) => t.id) } }, select: { id: true, draft: true } });
          const values = await valueTemplatesInTx(tx, drafts.map((x) => ({ key: x.id, draft: x.draft as unknown as Draft })));
          for (const t of touched) {
            const peak = new Map<string, Target>();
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
      note("References", `re-valued ${(await recomputeTemplateValues()).count} templates`);
    }
    console.log(`# Reference review — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
