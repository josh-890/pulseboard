/**
 * Scale calibration S4 — the fit (2026-12-20). Reads the current version's judgments and prints:
 * - every boundary on 0 … 10 twice: as judged directly (Scheffé, rounds 1 and 3) and from its consequence profile
 *   (the level weights fitted over all judgments), next to its present value;
 * - the level weights (what one step up in each attribute adds, on the 0 … 10 scale);
 * - consistency: circular triads among the boundaries, the mirrored repeats, the profile model's residual;
 * - the rarity check: how many of the tenant's people crossed each boundary (Rasch-style logit) and the rank
 *   correlation with the fitted values.
 * Reads the live data only; writes nothing outside the calibration — with --save the result is stored as an immutable
 * ScaleFit. Isolation (ADR-0045): no catalogue value changes here.
 * --pin "Integrity=9.5,Dignity=9.2" holds boundaries at values set by the user (expert anchors, 2026-12-20); the
 * judgments place everything else around them, and the residual shows what the anchors cost.
 *
 * --model saturation (2026-12-21) fits v = c · (1 − e^(−s)) instead of the plain sum (the level weights print as each
 * level's value alone); nominal attributes (H) get one weight per category.
 *
 *     npx tsx scripts/scale-calibration-fit.ts <tenant|default> [--model additive|saturation] [--pin "Label=value,…"] [--save]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const save = args.includes("--save");
const pinAt = args.indexOf("--pin");
const modelAt = args.indexOf("--model");
const MODEL = modelAt >= 0 ? args[modelAt + 1] ?? "" : "additive";
if (!["additive", "saturation"].includes(MODEL)) { console.error("--model additive | saturation"); process.exit(1); }
const PINS = pinAt >= 0 ? (args[pinAt + 1] ?? "").split(",").filter(Boolean).map((s) => { const [label, v] = s.split("="); return { label: label!.trim(), value: Number(v) }; }) : [];
const TENANT = args.filter((a, i) => !a.startsWith("--") && (pinAt < 0 || i !== pinAt + 1) && (modelAt < 0 || i !== modelAt + 1))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scale-calibration-fit.ts <tenant|default> [--model additive|saturation] [--pin \"Label=value,…\"] [--save]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

const METHOD = `scheffe-direct + ${MODEL === "saturation" ? "saturating profiles v2" : "nnls-profiles v1"}${PINS.length ? " + expert anchors" : ""}`;
const f1 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : v.toFixed(1));

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const fit = await import("../src/lib/scale-fit");
  const { fitPoints, placementState } = await import("../src/lib/scale-categories");
  const { findIssues, openIssues } = await import("../src/lib/scale-issues");
  // axes beyond their range (2027-01-01: Z from strain 2) are not counted
  const { valuedLevels } = await import("../src/lib/scale-strain");

  const run = async () => {
    const version = await prisma.scaleVersion.findFirst({ where: { isCurrent: true }, select: { id: true, name: true, frozenAt: true } });
    if (!version) { console.log("No current calibration version."); return; }
    const [attributes, rawProfiles, rawJudgments, revisions, acceptedRows] = await Promise.all([
      prisma.scaleAttribute.findMany({ where: { versionId: version.id }, orderBy: { sortOrder: "asc" }, select: { key: true, name: true, nominal: true, levels: { orderBy: { ordinal: "asc" }, select: { ordinal: true, name: true } } } }),
      prisma.scaleProfile.findMany({ where: { versionId: version.id }, orderBy: { sortOrder: "asc" }, select: { id: true, kind: true, label: true, vignette: true, sortOrder: true, priorValue: true,
        boundary: { select: { value: true, title: true, steps: { select: { id: true, code: true, strandId: true, sortOrder: true } } } },
        levels: { select: { attribute: { select: { key: true } }, level: { select: { ordinal: true } } } } } }),
      prisma.scaleJudgment.findMany({ where: { versionId: version.id }, orderBy: { createdAt: "asc" }, select: { id: true, round: true, leftProfileId: true, rightProfileId: true, choice: true, strength: true, repeatOfId: true, recommendedChoice: true, recommendedStrength: true } }),
      prisma.scaleJudgmentRevision.findMany({ where: { judgment: { versionId: version.id } }, orderBy: { createdAt: "asc" }, select: { judgmentId: true, oldChoice: true, oldStrength: true, reason: true } }),
      prisma.scaleIssueAccepted.findMany({ where: { versionId: version.id }, select: { kind: true, key: true } }),
    ]);
    const priorOf = new Map(rawProfiles.map((p) => [p.id, p.priorValue]));
    const profiles = rawProfiles.map((p) => ({ id: p.id, kind: p.kind, label: p.label, vignette: p.vignette, sortOrder: p.sortOrder, levels: valuedLevels(Object.fromEntries(p.levels.map((l) => [l.attribute.key, l.level.ordinal]))), boundary: p.boundary }));
    const byId = new Map(profiles.map((p) => [p.id, p]));
    const boundaries = profiles.filter((p) => p.kind === "BOUNDARY");
    const zero = profiles.find((p) => p.kind === "ANCHOR");
    const control = boundaries.find((p) => (p.levels.A ?? 0) === Math.max(...boundaries.map((b) => b.levels.A ?? 0)) && p.label.startsWith("Control"));
    const rounds = [1, 2, 3].map((r) => rawJudgments.filter((j) => j.round === r).length);
    console.log(`# Scale calibration fit — ${TENANT} — ${version.name}${version.frozenAt ? "" : " (open)"} — ${rawJudgments.length} judgments (round 1: ${rounds[0]} · 2: ${rounds[1]} · 3: ${rounds[2]})\n`);
    if (!rawJudgments.length) { console.log("Nothing judged yet."); return; }

    // direct: the boundaries and the anchor as judged (all rounds, synthetic profiles left out)
    const isDirect = (id: string) => byId.get(id)?.kind !== "SYNTHETIC";
    const direct = fit.fitDirect(rawJudgments, isDirect);
    const dz = zero && direct.judged.has(zero.id) ? direct.position.get(zero.id)! : null;
    const dt = control && direct.judged.has(control.id) ? direct.position.get(control.id)! : null;
    const directMap = dz != null && dt != null ? fit.anchorMap(dz, dt) : null;

    // profiles: every judgment
    const levelsOf = new Map(attributes.map((a) => [a.key, Math.max(...a.levels.map((l) => l.ordinal))]));
    const combos = profiles.filter((p) => p.kind === "SYNTHETIC" && "G" in p.levels && "X" in p.levels).map((p) => [p.levels.G!, p.levels.X!] as [number, number]);
    const nominal = new Set(attributes.filter((a) => a.nominal).map((a) => a.key));
    const model = fit.profileModel(levelsOf, combos, ["G", "X"], nominal);
    const pins = PINS.map(({ label, value }) => {
      const p = boundaries.find((b) => b.label === label);
      if (!p || !Number.isFinite(value)) throw new Error(`--pin: no boundary "${label}" or no value`);
      return { profile: p, value };
    });
    if (pins.length && !control) throw new Error("--pin needs the Control boundary as the top");
    // round 4 (v2): the values set on the ruler bind each placed profile like about two judgments
    const ratings = await prisma.scaleRating.findMany({ where: { versionId: version.id }, orderBy: { createdAt: "asc" }, select: { profileId: true, value: true, repeatOfId: true, id: true, categoryId: true } });
    // the value belongs to the category (2026-12-21): one data point per placed category / single photo — its reference
    // photo with the current value (a correction replaces it); repeats are measurements of their own
    const unitPhotos = (await prisma.scaleProfile.findMany({ where: { versionId: version.id, kind: "PLACED" }, select: { id: true, categoryId: true, details: true } })).map((p) => ({ profileId: p.id, categoryId: p.categoryId, details: p.details }));
    const placedState = placementState(unitPhotos, ratings);
    const points = fitPoints(placedState);
    const counted = [...points.map((x) => ({ profileId: x.profileId, value: x.value })), ...ratings.filter((r) => r.repeatOfId)];
    const placements = counted.flatMap((r) => { const p = byId.get(r.profileId); return p && control ? [{ profile: p, value: r.value, weight: fit.PLACEMENT_WEIGHT }] : []; });
    const anchors = [...pins, ...placements];
    const sat = MODEL === "saturation" ? fit.fitProfilesSaturating(model, byId, rawJudgments, anchors, control) : null;
    const weights = sat ? sat.weights : fit.fitProfiles(model, byId, rawJudgments, anchors, control);
    if (pins.length) console.log(`Expert anchors: ${pins.map((p) => `${p.profile.label} = ${p.value}`).join(" · ")}\n`);
    const pv = (p: { levels: Record<string, number> }) => (sat ? fit.saturatedValue(model, sat, p as never) : fit.profileValue(model, weights, p as never));
    const pTop = control ? pv(control) : NaN;
    const profileMap = fit.anchorMap(0, pTop);

    // rarity: who crossed each boundary — an act of hers at one of its steps or higher in that strand
    const acts = await prisma.photoAct.findMany({ select: { strandId: true, step: { select: { sortOrder: true } }, abuseStep: { select: { strandId: true, sortOrder: true } }, participants: { select: { contribution: { select: { personId: true } } } } } });
    const reached = new Map<string, Map<string, number>>(); // person → strand → highest step sortOrder
    const mark = (person: string, strand: string, sort: number) => { const m = reached.get(person) ?? new Map<string, number>(); m.set(strand, Math.max(m.get(strand) ?? -1, sort)); reached.set(person, m); };
    for (const a of acts) for (const pa of a.participants) {
      const person = pa.contribution?.personId;
      if (!person) continue;
      if (a.step) mark(person, a.strandId, a.step.sortOrder);
      if (a.abuseStep) mark(person, a.abuseStep.strandId, a.abuseStep.sortOrder);
    }
    const people = reached.size;
    const crossedBy = (p: (typeof profiles)[number]) => {
      const own = p.label.match(/· (\w+)$/)?.[1];
      const steps = (p.boundary?.steps ?? []).filter((s) => !own || s.code === own);
      if (!steps.length) return null;
      let n = 0;
      for (const m of reached.values()) if (steps.some((s) => (m.get(s.strandId) ?? -1) >= s.sortOrder)) n++;
      return n;
    };

    const rows = boundaries.map((b) => {
      const crossed = crossedBy(b);
      return {
        label: b.label, present: b.boundary?.value ?? null,
        direct: directMap && direct.judged.has(b.id) ? directMap(direct.position.get(b.id)!) : null,
        directRaw: direct.judged.has(b.id) ? direct.position.get(b.id)! : null,
        profile: profileMap(pv(b)),
        profileRaw: pv(b), crossed, rarity: crossed == null || !people ? null : fit.rarityLogit(crossed, people),
      };
    });
    console.log("## Boundaries (0 = nothing given up · 10 = Control)\n");
    const anchored = !!directMap && Number.isFinite(pTop) && pTop > 0;
    console.log(`| Boundary | present | direct${anchored ? "" : " (raw)"} | profile${anchored ? "" : " (raw)"} | crossed by | rarity (logit) |`);
    console.log("|---|---|---|---|---|---|");
    for (const r of rows) console.log(`| ${r.label} | ${f1(r.present)} | ${f1(anchored ? r.direct : r.directRaw)} | ${f1(anchored ? r.profile : r.profileRaw)}${PINS.some((p) => p.label === r.label) ? " (anchor)" : ""} | ${r.crossed == null ? "—" : `${r.crossed} / ${people}`} | ${f1(r.rarity)} |`);
    if (!anchored) console.log(`\n(raw = positions in answer steps, not yet on 0 … 10 — anchored once Anchor 0 and Control are judged)`);

    console.log(sat ? "\n## Level values (each level alone, on 0 … 10)\n" : "\n## Level weights (what one level up adds, on 0 … 10)\n");
    const scaled = new Map([...weights].map(([k, w]) => [k, Number.isFinite(pTop) && pTop > 0 ? (w / pTop) * 10 : NaN]));
    if (sat) {
      // saturation: a level's own value (that level alone, on 0 … 10); the weights themselves live in the exponent
      console.log(`(saturating: v = c · (1 − e^(−s)), asymptote ${f1(profileMap(sat.c))} on the scale; each level below = its value alone)\n`);
      for (const k of [...scaled.keys()]) {
        const lv = Object.fromEntries(k.split("+").map((x) => { const [kk, o] = x.split(":"); return [kk!, Number(o)]; }));
        scaled.set(k, profileMap(pv({ levels: lv })));
      }
    }
    for (const a of attributes) {
      if (a.key === "G" || a.key === "X") continue;
      console.log(`- ${a.key} ${a.name}: ${a.levels.filter((l) => l.ordinal > 0).map((l) => `${l.name} ${sat ? "" : "+"}${f1(scaled.get(`${a.key}:${l.ordinal}`))}`).join(" · ")}`);
    }
    const gName = new Map(attributes.find((a) => a.key === "G")?.levels.map((l) => [l.ordinal, l.name]) ?? []);
    const xName = new Map(attributes.find((a) => a.key === "X")?.levels.map((l) => [l.ordinal, l.name]) ?? []);
    console.log(`- G × X: ${combos.map(([g, x]) => `${xName.get(x)} · ${gName.get(g)} ${f1(scaled.get(`G:${g}+X:${x}`))}`).join(" · ")}`);

    const tri = fit.circularTriads(rawJudgments, (id) => byId.get(id)?.kind === "BOUNDARY");
    // test-retest on the first answers: a change made to resolve a contradiction must not flatter the stability
    const firstOf = new Map<string, { choice: number; strength: number | null }>();
    for (const r of revisions) if (!firstOf.has(r.judgmentId)) firstOf.set(r.judgmentId, { choice: r.oldChoice, strength: r.oldStrength });
    const rep = fit.repeatAgreement(rawJudgments.map((j) => ({ ...j, ...(firstOf.get(j.id) ?? {}) })));
    const issues = findIssues(rawJudgments, (id) => byId.get(id)?.kind !== "SYNTHETIC");
    const open = openIssues(issues, new Set(acceptedRows.map((a) => `${a.kind}:${a.key}`)));
    const count = (xs: { kind: string }[], k: string) => xs.filter((x) => x.kind === k).length;
    let sq = 0, m = 0;
    for (const j of rawJudgments) { const l = byId.get(j.leftProfileId), r = byId.get(j.rightProfileId); if (!l || !r) continue; sq += (pv(l) - pv(r) - fit.scoreOf(j)) ** 2; m++; }
    const ranked = rows.filter((r) => r.rarity != null && Number.isFinite(r.profile));
    const rho = fit.spearman(ranked.map((r) => r.profile), ranked.map((r) => r.rarity!));
    const rhoDirect = rows.filter((r) => r.direct != null);
    console.log("\n## Consistency\n");
    console.log(`- circular triads among the boundaries: ${tri.triads} of ${tri.triples} fully judged triples`);
    console.log(`- repeats: ${rep.pairs ? `${rep.sameDirection} of ${rep.pairs} in the same direction · mean difference ${rep.meanAbsDiff.toFixed(2)} answer steps` : "none yet"}`);
    console.log(`- contradictions: ${issues.length} (circles ${count(issues, "CYCLE")} · repeats ${count(issues, "REPEAT")} · distances ${count(issues, "STRENGTH")}) — open ${open.length}, kept as intended ${issues.length - open.length}`);
    console.log(`- answers changed to resolve one: ${firstOf.size} (${revisions.length} changes)`);
    // the recommendation's pull (shown before answering): first answers against the recommendation shown
    const withRec = rawJudgments.filter((j) => j.recommendedChoice != null).map((j) => ({ j, first: firstOf.get(j.id) ?? j }));
    const same = withRec.filter(({ j, first }) => first.choice === j.recommendedChoice && first.strength === j.recommendedStrength).length;
    const sameDir = withRec.filter(({ j, first }) => Math.sign(first.choice) === Math.sign(j.recommendedChoice!)).length;
    const pull = withRec.length ? withRec.reduce((s2, { j, first }) => s2 + (fit.scoreOf(first) - fit.scoreOf({ choice: j.recommendedChoice!, strength: j.recommendedStrength })), 0) / withRec.length : 0;
    // the control: answers made before a recommendation existed, against what the priors would have recommended
    const { recommend, ANSWERS } = await import("../src/lib/scale-calibration");
    const unprompted = rawJudgments.filter((j) => j.recommendedChoice == null).flatMap((j) => {
      const r = recommend(priorOf.get(j.leftProfileId), priorOf.get(j.rightProfileId));
      return r == null ? [] : [{ first: firstOf.get(j.id) ?? j, rec: ANSWERS[r]! }];
    });
    const cSame = unprompted.filter(({ first, rec }) => first.choice === rec.choice && first.strength === rec.strength).length;
    const cDir = unprompted.filter(({ first, rec }) => Math.sign(first.choice) === Math.sign(rec.choice)).length;
    const cPull = unprompted.length ? unprompted.reduce((s2, { first, rec }) => s2 + (fit.scoreOf(first) - fit.scoreOf(rec)), 0) / unprompted.length : 0;
    console.log(`- without a recommendation (control) ${unprompted.length}: the same answer the priors would give ${cSame} · the same direction ${cDir} · mean difference ${cPull.toFixed(2)}`);
    console.log(`- recommendation shown on ${withRec.length}: the same answer ${same} · the same direction ${sameDir} · mean difference ${pull.toFixed(2)} answer steps (your answer − the recommendation, from the left)`);
    console.log(`- profile model residual (RMS, answer steps): ${m ? Math.sqrt(sq / m).toFixed(2) : "—"}`);
    if (ratings.length) {
      // model vs your value: every photo with a value (its category's, moved by its Details)
      const pr = [...placedState.photos].flatMap(([profileId, x]) => (x.value != null ? [{ r: { profileId, value: x.value }, model: profileMap(pv(byId.get(profileId)!)) }] : []));
      const firsts = new Map(ratings.filter((r) => !r.repeatOfId).map((r) => [r.id, r.value]));
      const reps = ratings.filter((r) => r.repeatOfId && firsts.has(r.repeatOfId)).map((r) => Math.abs(r.value - firsts.get(r.repeatOfId!)!));
      const worst = [...pr].sort((a, b) => Math.abs(b.r.value - b.model) - Math.abs(a.r.value - a.model)).slice(0, 5);
      console.log(`- placements: ${ratings.length} → ${points.length} data points (categories + single photos) (${reps.length} repeats, mean difference ${reps.length ? (reps.reduce((s2, x) => s2 + x, 0) / reps.length).toFixed(2) : "—"} points) · model vs your value RMS ${Math.sqrt(pr.reduce((s2, x) => s2 + (x.r.value - x.model) ** 2, 0) / pr.length).toFixed(2)} points`);
      for (const w of worst) console.log(`    furthest: ${byId.get(w.r.profileId)!.label} — yours ${w.r.value.toFixed(1)}, model ${w.model.toFixed(1)}`);
    }
    console.log(`- direct vs profile (rank): ${rhoDirect.length > 2 ? fit.spearman(rhoDirect.map((r) => r.direct!), rhoDirect.map((r) => r.profile)).toFixed(2) : "—"}`);
    console.log(`- profile vs rarity (rank, ${ranked.length} boundaries, ${people} people): ${Number.isFinite(rho) ? rho.toFixed(2) : "—"}`);

    if (save) {
      const result = { model: MODEL, asymptote: sat ? profileMap(sat.c) : null, pins: PINS, rows, weights: Object.fromEntries(scaled), consistency: { triads: tri, repeats: rep, issues: { all: issues.length, open: open.length }, revised: firstOf.size, recommendation: { shown: withRec.length, same, sameDirection: sameDir, meanDiff: pull, control: { n: unprompted.length, same: cSame, sameDirection: cDir, meanDiff: cPull } }, rms: m ? Math.sqrt(sq / m) : null, rhoRarity: rho }, people };
      const saved = await prisma.scaleFit.create({ data: { versionId: version.id, method: METHOD, judgmentCount: rawJudgments.length, result: JSON.parse(JSON.stringify(result)) } });
      console.log(`\nSaved as ScaleFit ${saved.id}.`);
    } else console.log("\n(not saved — --save stores this result as a ScaleFit)");
  };

  if (TENANT === "default") await run();
  else await runWithTenant(TENANT, run);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
