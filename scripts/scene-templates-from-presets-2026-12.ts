/**
 * Presets → description templates (scene-description, 2026-12-15 — plan: "PRESETS → TEMPLATES"). Every preset becomes a
 * template with placeholders W1 … / M1 … (a reference for the calibration too), sorted into four groups for the report:
 *
 *   A  same as a name — one sentence whose name is the preset's (its aliases join the name; in the search only once)
 *   B  template — 1–3 sentences (+ grade, object, ways, interpretations, Exposure / Details)
 *   C  style without a sentence — Lingerie, Art nude … (a tag rather than a template? — for the user)
 *   D  needs a sentence — fluid / finish (a sentence proposed here, the user confirms) or nothing to go on
 *
 * Per preset: its sentences as read, today's value (the old card's, as the Spheres map shows it) → the value the real
 * derivation gives the template in a sandbox (rolled back). Dry run by default; nothing is written.
 *
 * --apply (step 2.3, 2026-12-15 — the report was gone through with the user): writes every preset as a template (upsert
 * by its preset) with the target = today's value, its origin, the style tags, "same as name"; group A's aliases join
 * the name. Needs the starting stock first (names, solo / poses, marks — Body and the marks). The presets stay.
 *
 *     npx tsx scripts/scene-templates-from-presets-2026-12.ts <tenant|default> [report.md]
 */

