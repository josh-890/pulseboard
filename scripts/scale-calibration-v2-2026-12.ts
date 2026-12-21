/**
 * Scale calibration — version "v2 · 2026-12" (decided with the user 2026-12-20/21, docs/intensity-scale-calibration.md):
 * the attribute set of the parallel rating framework. The display space re-cut by what is SEEN: V opening (closed …
 * to the cervix, pussy and anus alike) replaces the inside levels of E, the labia matrix and View inside; M is her
 * COMMITMENT (effort for the picture, hands only a means); Z putting on display. New: T taboo zone, R real reaction,
 * H attitude (nominal); new levels E (partially uncovered), F body function, I (many), U (penetrated), G (on her
 * face), X (anal contact), O (secluded outdoors, passers-by in view). The closeness of the lens is no attribute — it is
 * a per-photo delta outside the calibration.
 *
 * v1 stays as it is (frozen, its fits kept). v2 is built from it:
 * - the boundaries and the anchor with their v2 profiles (BOUNDARIES — their vignettes as judged in v1);
 * - the v1 round-2 items renumbered to the v2 ladders (E "the inside shown" → V inside); the three old M items
 *   (poses / helps / handles) mean something else now and stay in v1 with their judgments;
 * - every other v1 judgment copied (sides, answer, recommendation shown, repeats, revisions, contradictions kept as
 *   intended) — v2 continues where v1 ended.
 * The photos and vignettes placed on the ruler (round 4) come from scale-calibration-v2-placements-2026-12.ts.
 * v2 becomes the current version. Only data. Dry run by default; refused when v2 already exists.
 *
 *     npx tsx scripts/scale-calibration-v2-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scale-calibration-v2-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const FROM = "v1 · 2026-12";
const VERSION = "v2 · 2026-12";

/** key, name, description, levels (ordinal = index), nominal */
const ATTRIBUTES: [string, string, string, string[], boolean?][] = [
  ["E", "Exposure of her body", "How much of her is uncovered", ["covered", "partially uncovered", "naked", "intimate area shown"]],
  ["F", "Body function", "A body function shown — always together with a level of E", ["none", "shown (she urinates, squirts)"]],
  ["M", "Commitment", "Her own effort for the picture — hands are only a means", ["passive (arranged, lets it happen)", "joins in (holds a simple pose)", "engaged (works the pose: arching, legs back, holds herself open)", "all in (demanding, acrobatic poses)"]],
  ["Z", "Putting on display", "How much she exposes herself — the photo's Exposure grade", ["lets it be seen", "shows", "exposes", "puts on maximal display"]],
  ["V", "Opening — what is seen", "What one sees of her opening, however it comes about (pose, pull or hands); pussy · anus", ["closed", "parted: inner labia · the rosette visible", "pink: vestibule, introitus, glans, urethra · the rim stretched", "entrance open, a small opening · the ring open", "inside: the walls · the canal", "the depth: canal, vault · rectum", "to the cervix · the far end"]],
  ["I", "Intimacy with others", "Who else is in it", ["alone", "someone watches", "another person in her intimacy", "several (2–3)", "many (4+)"]],
  ["S", "Pain", "Pain she bears", ["none", "light", "clear", "strong"]],
  ["U", "Integrity of her body", "What happens to her body — the mouth is an opening too", ["intact", "penetrated", "changed for a while (reddened, stretched)", "at the limit (gaping, load limit)", "harmed (marks, prolapse, injury)"]],
  ["G", "Taking in — where", "Where something foreign reaches her (disgust centres on taking in by mouth)", ["nothing", "contact of mucous membranes", "on her (skin, body)", "on her face", "in her, in the mouth", "swallowed"]],
  ["X", "Taking in — what", "What it is", ["none, her own", "saliva", "anal contact", "semen", "urine", "faeces"]],
  ["W", "Dignity", "How she is treated as a person — by words and acts", ["kept", "embarrassed, shamed", "objectified, demeaned", "humiliated, degraded"]],
  ["A", "Self-determination", "How much she decides", ["full", "restricted (tied, held)", "a reaction forced", "her stop overridden"]],
  ["D", "Lasting", "How long the consequence lasts", ["passing", "days (marks, swelling)", "lasting (piercing, scar)"]],
  ["O", "Publicity", "Who can see it", ["private", "secluded outdoors", "could be seen", "passers-by in view", "strangers watch on purpose"]],
  ["T", "Taboo zone", "Where on her body it happens", ["none", "at her anus"]],
  ["R", "Real reaction", "Her real response shows", ["posed", "visibly aroused", "orgasm"]],
  ["H", "Attitude", "Her attitude in the scene — categories, their order comes from the judgments", ["neutral", "seductive", "playful", "experimenting", "naughty", "nasty"], true],
];
/** The boundaries and the anchor in v2 — their vignettes as judged in v1, the levels on the v2 axes (2026-12-21;
 * display: by what the vignette lets one see; M from what she does in it) */
