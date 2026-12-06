/**
 * Intensity spheres S6 (ADR-0036 round 6): the current ratings (ContributionAct + evidence photos + actlet marks)
 * become photo acts — one transaction per photo and act.
 *
 *   - Each evidence photo of a ticked act is one occurrence (a tick without photos: one photo-less occurrence).
 *   - The old act + its actlets map to strand · step · modifiers · role (the table MAP below, decided in round 6).
 *   - Merged: on one photo, one woman, one strand → the higher step (the highest counted anyway); the same partner act
 *     of two women on one photo → one act with both (roles from giving / receiving).
 *   - Work list: a partner act with a woman whose partner is not found on the photo, acts not in MAP.
 *   - Kept: exposure, details, exposureChecked, anchors. Signs and extras are untouched (they are read by both models).
 *   - The old rows stay (retired in S8); a second run skips sessions that already have photo acts.
 *
 *     npx tsx scripts/intensity-spheres-migrate.ts --dev | <tenant> | --url=<postgres url> [--apply]
 *
 * Without --apply it only reports. After a backup; when no rating is going on.
 */
import dotenv from "dotenv";
import { randomUUID } from "node:crypto";
import { Client } from "pg";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const urlArg = args.find((a) => a.startsWith("--url="))?.slice(6);
const tenant = args.filter((a) => !a.startsWith("--"))[0];
if (!dev && !tenant && !urlArg) {
  console.error("usage: npx tsx scripts/intensity-spheres-migrate.ts --dev | <tenant> | --url=<url> [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev || urlArg ? ".env" : ".env.production" });
const url = urlArg ?? (dev ? process.env.DATABASE_URL : process.env[`TENANT_${tenant!.toUpperCase()}_DATABASE_URL`]);
if (!url) { console.error("no database URL"); process.exit(1); }

type Role = "SELF" | "RECEIVES" | "GIVES" | "BOTH";
type Opening = "PUSSY" | "ANUS" | "MOUTH";
/** strand name, step code (null for Penetration), and how the actlets and the act add to it */
type Rule = {
  strand: string;
  step: string | null;
  options?: [string, string][];
  /** Penetration fillings by man index, decided by the act */
  fills?: [Opening, number][];
  men?: number;
  defaultRole?: Role;
  /** An abuse treatment: the dehumanising mark */
  dehumanising?: boolean;
};
const MAP: Record<string, Rule> = {
  "Solo/Lingerie": { strand: "Showing herself", step: "D1" },
  "Solo/Crotch Shot": { strand: "Showing herself", step: "D1" },
  "Solo/Implied Nude": { strand: "Showing herself", step: "D2" },
  "Solo/Topless": { strand: "Showing herself", step: "D2" },
  "Solo/Nude Posing": { strand: "Showing herself", step: "D3" },
  "Solo/Visible": { strand: "Showing herself", step: "D3" },
  "Solo/Showing": { strand: "Showing herself", step: "D4" },
  "Solo/Exhibiting": { strand: "Showing herself", step: "D5" },
  "Solo/Unfolding": { strand: "Showing herself", step: "D6" },
  "Solo/Opening": { strand: "Showing herself", step: "D7" },
  "Solo/Stretching Open": { strand: "Showing herself", step: "D8" },
  "Solo/Gaping": { strand: "Showing herself", step: "D9" },
  "Solo/Prolapse": { strand: "Openings", step: "O3" },
  "Solo/Playing": { strand: "On the body", step: "A1" },
  "Solo/Insertion": { strand: "Openings", step: "O1" },
  "Solo/Experimenting": { strand: "Openings", step: "O1", options: [["Experimenting", "Experimenting"]] },
  "Solo/Extreme Insertion": { strand: "Openings", step: "O2" },
  "Solo/Fisting": { strand: "Openings", step: "O2" },
  "Solo/Stimulation": { strand: "Stimulation", step: "St4" },
  "Solo/Pissing": { strand: "Body function", step: "K1" },
  "Solo/Self-Inflicted Pain": { strand: "Physical", step: "B2" },
  "Partner/Touching": { strand: "Stimulation", step: "St1", defaultRole: "BOTH" },
  "Partner/Kissing": { strand: "Stimulation", step: "St2", defaultRole: "BOTH" },
  "Partner/Light Petting": { strand: "Stimulation", step: "St3" },
  "Partner/Unfolding": { strand: "Showing herself", step: "D6" },
  "Partner/Opening": { strand: "Showing herself", step: "D7" },
  "Partner/Stretching Open": { strand: "Showing herself", step: "D8" },
  "Partner/Gaping": { strand: "Showing herself", step: "D9" },
  "Partner/Playing": { strand: "On the body", step: "A1" },
  "Partner/Insertion": { strand: "Openings", step: "O1" },
  "Partner/Experimenting": { strand: "Openings", step: "O1", options: [["Experimenting", "Experimenting"]] },
  "Partner/Extreme Insertion": { strand: "Openings", step: "O2" },
  "Partner/Fisting": { strand: "Openings", step: "O2" },
  "Partner/Prolapse": { strand: "Openings", step: "O3" },
  "Partner/Stimulation": { strand: "Stimulation", step: "St4" },
  "Partner/Handjob": { strand: "Stimulation", step: "St4", men: 1, defaultRole: "GIVES" },
  "Partner/Cunnilingus": { strand: "Oral", step: "Or", options: [["Target", "Genital"]] },
  "Partner/Blowjob": { strand: "Oral", step: "Or", options: [["Target", "Genital"]], men: 1, defaultRole: "GIVES" },
  "Partner/Deepthroat": { strand: "Oral", step: "Or", options: [["Target", "Genital"], ["Deep", "Deep"]], men: 1, defaultRole: "GIVES" },
  "Partner/Rimming": { strand: "Oral", step: "Or", options: [["Target", "Anus"]] },
  "Partner/Sex": { strand: "Penetration", step: null, fills: [["PUSSY", 0]], men: 1, defaultRole: "RECEIVES" },
  "Partner/Rough Sex": { strand: "Penetration", step: null, fills: [["PUSSY", 0]], options: [["Rough", "Rough"]], men: 1, defaultRole: "RECEIVES" },
  "Partner/Facefuck": { strand: "Openings", step: "O1", options: [["Region", "Mouth"], ["Throat", "Throat"]], men: 1, defaultRole: "RECEIVES" },
  "Partner/Cumshot": { strand: "Finish", step: "F1", men: 1, defaultRole: "RECEIVES" },
  "Partner/Creampie": { strand: "Finish", step: "F5", men: 1, defaultRole: "RECEIVES" },
  "Partner/Pissing": { strand: "Body function", step: "K2" },
  "Partner/Ass to Mouth": { strand: "Body function", step: "K4", options: [["Means", "Fecal"]], defaultRole: "RECEIVES" },
  "Group/Spitroast": { strand: "Penetration", step: null, fills: [["PUSSY", 0], ["MOUTH", 1]], men: 2, defaultRole: "RECEIVES" },
  "Group/Double Penetration": { strand: "Penetration", step: null, fills: [["PUSSY", 0], ["ANUS", 1]], men: 2, defaultRole: "RECEIVES" },
  "Group/Gangbang": { strand: "Penetration", step: null, fills: [["PUSSY", 0]], options: [["In turn", "In turn"]], men: 3, defaultRole: "RECEIVES" },
  "Group/Bukkake": { strand: "Body function", step: "K3", options: [["Means", "Cum"]], men: 3, defaultRole: "RECEIVES" },
  "Control & Dignity/Rough Treatment": { strand: "Physical", step: "B1", defaultRole: "RECEIVES" },
  "Control & Dignity/Severe Treatment": { strand: "Physical", step: "B2", defaultRole: "RECEIVES" },
  "Control & Dignity/Forced Orgasm": { strand: "Control", step: "C1", defaultRole: "RECEIVES" },
  "Control & Dignity/Humiliation": { strand: "Psychological", step: "P1", defaultRole: "RECEIVES" },
  "Control & Dignity/Degradation": { strand: "Psychological", step: "P1", dehumanising: true, defaultRole: "RECEIVES" },
};
/** Old actlets → [modifier, option] per strand (Region names differ on the body; Anal is the anus) */
function actletOption(strand: string, name: string): [string, string] | null {
  if (["giving", "receiving", "Woman", "Man"].includes(name)) return null;
  if (name === "Anal") name = "Anus";
  if (strand === "On the body") {
    if (name === "Pussy") return ["Region", "Inner labia"];
    if (["Nipples", "Anus"].includes(name)) return ["Region", name];
    if (name === "Pulling") return null; // a step there (A2)
    if (["Finger(s)", "Toy"].includes(name)) return ["Means", name === "Finger(s)" ? "Fingers" : "Toy"];
  }
  if (["Pussy", "Anus", "Breasts", "Delta", "Nipples", "Mouth"].includes(name)) return ["Region", name];
  if (name === "Double") return ["2nd opening", "light"];
  if (name === "Finger(s)") return ["Means", "1–2 fingers"];
  if (["1–2 fingers", "Toy", "3+ fingers", "Large toy", "Everyday object", "Absurd object"].includes(name)) return ["Means", name];
  if (["Seductive", "Experimenting", "Deep", "Condom", "Rough"].includes(name)) return [name, name];
  return null;
}
const PERSON_OPTIONS = new Set(["Orgasm", "Squirting"]);

type Draft = {
  key: string; sessionId: string; mediaItemId: string | null; contributionId: string; oldAct: string;
  strand: string; step: string | null; role: Role; options: [string, string][]; personOptions: [string, string][];
  fills: [Opening, number | string][]; menNeeded: number; menMarked: number[]; partner: "woman" | "man" | null;
  exposure: number | null; details: number | null; exposureChecked: boolean; isAnchor: boolean; dehumanising: boolean;
};

async function main() {
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    // ── the new catalogue ──
    const strands = new Map((await db.query<{ id: string; name: string; kind: string }>(`SELECT id, name, kind FROM "IntensityStrand"`)).rows.map((r) => [r.name, r]));
    if (!strands.size) throw new Error("The spheres catalogue is missing — run the S1 migration first");
    const steps = new Map((await db.query<{ id: string; code: string; sortOrder: number; valueSelf: number | null; valueReceives: number | null }>(`SELECT id, code, "sortOrder", "valueSelf", "valueReceives" FROM "IntensityStep"`)).rows.map((r) => [r.code, r]));
    const options = new Map((await db.query<{ id: string; strand: string; modifier: string; name: string }>(
      `SELECT o.id, s.name strand, m.name modifier, o.name FROM "IntensityModifierOption" o JOIN "IntensityModifier" m ON m.id = o."modifierId" JOIN "IntensityStrand" s ON s.id = m."strandId"`,
    )).rows.map((r) => [`${r.strand}|${r.modifier}|${r.name}`, r.id]));
    const defaults = (await db.query<{ strand: string; id: string }>(
      `SELECT s.name strand, o.id FROM "IntensityModifierOption" o JOIN "IntensityModifier" m ON m.id = o."modifierId" JOIN "IntensityStrand" s ON s.id = m."strandId" WHERE o."isDefault"`,
    )).rows;
    const fillings = new Map((await db.query<{ id: string; name: string }>(`SELECT id, name FROM "IntensityFilling"`)).rows.map((r) => [r.name, r.id]));

    // ── the current ratings ──
    const occ = (await db.query<{
      ca: string; contribution: string; session: string; scenario: string; act: string; media: string | null; marks: string[] | null; ticked: string[] | null;
      men: number[] | null; exposure: number | null; details: number | null; checked: boolean | null; anchor: boolean | null;
    }>(`
      SELECT ca.id ca, ca."contributionId" contribution, sc."sessionId" session, s.name scenario, a.name act,
             m."mediaItemId" media, m.men, m.exposure, m.details, m."exposureChecked" checked, m."isAnchor" anchor,
             (SELECT array_agg(t.name) FROM "ContributionActMediaActlet" x JOIN "IntensityActlet" t ON t.id = x."actletId"
               WHERE x."contributionActId" = ca.id AND x."mediaItemId" = m."mediaItemId") marks,
             (SELECT array_agg(t.name) FROM "ContributionActActlet" x JOIN "IntensityActlet" t ON t.id = x."actletId" WHERE x."contributionActId" = ca.id) ticked
        FROM "ContributionAct" ca
        JOIN "SessionContribution" sc ON sc.id = ca."contributionId"
        JOIN "IntensityAct" a ON a.id = ca."actId" JOIN "IntensityScenario" s ON s.id = a."scenarioId"
        LEFT JOIN "ContributionActMedia" m ON m."contributionActId" = ca.id
       WHERE NOT EXISTS (SELECT 1 FROM "PhotoAct" pa WHERE pa."sessionId" = sc."sessionId")`)).rows;

    const work: string[] = [];
    const skipped = (await db.query<{ s: string; n: number }>(
      `SELECT sc."sessionId" s, count(*)::int n FROM "ContributionAct" ca JOIN "SessionContribution" sc ON sc.id = ca."contributionId"
        WHERE EXISTS (SELECT 1 FROM "PhotoAct" pa WHERE pa."sessionId" = sc."sessionId") GROUP BY 1`,
    )).rows;
    for (const k of skipped) work.push(`session ${k.s} skipped — it already has photo acts (${k.n} old acts there; rate it again with the card)`);
    const drafts: Draft[] = [];
    const mapped = new Map<string, number>();
    for (const o of occ) {
      const oldAct = `${o.scenario}/${o.act}`;
      const rule = MAP[oldAct];
      if (!rule) { work.push(`not mapped: ${oldAct} (contribution ${o.contribution}, photo ${o.media ?? "—"})`); continue; }
      mapped.set(oldAct, (mapped.get(oldAct) ?? 0) + 1);
      const names = (o.media ? o.marks : o.ticked) ?? [];
      const solo = o.scenario === "Solo";
      const side: Role | null = names.includes("giving") && names.includes("receiving") ? "BOTH" : names.includes("giving") ? "GIVES" : names.includes("receiving") ? "RECEIVES" : null;
      let step = rule.step;
      if (rule.strand === "On the body" && names.includes("Pulling")) step = "A2";
      if (rule.strand === "Finish") { if (names.includes("Swallowed")) step = "F4"; else if (names.includes("Mouth")) step = "F3"; else if (names.includes("Face")) step = "F2"; }
      const opts: [string, string][] = [...(rule.options ?? [])];
      const personOpts: [string, string][] = [];
      for (const n of names) {
        if (PERSON_OPTIONS.has(n)) { personOpts.push(["Climax", n]); continue; }
        const x = actletOption(rule.strand, n);
        if (x && !opts.some(([m, v]) => m === x[0] && v === x[1])) opts.push(x);
      }
      let fills: [Opening, number | string][] = [...(rule.fills ?? [])];
      if (rule.strand === "Penetration") {
        if (names.includes("Anal") || names.includes("Anus")) fills = fills.map(([op, f]) => [op === "PUSSY" ? "ANUS" : op, f]);
        if (names.includes("+ Toy (double)")) fills.push([fills.some(([op]) => op === "ANUS") ? "PUSSY" : "ANUS", "Toy"]);
        if (names.includes("Same opening")) fills = fills.map(([op, f]) => [op === "ANUS" ? "PUSSY" : op, f]);
        if (names.includes("Airtight")) fills.push(["MOUTH", 2]);
      }
      const partner: Draft["partner"] = solo ? null : names.includes("Man") || (rule.men ?? 0) > 0 ? "man" : "woman";
      drafts.push({
        key: `${o.media ?? `none:${o.ca}`}|${o.contribution}|${rule.strand}`, sessionId: o.session, mediaItemId: o.media, contributionId: o.contribution, oldAct,
        strand: rule.strand, step, role: solo ? "SELF" : (side ?? rule.defaultRole ?? "RECEIVES"), options: opts.filter(([m]) => m !== "Region" || rule.strand !== "Penetration"),
        personOptions: personOpts, fills, menNeeded: Math.max(rule.men ?? 0, partner === "man" ? 1 : 0, fills.length ? Math.max(...fills.map(([, f]) => (typeof f === "number" ? f + 1 : 0))) : 0),
        menMarked: o.men ?? [], partner, exposure: o.exposure, details: o.details, exposureChecked: o.checked ?? true, isAnchor: o.anchor ?? false, dehumanising: rule.dehumanising ?? false,
      });
    }

    // ── merge: one woman, one photo, one strand → the higher step ──
    const valueOf = (d: Draft) => (d.step ? (steps.get(d.step)?.valueSelf ?? steps.get(d.step)?.valueReceives ?? 0) : 5.5);
    const byKey = new Map<string, Draft>();
    let mergedDoubles = 0;
    for (const d of drafts) {
      const cur = byKey.get(d.key);
      if (!cur) { byKey.set(d.key, d); continue; }
      mergedDoubles++;
      const keep = valueOf(d) > valueOf(cur) ? d : cur, drop = keep === d ? cur : d;
      for (const o of drop.options) if (!keep.options.some(([m, v]) => m === o[0] && v === o[1])) keep.options.push(o);
      byKey.set(d.key, keep);
    }

    // ── transactions: the same partner act of two women on one photo → one act with both ──
    type Act = { drafts: Draft[] };
    const acts: Act[] = [];
    const partnerGroups = new Map<string, Draft[]>();
    for (const d of byKey.values()) {
      if (d.partner === "woman" && d.mediaItemId) {
        const g = `${d.mediaItemId}|${d.oldAct}`;
        partnerGroups.set(g, [...(partnerGroups.get(g) ?? []), d]);
      } else acts.push({ drafts: [d] });
    }
    let mergedPairs = 0;
    for (const [, group] of partnerGroups) {
      if (group.length >= 2) { acts.push({ drafts: group }); mergedPairs++; continue; }
      work.push(`partner not found on the photo: ${group[0]!.oldAct} (contribution ${group[0]!.contributionId}, photo ${group[0]!.mediaItemId}) — kept as her act alone, receiving`);
      acts.push({ drafts: group });
    }

    // ── report ──
    console.log(`${dev ? "dev" : urlArg ? "url" : tenant}: ${occ.length} occurrences → ${acts.length} photo acts`);
    console.log(`  merged: ${mergedDoubles} doubles (same photo, woman, strand → higher step) · ${mergedPairs} two-woman acts`);
    for (const [k, n] of [...mapped].sort()) console.log(`  ${k.padEnd(32)} ${n}`);
    console.log(`  work list: ${work.length}`);
    for (const w of work) console.log(`    ${w}`);

    if (!apply) { console.log("\n(dry run — nothing written; add --apply)"); return; }

    // ── write ──
    await db.query("BEGIN");
    let written = 0;
    for (const a of acts) {
      const d0 = a.drafts[0]!;
      const strand = strands.get(d0.strand)!;
      const step = d0.step ? steps.get(d0.step) : null;
      const id = `pa_${randomUUID().replace(/-/g, "").slice(0, 24)}`;
      const men = d0.menMarked.length ? d0.menMarked : Array.from({ length: d0.menNeeded }, (_, i) => i + 1);
      const isAbuse = ["Physical", "Control", "Psychological"].includes(d0.strand);
      await db.query(
        `INSERT INTO "PhotoAct" (id, "sessionId", "mediaItemId", "strandId", "stepId", exposure, details, "exposureChecked", dehumanising, "isAnchor", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())`,
        [id, d0.sessionId, d0.mediaItemId, strand.id, strand.kind === "OPENINGS" ? null : (step?.id ?? null), d0.exposure, d0.details, d0.exposureChecked, isAbuse && d0.dehumanising, d0.isAnchor],
      );
      for (const d of a.drafts) {
        const role: Role = a.drafts.length === 1 && d.partner === "woman" && d.role === "GIVES" ? "GIVES" : d.role;
        await db.query(`INSERT INTO "PhotoActParticipant" ("photoActId", "contributionId", role) VALUES ($1, $2, $3::"PhotoActRole")`, [id, d.contributionId, role]);
        for (const [m, v] of d.personOptions) { const oid = options.get(`${d.strand}|${m}|${v}`); if (oid) await db.query(`INSERT INTO "PhotoActParticipantOption" VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [id, d.contributionId, oid]); }
      }
      for (const n of men) await db.query(`INSERT INTO "PhotoActMan" ("photoActId", position) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [id, n]);
      const chosen = new Set<string>();
      for (const d of a.drafts) for (const [m, v] of d.options) { const oid = options.get(`${d0.strand}|${m}|${v}`); if (oid) chosen.add(oid); }
      // a region chosen replaces the default region
      const regionChosen = [...chosen].some((oid) => [...options].some(([k, v]) => v === oid && k.startsWith(`${d0.strand}|Region|`)));
      for (const df of defaults) if (df.strand === d0.strand && !(regionChosen && [...options].some(([k, v]) => v === df.id && k.startsWith(`${d0.strand}|Region|`)))) chosen.add(df.id);
      for (const oid of chosen) await db.query(`INSERT INTO "PhotoActOption" ("photoActId", "optionId") VALUES ($1, $2) ON CONFLICT DO NOTHING`, [id, oid]);
      for (const [op, f] of d0.fills) {
        await db.query(`INSERT INTO "PhotoActFill" (id, "photoActId", opening, "manPosition", "fillingId") VALUES ($1, $2, $3::"PhotoActOpening", $4, $5)`,
          [`paf_${randomUUID().replace(/-/g, "").slice(0, 24)}`, id, op, typeof f === "number" ? men[f] ?? f + 1 : null, typeof f === "string" ? fillings.get(f) ?? null : null]);
      }
      written++;
    }
    await db.query("COMMIT");
    console.log(`\nwrote ${written} photo acts`);
  } catch (err) {
    await db.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await db.end();
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