import dotenv from "dotenv";
import { writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
const REPORT = args.filter((a) => !a.startsWith("--"))[1] ?? null;
const APPLY = args.includes("--apply");
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-templates-from-presets-2026-12.ts <tenant|default> [report.md]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

type Group = "A" | "B" | "C" | "D";

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSpheresCatalog } = await import("../src/lib/services/intensity-spheres-catalog-service");
  const { getIntensityMax } = await import("../src/lib/services/intensity-catalog-service");
  const { applyPreset, presetSample, previewValues, sampleState } = await import("../src/components/intensity/rating-card/rating-card-model");
  const { nameOf } = await import("../src/components/intensity/description-editor/description-model");
  const { valueTemplatesInTx } = await import("../src/lib/services/description-template-service");
  const { ensureMarksStock } = await import("../src/lib/services/person-marks-stock");
  type Draft = import("../src/lib/services/description-editor-service").DescriptionDraft;
  type Sentence = import("../src/lib/services/description-editor-service").SentenceDraft;
  type Ref = import("../src/lib/services/description-editor-service").Ref;

  const run = async () => {
    if (APPLY) {
      // the drafts take the real port Body and the marks — they must exist before (the sandbox's would be rolled back)
      const ok = (await prisma.intensitySite.count({ where: { name: "Body" } })) && (await prisma.intensityMark.count({ where: { name: { in: ["ass to mouth", "orgasm"] } } })) === 2;
      if (!ok) throw new Error("Run scripts/scene-catalogue-marks-2026-12.ts --apply first (the port Body, the marks)");
    }
    const cat = await getSpheresCatalog();
    const cap = await getIntensityMax();
    const presets = await prisma.intensityPreset.findMany({
      orderBy: [{ strand: { sortOrder: "asc" } }, { sortOrder: "asc" }],
      select: { id: true, name: true, aliases: true, description: true, strandId: true, stepId: true, payload: true, strand: { select: { name: true } }, step: { select: { id: true, code: true } }, _count: { select: { photoActs: true } } },
    });
    const sites = new Map((await prisma.intensitySite.findMany({ select: { id: true, name: true } })).map((x) => [x.name, x.id]));
    const siteName = new Map([...sites].map(([n, id]) => [id, n]));
    const actions = await prisma.intensityAction.findMany({ include: { extraGroups: { include: { options: true } } } });
    const actionId = new Map(actions.map((a) => [a.name, a.id]));
    const actionName = new Map(actions.map((a) => [a.id, a.name]));
    const objects = await prisma.intensityObject.findMany({ select: { id: true, name: true, kind: true } });
    const objectName = new Map(objects.map((o) => [o.id, o.name]));
    const names = (await prisma.intensitySentenceName.findMany({ orderBy: { sortOrder: "asc" } })).map((n) => ({
      id: n.id, name: n.name, aliases: n.aliases, actionId: n.actionId, fromSiteIds: n.fromSiteIds, sizes: n.sizes,
      object: (n.object === "none" || n.object === "held" || n.object === "worn" ? n.object : null) as "none" | "held" | "worn" | null,
      toSiteIds: n.toSiteIds, leads: n.leads, otherPerson: n.otherPerson, depth: n.depth, gradeStepIds: n.gradeStepIds,
    }));
    const steps = await prisma.intensityStep.findMany({ select: { id: true, code: true, strand: { select: { name: true } } } });
    const stepId = (strand: string, code: string) => steps.find((s) => s.strand.name === strand && s.code === code)?.id ?? null;

    const BODY_PORT: Record<string, [string, string | null]> = {
      "1 finger": ["Hand", "1 finger"], "2 fingers": ["Hand", "2 fingers"], "3 fingers": ["Hand", "3 fingers"], "4 fingers": ["Hand", "4 fingers"],
      "hand (to the knuckles)": ["Hand", "hand"], fist: ["Hand", "fist"], "two hands": ["Hand", "two hands"],
      penis: ["Penis", null], tongue: ["Mouth", null], foot: ["Feet", null], toes: ["Feet", null], fingers: ["Hand", null], hand: ["Hand", null], hands: ["Hand", null],
      mouth: ["Mouth", null], lips: ["Mouth", null],
    };
    const ref = (p: string): Ref => (p.startsWith("M") ? { m: Number(p.slice(1)) || 1 } : { w: p });
    const blank = (): Draft => ({ persons: [], sentences: [], focus: null, exposure: null, details: null, exposureChecked: false, publicId: null, sitsOff: [] });
    const sentenceText = (s: Sentence) => {
      const who = (r: Ref | null) => (!r ? "—" : "w" in r ? r.w : "m" in r ? `M${r.m}` : "someone");
      const obj = s.objectId ? ` [${objectName.get(s.objectId)}${s.manners.includes("worn") ? ", worn" : ""}]` : "";
      return `${who(s.from)}${s.fromSiteId ? ` · ${siteName.get(s.fromSiteId)}` : ""}${s.size ? ` (${s.size})` : ""}${obj} ─${actionName.get(s.actionId)}→ ${who(s.to)} · ${siteName.get(s.toSiteId)}`
        + `${s.leads ? ` ● ${s.leads === "TARGET" ? who(s.to) : s.leads === "SOURCE" ? who(s.from) : "both"}` : ""}${s.depth ? ` · ${s.depth}` : ""}${s.fluid ? ` · ${s.fluid}` : ""}${s.result ? ` · ${s.result}` : ""}`
        + `${s.gradeStepId ? ` · ${steps.find((x) => x.id === s.gradeStepId)?.code}` : ""}${s.extraOptionIds.length ? ` · +${s.extraOptionIds.length} extra` : ""}`;
    };

    // fluid / finish without a sentence (D): the sentence proposed from the step, as the S3 migration does for acts
    const FLUID: Record<string, { from: string; port: string; verb: string; fluid: string; to: string; result?: string; men?: number }> = {
      "Body function K1": { from: "W1", port: "Urethra", verb: "lets go", fluid: "urine", to: "Urethra" },
      "Body function K2": { from: "M1", port: "Penis", verb: "lets go", fluid: "urine", to: "Trunk" },
      "Body function K3": { from: "M1", port: "Penis", verb: "ejaculates", fluid: "cum", to: "Face", men: 3 },
      "Body function K4": { from: "M1", port: "Penis", verb: "lets go", fluid: "urine", to: "Mouth" },
      "Body function K5": { from: "M1", port: "Penis", verb: "lets go", fluid: "urine", to: "Mouth", result: "swallowed" },
      "Finish F1": { from: "M1", port: "Penis", verb: "ejaculates", fluid: "cum", to: "Trunk" },
      "Finish F2": { from: "M1", port: "Penis", verb: "ejaculates", fluid: "cum", to: "Face" },
      "Finish F3": { from: "M1", port: "Penis", verb: "ejaculates", fluid: "cum", to: "Mouth" },
      "Finish F4": { from: "M1", port: "Penis", verb: "ejaculates", fluid: "cum", to: "Pussy" },
      "Finish F5": { from: "M1", port: "Penis", verb: "ejaculates", fluid: "cum", to: "Mouth", result: "swallowed" },
    };
    const BY_NAME: Record<string, Partial<(typeof FLUID)[string]>> = {
      "Squirting show": { from: "W1", port: "Urethra", verb: "squirts", fluid: "squirt", to: "Urethra" },
      "Gokkun": { from: "M1", port: "Penis", verb: "ejaculates", fluid: "cum", to: "Mouth", result: "swallowed" },
      "Multiple facials": { men: 2 }, "Cum on tits": { to: "Breasts" }, "Cum on ass": { to: "Buttocks" }, "Anal creampie": { to: "Anus" },
    };
    const landingOf = (name: string): Partial<(typeof FLUID)[string]> => {
      const n = name.toLowerCase();
      if (/^pee|piss|golden shower/.test(n)) return {};
      if (/swallow|gokkun/.test(n)) return { from: "M1", port: "Penis", verb: "ejaculates", fluid: "cum", to: "Mouth", result: "swallowed" };
      if (/anal creampie/.test(n)) return { from: "M1", port: "Penis", verb: "ejaculates", fluid: "cum", to: "Anus", result: "" };
      if (/creampie/.test(n)) return { from: "M1", port: "Penis", verb: "ejaculates", fluid: "cum", to: "Pussy", result: "" };
      if (/facial/.test(n)) return { from: "M1", port: "Penis", verb: "ejaculates", fluid: "cum", to: "Face", result: "" };
      if (/cum in mouth/.test(n)) return { from: "M1", port: "Penis", verb: "ejaculates", fluid: "cum", to: "Mouth", result: "" };
      if (/on tits/.test(n)) return { to: "Breasts" };
      if (/on ass/.test(n)) return { to: "Buttocks" };
      return {};
    };
    const NO_PROPOSAL = /electro|needle|knife/i;

    // what needs the sandbox's catalogue (the port Body, the person marks): done inside the transaction
    type Lookups = { site: (n: string) => string | undefined; mark: (n: string) => string | undefined; object: (re: RegExp) => string | undefined };
    type Row = { id: string; name: string; aliases: string[]; strand: string; step: string | null; used: number; group: Group; draft: Draft; notes: string[]; sameAs: string | null; today: string; proposed: boolean; late: ((L: Lookups) => void)[]; tagIds: string[] };
    // group C (decided): the style presets become "W1 show · Body · grade" and set their style tags; these four wait for S5
    const S5_STYLE = /^(Suspension|Collar and leash|Humiliation|Chastity)$/;
    const STYLE_TAGS: Record<string, string[]> = {
      "Lingerie": ["Lingerie · lingerie"], "Swimwear pin-up": ["Swimwear · bikini"], "See-through": ["See-through · see-through-clothes"],
      "Art nude": ["Person traits · focus-art-nude"], "Glamour nude": ["Person traits · persona-glamour"], "Outdoor nude": ["Setting · outdoor"],
      "Full frontal": ["Facing · facing-viewer"], "Seductive striptease": ["Undress · partially-undressed"], "Body painting": ["Body decoration · decoration-body-paint"],
      "Oiled body": ["Skin · skin-oiled"],
    };
    const tagRows = await prisma.tagDefinition.findMany({ select: { id: true, name: true, group: { select: { name: true } } } });
    const tagByName = new Map(tagRows.map((t) => [`${t.group.name} · ${t.name}`, t.id]));
    // group D (decided): the drafts for presets without a sentence
    const sentenceOf = (L: Lookups, from: Ref | null, fromPort: string | null, verb: string, to: Ref, toPort: string, more: Partial<Sentence> = {}): Sentence | null => {
      const toSiteId = L.site(toPort), aid = actionId.get(verb);
      if (!toSiteId || !aid) return null;
      return { from, fromSiteId: fromPort ? L.site(fromPort) ?? null : null, objectId: null, size: null, fluid: null, to, toSiteId, actionId: aid, leads: null, depth: null, manners: [], result: null, gradeStepId: null, extraOptionIds: [], ...more };
    };
    const withMark = (d: Draft, w: string, markId: string | undefined) => {
      if (!markId) return;
      const p = d.persons.find((x) => "w" in x.ref && x.ref.w === w);
      if (p) p.markIds = [...(p.markIds ?? []), markId]; else d.persons.push({ ref: { w }, aroused: false, visibleSigns: false, moodId: null, abuseStepId: null, markIds: [markId] });
    };
    const DRAFTS: Record<string, (L: Lookups, d: Draft) => (Sentence | null)[]> = {
      "Ass to mouth": (L, d) => { withMark(d, "W1", L.mark("ass to mouth")); return [sentenceOf(L, { m: 1 }, "Penis", "insert", { w: "W1" }, "Anus"), sentenceOf(L, { m: 1 }, "Penis", "insert", { w: "W1" }, "Mouth", { leads: "SOURCE" })]; },
      "Ass to mouth · degrading": (L, d) => DRAFTS["Ass to mouth"]!(L, d),
      "ATOGM": (L, d) => { withMark(d, "W2", L.mark("ass to mouth")); return [sentenceOf(L, { m: 1 }, "Penis", "insert", { w: "W1" }, "Anus"), sentenceOf(L, { m: 1 }, "Penis", "insert", { w: "W2" }, "Mouth", { leads: "SOURCE" })]; },
      "Enema": (L) => [sentenceOf(L, { someone: true }, "Hand", "insert", { w: "W1" }, "Anus", { objectId: L.object(/enema|klistier/i) ?? null }), sentenceOf(L, { w: "W1" }, "Anus", "expel", { w: "W1" }, "Anus", { fluid: "expelled" })],
      "Dry humping": (L) => [sentenceOf(L, { w: "W1" }, "Pussy", "touch", { m: 1 }, "Penis", { manners: ["clothed"] })],
      "Lap dance": (L) => [sentenceOf(L, { w: "W1" }, "Buttocks", "touch", { m: 1 }, "Penis", { manners: ["clothed"] })],
      "Smothering": (L) => [sentenceOf(L, { w: "W1" }, "Buttocks", "touch", { m: 1 }, "His face")],
      "Creampie gangbang": (L) => [1, 2, 3].map((m) => sentenceOf(L, { m }, "Penis", "ejaculates", { w: "W1" }, "Pussy", { fluid: "cum" })),
      "Felching": (L) => [sentenceOf(L, { w: "W1" }, "Mouth", "lick", { w: "W2" }, "Pussy")],
      "Cum play": (L) => [sentenceOf(L, { m: 1 }, "Penis", "ejaculates", { w: "W1" }, "Mouth", { fluid: "cum" }), sentenceOf(L, { w: "W1" }, "Mouth", "spits", { w: "W1" }, "Breasts", { fluid: "cum" })],
      "Cum swap": (L) => [sentenceOf(L, { m: 1 }, "Penis", "ejaculates", { w: "W1" }, "Mouth", { fluid: "cum" }), sentenceOf(L, { w: "W1" }, "Mouth", "spits", { w: "W2" }, "Mouth", { fluid: "cum" })],
    };
    const rows: Row[] = [];
    for (const p of presets) {
      const pl = p.payload as unknown as import("../src/lib/intensity-spheres").PresetPayload;
      const notes: string[] = [];
      const d = blank();
      const strand = p.strand.name, code = p.step?.code ?? null;
      let proposed = false;
      const late: Row["late"] = [];
      const tagIds: string[] = [];
      let forced: Group | null = null;
      for (const c of pl.contacts ?? []) {
        const [actor, target, site, action, withWhat, extras] = c as unknown as [string, string, string, string, string | null, string[]];
        let verb = action;
        const toSite = site;
        let fromSite: string | null = null, size: string | null = null, objectId: string | null = null;
        const manners: string[] = [];
        const w = (withWhat ?? "").toLowerCase();
        if (w && BODY_PORT[w]) [fromSite, size] = BODY_PORT[w]!;
        else if (withWhat) {
          const o = objects.find((x) => x.name.toLowerCase() === w) ?? (w === "speculum" ? objects.find((x) => x.name === "Speculum (open)") : undefined);
          const instrument = actions.find((a) => a.name === action)?.instruments.map((x) => x.toLowerCase()).includes(w);
          if (o?.kind === "BODY" && BODY_PORT[o.name.toLowerCase()]) [fromSite, size] = BODY_PORT[o.name.toLowerCase()]!;
          else if (o) { objectId = o.id; if (/strap-on/i.test(o.name)) manners.push("worn"); else fromSite = "Hand"; }
          else if (instrument) notes.push(`instrument “${withWhat}” — said by the verb, no object in the catalogue`);
          else notes.push(`means “${withWhat}” not found — left out`);
        }
        if (fromSite === "Mouth" && actor.startsWith("M")) fromSite = "His mouth";
        // old card: kisses were "touch with the tongue" at the mouth (St2) — a kiss, mouth ↔ mouth
        if (strand === "Stimulation" && code === "St2" && site === "Mouth") { verb = "kiss"; fromSite = "Mouth"; size = null; }
        if (!actionId.has(verb)) { notes.push(`verb “${verb}” unknown`); continue; }
        if (!sites.has(toSite)) { notes.push(`port “${toSite}” unknown`); continue; }
        const aid = actionId.get(verb)!;
        const act = actions.find((a) => a.id === aid)!;
        const s: Sentence = {
          from: ref(actor), fromSiteId: fromSite && sites.has(fromSite) ? sites.get(fromSite)! : null, objectId, size, fluid: null,
          to: ref(target), toSiteId: sites.get(toSite)!, actionId: aid, leads: null, depth: null, manners, result: null, gradeStepId: null,
          extraOptionIds: (extras ?? []).flatMap((x) => {
            const [g, o] = x.split(":");
            const id = act.extraGroups.find((y) => y.name === g)?.options.find((y) => y.name === o)?.id;
            if (!id) notes.push(`extra “${x}” not found`);
            return id ? [id] : [];
          }),
        };
        // the Depth extras retire (as the S3 migration): their choice becomes the sentence's depth
        for (const g of act.extraGroups.filter((x) => /^Depth\b/.test(x.name))) {
          const o = g.options.find((x) => s.extraOptionIds.includes(x.id));
          if (!o) continue;
          s.extraOptionIds = s.extraOptionIds.filter((x) => x !== o.id);
          s.depth = g.name === "Depth · mouth" && o.name === "deep" ? "maxed out" : o.name === "very deep" ? "maxed out" : "significant";
          notes.push(`${g.name}: ${o.name} → depth ${s.depth}`);
        }
        if (p.step && (strand === "Showing herself" && verb === "show" || strand === "Openings" && verb === "insert" || strand === "On the body")) s.gradeStepId = p.step.id;
        if (verb === "insert" && toSite === "Mouth" && fromSite === "Penis") {
          const he = strand === "Openings" || /irrumatio|face ?fuck|throat fuck|rough throat/i.test(p.name);
          s.leads = he ? "SOURCE" : "TARGET";
          if (pl.mouthDeep || /deepthroat|deep throat/i.test(p.name)) s.depth = "maxed out";
        }
        d.sentences.push(s);
      }
      // corrections agreed with the user (2026-12-15, group 2)
      const mk = (from: Ref | null, fromPort: string | null, verb: string, to: Ref, toPort: string, more: Partial<Sentence> = {}): Sentence => ({
        from, fromSiteId: fromPort ? sites.get(fromPort) ?? null : null, objectId: null, size: null, fluid: null, to, toSiteId: sites.get(toPort)!, actionId: actionId.get(verb)!,
        leads: null, depth: null, manners: [], result: null, gradeStepId: null, extraOptionIds: [], ...more,
      });
      if (p.name === "Tribbing") { d.sentences = [mk({ w: "W1" }, "Pussy", "touch", { w: "W2" }, "Pussy", { leads: "BOTH" })]; d.persons = ["W1", "W2"].map((w) => ({ ref: { w }, aroused: true, visibleSigns: false, moodId: null, abuseStepId: null })); notes.push("corrected: pussy ↔ pussy (the preset said “with penis”), both aroused"); }
      if (p.name === "Squirting orgasm") { d.sentences.push(mk({ w: "W1" }, "Urethra", "squirts", { w: "W1" }, "Urethra", { fluid: "squirt" })); notes.push("+ her squirting (Climax)"); }
      if (p.name === "Solo orgasm" || p.name === "Squirting orgasm") { late.push((L) => withMark(d, "W1", L.mark("orgasm"))); notes.push("+ mark orgasm on W1 (the old Climax)"); }
      if (p.name === "Breast bondage" && actionId.has("tie")) {
        d.sentences = [mk({ m: 1 }, "Hand", "tie", { w: "W1" }, "Breasts", { gradeStepId: p.step?.id ?? null })];
        notes.push("corrected: tie at Breasts · GAP: family Control derives nothing yet");
      }
      // showing herself: the grade sits on a show sentence — spreading alone gets one at the same port (D7 = show D7 at
      // Pussy + the spreading as its own row, as decided for the names)
      if (strand === "Showing herself" && p.step && !d.sentences.some((s) => actionName.get(s.actionId) === "show")) {
        for (const port of [...new Set(d.sentences.filter((s) => actionName.get(s.actionId) === "spread").map((s) => s.toSiteId))]) {
          const w = d.sentences.find((s) => s.toSiteId === port)!.to;
          d.sentences.unshift({ from: w, fromSiteId: null, objectId: null, size: null, fluid: null, to: w, toSiteId: port, actionId: actionId.get("show")!, leads: null, depth: null, manners: [], result: null, gradeStepId: p.step.id, extraOptionIds: [] });
          notes.push(`+ show ${p.step.code} at ${siteName.get(port)} (the grade; the spreading stays its own row)`);
        }
      }
      // what the old card said that a sentence cannot: kept as notes for the report
      const moods = await prisma.intensityMood.findMany({ select: { id: true, name: true } });
      for (const [m, o] of pl.options ?? []) {
        // as the S3 migration: Anal focus → the photo's focus; Mood / Seductive / Experimenting → her mood
        if (m === "Anal focus" && sites.has("Anus")) { d.focus = { w: "W1", siteId: sites.get("Anus")! }; notes.push(`option ${m} → focus W1 · Anus`); continue; }
        const mood = moods.find((x) => x.name.toLowerCase() === (m === "Mood" ? o : m).toLowerCase());
        if (mood) {
          const w = d.persons.find((x) => "w" in x.ref && x.ref.w === "W1");
          if (w) w.moodId = mood.id; else d.persons.push({ ref: { w: "W1" }, aroused: false, visibleSigns: false, moodId: mood.id, abuseStepId: null });
          notes.push(`option ${m}${m === "Mood" ? `: ${o}` : ""} → mood ${mood.name}`);
          continue;
        }
        notes.push(`option ${m}: ${o} — no place in the description (left out)`);
      }
      for (const [o, f] of pl.fills ?? []) notes.push(`fill ${o}: ${f}`);
      if (pl.exposure != null) d.exposure = pl.exposure;
      if (pl.details != null) d.details = pl.details;
      // St4 and up: the women it is done to are aroused (as the S3 migration)
      if (strand === "Stimulation" && code && Number(code.slice(2)) >= 4)
        for (const w of [...new Set(d.sentences.flatMap((s) => ("w" in s.to ? [s.to.w] : [])))]) d.persons.push({ ref: { w }, aroused: true, visibleSigns: false, moodId: null, abuseStepId: null });
      if (pl.abuse) {
        const ab = stepId(pl.abuse.strand, pl.abuse.step);
        if (ab) {
          const w = d.persons.find((x) => "w" in x.ref && x.ref.w === "W1");
          if (w) w.abuseStepId = ab; else d.persons.push({ ref: { w: "W1" }, aroused: false, visibleSigns: false, moodId: null, abuseStepId: ab });
        }
      }

      if (!d.sentences.length && strand === "Showing herself" && !S5_STYLE.test(p.name) && p.step) {
        forced = "C";
        const grade = p.step.id;
        late.push((L) => { const s = sentenceOf(L, { w: "W1" }, null, "show", { w: "W1" }, "Body", { gradeStepId: grade }); if (s) d.sentences.push(s); });
        for (const t of STYLE_TAGS[p.name] ?? []) { const id = tagByName.get(t); if (id) tagIds.push(id); else notes.push(`style tag “${t}” not found`); }
        notes.push(`W1 show · Body · ${p.step.code}${tagIds.length ? ` · sets ${(STYLE_TAGS[p.name] ?? []).join(", ")}` : ""}`);
      } else if (!d.sentences.length && strand === "Showing herself") { forced = "C"; notes.push("waits for S5 (Control / abuse)"); }
      const draftOf = DRAFTS[p.name];
      if (!d.sentences.length && draftOf) {
        forced = "D"; proposed = true;
        late.push((L) => { for (const s of draftOf(L, d)) if (s) d.sentences.push(s); });
      }
      let group: Group = forced ?? "B";
      let sameAs: string | null = null;
      if (forced) { /* set above */ } else if (!d.sentences.length) {
        // the step's own sentence, refined by the name (step codes differ between tenants — the name says where it lands)
        const f = { ...(FLUID[`${strand} ${code}`] ?? {}), ...(BY_NAME[p.name] ?? {}), ...landingOf(p.name) };
        if (strand === "Showing herself") group = "C";
        else if (f.verb && !NO_PROPOSAL.test(p.name)) {
          group = "D"; proposed = true;
          for (let m = 1; m <= (f.men ?? 1); m++) {
            const from = f.from === "M1" ? `M${m}` : f.from!;
            d.sentences.push({
              from: ref(from), fromSiteId: sites.get(f.port!) ?? null, objectId: null, size: null, fluid: f.fluid ?? null, to: { w: "W1" }, toSiteId: sites.get(f.to!)!,
              actionId: actionId.get(f.verb)!, leads: null, depth: null, manners: [], result: f.result || null, gradeStepId: null, extraOptionIds: [],
            });
            if (f.from !== "M1") break;
          }
        } else group = "D";
      } else if (d.sentences.length === 1 && !d.persons.length) {
        const n = nameOf({ names } as never, d.sentences[0]!);
        const words = [p.name, ...p.aliases].map((x) => x.toLowerCase());
        if (n && [n.name, ...n.aliases].some((x) => words.includes(x.toLowerCase()))) { group = "A"; sameAs = n.name; }
      }

      // today's value: the old card's, as the Spheres map shows it (first woman, sample people, no extras or signs)
      let today = "—";
      try {
        const sp = cat.presets.find((x) => x.id === p.id)!;
        const st = applyPreset(cat, sampleState(cat, presetSample(sp.limits, sp.payload), sp.strandId, sp.stepId), sp);
        const v = previewValues(cat, st, { cap, extrasOf: () => 0, signsOf: () => 0, relationOf: () => 0 })[0];
        if (v) today = `${Math.round(v.value * 10) / 10}`;
      } catch { /* a preset naming what the catalogue no longer has */ }
      rows.push({ id: p.id, name: p.name, aliases: p.aliases, strand, step: code, used: p._count.photoActs, group, draft: d, notes, sameAs, today, proposed, late, tagIds });
    }

    // the derived values: every template in one sandbox, rolled back
    class Rollback extends Error {}
    let values = new Map<string, import("../src/lib/services/description-template-service").TemplateValue[]>();
    try {
      await prisma.$transaction(async (tx) => {
        // the starting stock the drafts need (Body, the marks) — inside the sandbox, rolled back with it
        await ensureMarksStock(tx);
        const siteIds = new Map((await tx.intensitySite.findMany({ select: { id: true, name: true } })).map((x) => [x.name, x.id]));
        const markIds = new Map((await tx.intensityMark.findMany({ select: { id: true, name: true } })).map((x) => [x.name, x.id]));
        const L: Lookups = { site: (n) => siteIds.get(n), mark: (n) => markIds.get(n), object: (re) => objects.find((o) => re.test(o.name))?.id };
        for (const r of rows) for (const f of r.late) f(L);
        for (const [n, id] of siteIds) if (!siteName.has(id)) siteName.set(id, n);
        values = await valueTemplatesInTx(tx, rows.filter((r) => r.draft.sentences.length).map((r) => ({ key: r.id, draft: r.draft })));
        throw new Rollback();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof Rollback)) throw e;
    }

    const fmt = (v: number) => `${Math.round(v * 10) / 10}`;
    const out: string[] = [`# Presets → templates — ${TENANT} — dry run (nothing written)`, ""];
    const count = (g: Group) => rows.filter((r) => r.group === g).length;
    out.push(`${rows.length} presets: A ${count("A")} same as a name · B ${count("B")} template · C ${count("C")} style without a sentence · D ${count("D")} needs a sentence (${rows.filter((r) => r.proposed).length} proposed)`, "");
    const TITLES: Record<Group, string> = { A: "A — same as a name", B: "B — template", C: "C — style without a sentence", D: "D — needs a sentence" };
    for (const g of ["A", "B", "C", "D"] as Group[]) {
      out.push(`## ${TITLES[g]} (${count(g)})`, "");
      for (const r of rows.filter((x) => x.group === g)) {
        const v = values.get(r.id) ?? [];
        const w1 = v.filter((x) => x.person === "W1");
        // her value on the photo: the highest of her acts (as a photo counts) — the strand it comes from is named when it differs
        const home = [...w1].sort((a, b) => b.value - a.value || (a.strand === r.strand ? -1 : 1))[0];
        const derived = home ? `${fmt(home.value)}${home.strand !== r.strand ? ` (${home.strand}${home.step ? ` ${home.step}` : ""})` : home.step ? ` (${home.step})` : ""}` : "—";
        const moved = r.today !== "—" && home && Math.abs(Number(r.today) - home.value) >= 0.1;
        out.push(`- **${r.name}**${r.used ? ` · used ${r.used}×` : ""} · ${r.strand}${r.step ? ` ${r.step}` : ""} · today ${r.today} → derived ${derived}${moved ? " ⚠" : ""}${r.sameAs ? ` · = name *${r.sameAs}*` : ""}`);
        for (const s of r.draft.sentences) out.push(`  - ${r.proposed ? "(proposed) " : ""}${sentenceText(s)}`);
        for (const p of r.draft.persons) out.push(`  - ${"w" in p.ref ? p.ref.w : ""}${p.aroused ? " aroused" : ""}${p.abuseStepId ? ` abuse ${steps.find((x) => x.id === p.abuseStepId)?.code}` : ""}${p.markIds?.length ? ` marks ${p.markIds.length}` : ""}`);
        if (r.draft.exposure != null || r.draft.details != null) out.push(`  - Exposure ${r.draft.exposure ?? "—"} · Details ${r.draft.details ?? "—"}`);
        for (const n of r.notes) out.push(`  - ⓘ ${n}`);
        const others = v.filter((x) => x !== home);
        if (process.env.PARTS) for (const x of v) out.push(`    · ${x.person} ${x.strand} ${x.role} ${fmt(x.value)}: ${x.parts.join(" | ")}`);
        if (others.length) out.push(`  - also: ${others.map((x) => `${x.person} ${x.strand}${x.step ? ` ${x.step}` : ""} ${x.role.toLowerCase()} ${fmt(x.value)}`).join(" · ")}`);
      }
      out.push("");
    }
    const text = out.join("\n");
    if (REPORT) { writeFileSync(REPORT, text); console.log(`report → ${REPORT}`); }

    if (APPLY) {
      const nameIds = new Map((await prisma.intensitySentenceName.findMany({ select: { id: true, name: true, aliases: true } })).map((n) => [n.name, n]));
      let written = 0, aliases = 0;
      await prisma.$transaction(async (tx) => {
        for (const [i, r] of rows.entries()) {
          const p = presets.find((x) => x.id === r.id)!;
          const v = values.get(r.id) ?? [];
          const home = [...v.filter((x) => x.person === "W1")].sort((a, b) => b.value - a.value)[0];
          const targets = r.today !== "—" ? [{ person: "W1", strand: home?.strand ?? r.strand, value: Number(r.today) }] : [];
          const same = r.sameAs ? nameIds.get(r.sameAs) ?? null : null;
          const data = {
            name: r.name, aliases: r.aliases, description: p.description, strandId: p.strandId, draft: r.draft as never, targets: targets as never,
            sameAsNameId: same?.id ?? null, tagIds: r.tagIds, sortOrder: i,
          };
          await tx.descriptionTemplate.upsert({ where: { presetId: r.id }, create: { ...data, presetId: r.id }, update: data });
          written++;
          // group A: the preset's name and aliases join the name's aliases
          if (same) {
            const add = [r.name, ...r.aliases].filter((x) => x.toLowerCase() !== same.name.toLowerCase() && !same.aliases.some((a) => a.toLowerCase() === x.toLowerCase()));
            if (add.length) { await tx.intensitySentenceName.update({ where: { id: same.id }, data: { aliases: [...same.aliases, ...add] } }); same.aliases.push(...add); aliases += add.length; }
          }
        }
      }, { timeout: 300_000, maxWait: 30_000 });
      console.log(`APPLIED: ${written} templates written (target = today's value), ${aliases} aliases added to names`);
    }
    console.log(text.split("\n").slice(0, 4).join("\n"));
  };

  if (TENANT === "default") await run();
  else await runWithTenant(TENANT, run);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.stack ?? e.message : e);
  process.exit(1);
});