const BOUNDARIES: Record<string, Record<string, number>> = {
  "Anchor 0": {},
  Nudity: { E: 2 },
  "Intentional display": { E: 3, M: 1 },
  "Active assistance": { E: 3, M: 2, V: 1 },
  "Hands at the region": { E: 3, M: 2, V: 2 },
  Opening: { E: 3, M: 2, V: 3 },
  Stretching: { E: 3, M: 2, V: 5, U: 2 },
  "Interpersonal sexual": { E: 3, I: 2, U: 1, G: 1, X: 1 },
  "Body limit": { E: 3, M: 2, V: 6, U: 3 },
  "Body protection · O2": { E: 3, S: 1, U: 3, G: 1 },
  "Body protection · K2": { E: 2, I: 1, G: 2, X: 4, W: 1 },
  Pain: { S: 2, U: 2 },
  Integrity: { S: 2, U: 4, D: 1 },
  Dignity: { W: 3 },
  Control: { A: 3 },
};
/** v1 ordinal → v2 levels for the round-2 items (a missing key: same ordinal); null: the item stays in v1 */
const ITEM_RECODE: Record<string, (o: number) => Record<string, number> | null> = {
  E: (o) => (o === 3 ? { V: 4 } : { E: ({ 1: 2, 2: 3 } as Record<number, number>)[o]! }),
  M: () => null,
  U: (o) => ({ U: o + 1 }),
  G: (o) => ({ G: ({ 1: 1, 2: 2, 3: 4, 4: 5 } as Record<number, number>)[o]! }),
  X: (o) => ({ X: ({ 1: 1, 2: 3, 3: 4, 4: 5 } as Record<number, number>)[o]! }),
  O: (o) => ({ O: ({ 1: 2, 2: 4 } as Record<number, number>)[o]! }),
};

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");

  const run = async () => {
    const changes: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        if (await tx.scaleVersion.findUnique({ where: { name: VERSION } })) { changes.push(`version "${VERSION}" is already there — nothing to do`); throw new DryRun(); }
        const from = await tx.scaleVersion.findUnique({ where: { name: FROM }, select: { id: true } });
        if (!from) { changes.push(`no version "${FROM}" — nothing to build on`); throw new DryRun(); }

        await tx.scaleVersion.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } });
        const version = await tx.scaleVersion.create({ data: { name: VERSION, isCurrent: true } });
        changes.push(`+ version "${VERSION}" (current; "${FROM}" stays as it is)`);

        // attributes and levels
        const level = new Map<string, { attributeId: string; levelIds: string[]; names: string[]; name: string }>();
        for (const [i, [key, name, description, levels, nominal]] of ATTRIBUTES.entries()) {
          const a = await tx.scaleAttribute.create({ data: { versionId: version.id, key, name, description, sortOrder: i, nominal: !!nominal } });
          const ids: string[] = [];
          for (const [o, n] of levels.entries()) ids.push((await tx.scaleLevel.create({ data: { attributeId: a.id, ordinal: o, name: n }, select: { id: true } })).id);
          level.set(key, { attributeId: a.id, levelIds: ids, names: levels, name });
        }
        changes.push(`+ ${ATTRIBUTES.length} attributes (${ATTRIBUTES.map(([k, , , l, n]) => `${k} 0–${l.length - 1}${n ? " nominal" : ""}`).join(" · ")})`);
        const levelRows = (levels: Record<string, number>) => Object.entries(levels).map(([k, o]) => {
          const l = level.get(k);
          if (!l || !l.levelIds[o]) throw new Error(`no level ${k}${o} in v2`);
          return { attributeId: l.attributeId, levelId: l.levelIds[o]! };
        });
        const itemLabel = (levels: Record<string, number>) => {
          const ks = Object.keys(levels).filter((k) => levels[k]! > 0);
          if (ks.includes("G") && ks.includes("X")) return `G×X Taking in: ${level.get("X")!.names[levels.X!]} · ${level.get("G")!.names[levels.G!]}`;
          const k = ks[0]!;
          return `${k} ${level.get(k)!.name}: ${level.get(k)!.names[levels[k]!]}`;
        };

        // v1 profiles: the boundaries and the anchor with their v2 profiles, the round-2 items renumbered
        const v1 = await tx.scaleProfile.findMany({
          where: { versionId: from.id }, orderBy: [{ kind: "asc" }, { sortOrder: "asc" }],
          select: { id: true, kind: true, label: true, vignette: true, sortOrder: true, boundaryId: true, referenceTemplateId: true, priorValue: true, priorRationale: true,
            levels: { select: { attribute: { select: { key: true } }, level: { select: { ordinal: true } } } } },
        });
        const idMap = new Map<string, string>();
        const stays: string[] = [];
        for (const p of v1) {
          let levels: Record<string, number> | null;
          if (p.kind === "SYNTHETIC") {
            levels = {};
            for (const l of p.levels) {
              if (!l.level.ordinal) continue;
              const to = ITEM_RECODE[l.attribute.key] ? ITEM_RECODE[l.attribute.key]!(l.level.ordinal) : { [l.attribute.key]: l.level.ordinal };
              if (!to) { levels = null; break; }
              Object.assign(levels, to);
            }
          } else {
            levels = BOUNDARIES[p.label] ?? null;
            if (!levels) throw new Error(`no v2 profile for "${p.label}"`);
          }
          if (!levels) { stays.push(p.label); continue; }
          const label = p.kind === "SYNTHETIC" ? itemLabel(levels) : p.label;
          const created = await tx.scaleProfile.create({
            data: { versionId: version.id, kind: p.kind, label, vignette: p.vignette, sortOrder: p.sortOrder, boundaryId: p.boundaryId, referenceTemplateId: p.referenceTemplateId,
              priorValue: p.priorValue, priorRationale: p.priorRationale, levels: { create: levelRows(levels) } },
            select: { id: true },
          });
          idMap.set(p.id, created.id);
          if (p.kind !== "SYNTHETIC") changes.push(`  ${p.label}: ${Object.entries(levels).map(([k, o]) => `${k}${o}`).join(" ") || "–"}`);
        }
        changes.push(`+ ${idMap.size} profiles from "${FROM}" (${v1.filter((p) => p.kind === "SYNTHETIC").length - stays.length} round-2 items renumbered); stay in v1: ${stays.join(", ") || "none"}`);

        // the v1 judgments, carried
        const judgments = await tx.scaleJudgment.findMany({ where: { versionId: from.id }, orderBy: { createdAt: "asc" }, include: { revisions: true } });
        const jMap = new Map<string, string>();
        let left = 0;
        for (const j of judgments) {
          if (!idMap.has(j.leftProfileId) || !idMap.has(j.rightProfileId)) { left++; continue; }
          const created = await tx.scaleJudgment.create({
            data: { versionId: version.id, round: j.round, leftProfileId: idMap.get(j.leftProfileId)!, rightProfileId: idMap.get(j.rightProfileId)!, choice: j.choice, strength: j.strength, ms: j.ms,
              recommendedChoice: j.recommendedChoice, recommendedStrength: j.recommendedStrength, repeatOfId: j.repeatOfId ? jMap.get(j.repeatOfId) ?? null : null, createdAt: j.createdAt,
              revisions: { create: j.revisions.map((r) => ({ oldChoice: r.oldChoice, oldStrength: r.oldStrength, newChoice: r.newChoice, newStrength: r.newStrength, reason: r.reason, createdAt: r.createdAt })) } },
            select: { id: true },
          });
          jMap.set(j.id, created.id);
        }
        const accepted = await tx.scaleIssueAccepted.findMany({ where: { versionId: from.id } });
        const swap = (key: string) => [...idMap, ...jMap].reduce((k, [a, b]) => k.split(a).join(b), key);
        for (const a of accepted) await tx.scaleIssueAccepted.create({ data: { versionId: version.id, kind: a.kind, key: swap(a.key), createdAt: a.createdAt } });
        if (judgments.length) await tx.scaleVersion.update({ where: { id: version.id }, data: { frozenAt: judgments[0]!.createdAt } });
        changes.push(`  ${left} judgments on items that stay in v1 are not carried`);
        changes.push(`+ ${jMap.size} judgments carried (${judgments.filter((j) => jMap.has(j.id)).reduce((s, j) => s + j.revisions.length, 0)} revisions, ${accepted.length} contradictions kept as intended)${judgments.length ? " — v2 is frozen like v1" : ""}`);
        if (!apply) throw new DryRun();
      }, { timeout: 180_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    console.log(`# Scale calibration v2 — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    for (const c of changes) console.log(`- ${c}`);
  };

  if (TENANT === "default") await run();
  else await runWithTenant(TENANT, run);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
