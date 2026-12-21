/**
 * Scale calibration — version "v2.1 · 2026-12" (decided with the user on real calibration photos, 2026-12-21,
 * docs/intensity-scale-calibration.md §11): the display space re-cut once more.
 * - E is the state of nudity only (covered · partially uncovered · naked) — "intimate area shown" said nothing about naked.
 * - Z is how freely the private parts are presented — the result, not her intent (her effort is M); new top Z5 maximal display.
 * - V splits into VP (pussy) and VA (anus), each a detail grade from "not in view" over natural · apart · gaping/spread
 *   (judged by the outer labia / the cheeks, so anatomy is not valued) to the old opening levels (one up by three).
 * - U is Strain: the load on the tissue and its visible traces, from inside or outside; new level "at the entrance".
 * - O gets "at the window" (inside, can withdraw at once); counts only when something is exposed.
 * - R gets "real feeling" (nervous, shy) between in role and aroused. H gets innocent and sensual.
 * - T is the taboo bonus at her anus: the anus is the picture's theme, or an act at it.
 * - The boundary "Hands at the region" is called "Active revealing" here (only this label; the live boundary stays).
 *
 * v2 stays as it is. v2.1 is built from it: boundaries with their v2.1 profiles (BOUNDARIES), the round-2 items and the
 * placed photos recoded (recode()), every judgment, rating, revision and accepted contradiction carried. v2.1 becomes
 * the current version. Only data. Dry run by default; refused when v2.1 already exists.
 *
 *     npx tsx scripts/scale-calibration-v2-1-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";
import { recodeV2to21 as recode } from "../src/lib/scale-recode";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scale-calibration-v2-1-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const FROM = "v2 · 2026-12";
const VERSION = "v2.1 · 2026-12";

const VP = ["not in view", "natural: as her anatomy shows it", "apart: the outer labia slightly open by the pose", "gaping: the pose opens the outer labia wide, the inner labia lie free, untouched", "parted: the inner labia apart", "pink: vestibule, introitus, glans, urethra", "entrance open, a small opening", "inside: the walls", "the depth: canal, vault", "to the cervix"];
const VA = ["not in view", "natural: hinted in the cleft", "apart: the cheeks open, the rosette in view, closed", "spread: the cheeks wide open, the rosette free, untouched", "the rosette relaxed, slightly parted", "the rim stretched", "the ring open", "the canal", "deep: the rectum", "the far end"];

/** key, name, description, levels (ordinal = index), nominal */
const ATTRIBUTES: [string, string, string, string[], boolean?][] = [
  ["E", "Exposure of her body", "Her state of nudity — the intimate area is VP / VA", ["covered", "partially uncovered", "naked"]],
  ["Z", "Display of the private parts", "How freely the pose presents them — the result, not her intent (her effort is M); the closeness of the lens is not Z", ["not in view", "hinted: covered by hand, hair, thighs or shadow; from the side", "incidental: visible, the pose does not aim at it", "shown: clearly in view", "laid open: nothing hides it, the region is the centre", "maximal display: the pose aims at it and is pushed to the limit"]],
  ["VP", "Pussy — what is seen", "A detail grade: how much of its structure is seen, however it comes about", VP],
  ["VA", "Anus — what is seen", "A detail grade: how much of it is seen, however it comes about", VA],
  ["M", "Commitment", "Her own effort for the picture — hands are only a means", ["passive (arranged, lets it happen)", "joins in (holds a simple pose)", "engaged (works the pose: arching, legs back, holds herself open)", "all in (demanding, acrobatic poses)"]],
  ["U", "Strain", "The load on the tissue and its visible traces — from inside or outside; spreading by hands or pose is no strain", ["none", "at the entrance: finger or toy at or just in (playing)", "penetrated: something of normal size in her; the mouth too", "stretched: beyond normal, from inside (large, deep, several fingers, an instrument) or outside (strong pull, clamps, weight); visible tension, stretch marks, reddened, swollen", "at the limit: a fist, very large, two in one opening, deepthroat, pulled to the limit", "harmed: prolapse, injury, lasting marks"]],
  ["F", "Body function", "A body function shown — together with any level of E", ["none", "shown (she urinates, squirts)"]],
  ["T", "Taboo", "A taboo broken at her anus — the anus is the picture's theme, or an act at it; merely seen is VA", ["none", "at her anus"]],
  ["R", "Real reaction", "How much of her real inside shows through — real suffering is S, W, A", ["in role: the expression fits the scene or is played", "real feeling: nervous, shy, embarrassed, giggling", "visibly aroused", "orgasm"]],
  ["O", "Publicity", "How real the risk of being seen is, and how fast she can withdraw — counts only when something is exposed", ["private: inside, a closed room, a studio", "at the window: inside or own ground, visible from outside, one step back suffices", "secluded: outside, nobody realistically comes, no instant retreat", "could be seen: a public or semi-public place, nobody in view", "people in view: passers-by could notice", "seen on purpose: strangers watch or she shows herself to them"]],
  ["H", "Attitude", "The role or vibe of the scene — categories, their order comes from the judgments", ["neutral", "seductive", "playful", "experimenting", "naughty", "nasty", "innocent", "sensual"], true],
  ["I", "Intimacy with others", "Who else is in it", ["alone", "someone watches", "another person in her intimacy", "several (2–3)", "many (4+)"]],
  ["S", "Pain", "Pain she bears", ["none", "light", "clear", "strong"]],
  ["G", "Taking in — where", "Where something foreign reaches her (disgust centres on taking in by mouth)", ["nothing", "contact of mucous membranes", "on her (skin, body)", "on her face", "in her, in the mouth", "swallowed"]],
  ["X", "Taking in — what", "What it is", ["none, her own", "saliva", "anal contact", "semen", "urine", "faeces"]],
  ["W", "Dignity", "How she is treated as a person — by words and acts", ["kept", "embarrassed, shamed", "objectified, demeaned", "humiliated, degraded"]],
  ["A", "Self-determination", "How much she decides", ["full", "restricted (tied, held)", "a reaction forced", "her stop overridden"]],
  ["D", "Lasting", "How long the consequence lasts", ["passing", "days (marks, swelling)", "lasting (piercing, scar)"]],
];

/** The boundaries and the anchor in v2.1 (by their vignettes as judged): label in v2 → [label in v2.1, levels] */
const BOUNDARIES: Record<string, [string, Record<string, number>]> = {
  "Anchor 0": ["Anchor 0", {}],
  Nudity: ["Nudity", { E: 2 }],
  "Intentional display": ["Intentional display", { E: 2, Z: 3, VP: 1, M: 1 }],
  "Active assistance": ["Active assistance", { E: 2, Z: 4, VP: 3, M: 2 }],
  "Hands at the region": ["Active revealing", { E: 2, Z: 4, VP: 5, M: 2 }],
  Opening: ["Opening", { E: 2, Z: 4, VP: 6, M: 2 }],
  Stretching: ["Stretching", { E: 2, Z: 4, VP: 8, M: 2, U: 3 }],
  "Interpersonal sexual": ["Interpersonal sexual", { E: 2, VP: 1, I: 2, U: 2, G: 1, X: 1 }],
  "Body limit": ["Body limit", { E: 2, Z: 4, VP: 9, M: 2, U: 4 }],
  "Body protection · O2": ["Body protection · O2", { E: 2, VP: 1, S: 1, U: 4, G: 1 }],
  "Body protection · K2": ["Body protection · K2", { E: 2, I: 1, G: 2, X: 4, W: 1 }],
  Pain: ["Pain", { S: 2, U: 3 }],
  Integrity: ["Integrity", { S: 2, U: 5, D: 1 }],
  Dignity: ["Dignity", { W: 3 }],
  Control: ["Control", { A: 3 }],
};

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");

  const run = async () => {
    const changes: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        if (await tx.scaleVersion.findUnique({ where: { name: VERSION } })) { changes.push(`version "${VERSION}" is already there — nothing to do`); throw new DryRun(); }
        const from = await tx.scaleVersion.findUnique({ where: { name: FROM }, select: { id: true, frozenAt: true } });
        if (!from) { changes.push(`no version "${FROM}" — nothing to build on`); throw new DryRun(); }

        await tx.scaleVersion.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } });
        const version = await tx.scaleVersion.create({ data: { name: VERSION, isCurrent: true, frozenAt: from.frozenAt } });
        changes.push(`+ version "${VERSION}" (current; "${FROM}" stays as it is)`);

        const level = new Map<string, { attributeId: string; levelIds: string[]; names: string[]; name: string }>();
        for (const [i, [key, name, description, levels, nominal]] of ATTRIBUTES.entries()) {
          const a = await tx.scaleAttribute.create({ data: { versionId: version.id, key, name, description, sortOrder: i, nominal: !!nominal } });
          const ids: string[] = [];
          for (const [o, n] of levels.entries()) ids.push((await tx.scaleLevel.create({ data: { attributeId: a.id, ordinal: o, name: n }, select: { id: true } })).id);
          level.set(key, { attributeId: a.id, levelIds: ids, names: levels, name });
        }
        changes.push(`+ ${ATTRIBUTES.length} attributes (${ATTRIBUTES.map(([k, , , l, n]) => `${k} 0–${l.length - 1}${n ? " nominal" : ""}`).join(" · ")})`);
        const levelRows = (levels: Record<string, number>) => Object.entries(levels).filter(([, o]) => o > 0).map(([k, o]) => {
          const l = level.get(k);
          if (!l || !l.levelIds[o]) throw new Error(`no level ${k}${o} in v2.1`);
          return { attributeId: l.attributeId, levelId: l.levelIds[o]! };
        });
        const short = (levels: Record<string, number>) => Object.entries(levels).filter(([, o]) => o > 0).map(([k, o]) => `${k}${o}`).join(" ") || "–";
        const itemLabel = (levels: Record<string, number>) => {
          const ks = Object.keys(levels).filter((k) => levels[k]! > 0);
          if (ks.includes("G") && ks.includes("X")) return `G×X Taking in: ${level.get("X")!.names[levels.X!]} · ${level.get("G")!.names[levels.G!]}`;
          const k = ks.find((x) => x === "VP" || x === "VA") ?? ks[0]!;
          return `${k} ${level.get(k)!.name}: ${level.get(k)!.names[levels[k]!]}`;
        };

        const v2 = await tx.scaleProfile.findMany({
          where: { versionId: from.id }, orderBy: [{ kind: "asc" }, { sortOrder: "asc" }],
          select: { id: true, kind: true, label: true, vignette: true, sortOrder: true, boundaryId: true, referenceTemplateId: true, priorValue: true, priorRationale: true, mediaItemId: true, contributionId: true,
            levels: { select: { attribute: { select: { key: true } }, level: { select: { ordinal: true } } } } },
        });
        const idMap = new Map<string, string>();
        const counts = { boundaries: 0, items: 0, placed: 0 };
        for (const p of v2) {
          const old = Object.fromEntries(p.levels.map((l) => [l.attribute.key, l.level.ordinal]));
          let label = p.label;
          let levels: Record<string, number>;
          if (p.kind === "BOUNDARY" || p.kind === "ANCHOR") {
            const b = BOUNDARIES[p.label];
            if (!b) throw new Error(`no v2.1 profile for "${p.label}"`);
            [label, levels] = b;
            counts.boundaries++;
            changes.push(`  ${p.label}${label !== p.label ? ` → "${label}"` : ""}: ${short(old)} → ${short(levels)}`);
          } else {
            levels = recode(old);
            if (p.kind === "SYNTHETIC") { label = itemLabel(levels); counts.items++; changes.push(`  item ${short(old)} → ${short(levels)}`); }
            else { counts.placed++; if (p.levels.length) changes.push(`  placed photo ${p.mediaItemId}: ${short(old)} → ${short(levels)}`); }
          }
          const created = await tx.scaleProfile.create({
            data: { versionId: version.id, kind: p.kind, label, vignette: p.vignette, sortOrder: p.sortOrder, boundaryId: p.boundaryId, referenceTemplateId: p.referenceTemplateId,
              priorValue: p.priorValue, priorRationale: p.priorRationale, mediaItemId: p.mediaItemId, contributionId: p.contributionId, levels: { create: levelRows(levels) } },
            select: { id: true },
          });
          idMap.set(p.id, created.id);
        }
        changes.push(`+ ${idMap.size} profiles (${counts.boundaries} boundaries + anchor, ${counts.items} round-2 items, ${counts.placed} placed photos)`);

        const judgments = await tx.scaleJudgment.findMany({ where: { versionId: from.id }, orderBy: { createdAt: "asc" }, include: { revisions: true } });
        const jMap = new Map<string, string>();
        for (const j of judgments) {
          const created = await tx.scaleJudgment.create({
            data: { versionId: version.id, round: j.round, leftProfileId: idMap.get(j.leftProfileId)!, rightProfileId: idMap.get(j.rightProfileId)!, choice: j.choice, strength: j.strength, ms: j.ms,
              recommendedChoice: j.recommendedChoice, recommendedStrength: j.recommendedStrength, repeatOfId: j.repeatOfId ? jMap.get(j.repeatOfId) ?? null : null, createdAt: j.createdAt,
              revisions: { create: j.revisions.map((r) => ({ oldChoice: r.oldChoice, oldStrength: r.oldStrength, newChoice: r.newChoice, newStrength: r.newStrength, reason: r.reason, createdAt: r.createdAt })) } },
            select: { id: true },
          });
          jMap.set(j.id, created.id);
        }
        const ratings = await tx.scaleRating.findMany({ where: { versionId: from.id }, orderBy: { createdAt: "asc" } });
        const rMap = new Map<string, string>();
        for (const r of ratings) {
          const created = await tx.scaleRating.create({ data: { versionId: version.id, profileId: idMap.get(r.profileId)!, value: r.value, ms: r.ms, repeatOfId: r.repeatOfId ? rMap.get(r.repeatOfId) ?? null : null, createdAt: r.createdAt }, select: { id: true } });
          rMap.set(r.id, created.id);
        }
        const accepted = await tx.scaleIssueAccepted.findMany({ where: { versionId: from.id } });
        const swap = (key: string) => [...idMap, ...jMap].reduce((k, [a, b]) => k.split(a).join(b), key);
        for (const a of accepted) await tx.scaleIssueAccepted.create({ data: { versionId: version.id, kind: a.kind, key: swap(a.key), createdAt: a.createdAt } });
        changes.push(`+ ${jMap.size} judgments (${judgments.reduce((s, j) => s + j.revisions.length, 0)} revisions), ${rMap.size} ratings, ${accepted.length} contradictions kept as intended — carried`);
        if (!apply) throw new DryRun();
      }, { timeout: 180_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    console.log(`# Scale calibration v2.1 — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
