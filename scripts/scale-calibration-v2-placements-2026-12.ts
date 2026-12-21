/**
 * Scale calibration v2 — round 4: the photos (and a few vignettes) the user places on the ruler (2026-12-21). Picks
 * described photos of the tenant, one woman each, across the display ladder (Showing herself D3–D9, quotas below),
 * varied in Z (the photo's Exposure grade) and Ö (what is seen), plus photos for the other new levels where the tenant
 * has them (anus, visibly aroused, a body function, penetrated, facial, urine, several partners, outdoors, a mood).
 * Levels no photo covers get a vignette on a familiar situation (Intentional display + the level).
 * Each placement's levels are PREFILLED from the description — the user corrects them on the page (that correction is
 * also the check of this first crosswalk). Prints the list; --apply adds what is missing to the current version (v2).
 * Only data. Dry run by default.
 *
 *     npx tsx scripts/scale-calibration-v2-placements-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scale-calibration-v2-placements-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

const VERSION = "v2 · 2026-12";
type L = Record<string, number>;

/** how many photos per display grade — the models' normal path (D4–D9) weighs most */
const QUOTA: Record<string, number> = { D3: 3, D4: 6, D5: 5, D6: 5, D7: 6, D8: 4, D9: 3 };
/** further photos wanted for levels outside display: [label, test, count] */
const EXTRA: [string, (l: L) => boolean, number][] = [
  ["at her anus", (l) => (l.T ?? 0) >= 1, 3],
  ["visibly aroused", (l) => (l.R ?? 0) >= 1, 2],
  ["a body function shown", (l) => (l.E ?? 0) === 4, 2],
  ["penetrated", (l) => (l.U ?? 0) === 1, 2],
  ["semen on her face", (l) => l.G === 3 && l.X === 3, 1],
  ["urine", (l) => l.X === 4, 1],
  ["several partners", (l) => (l.I ?? 0) >= 3, 1],
  ["outdoors", (l) => (l.O ?? 0) >= 1, 1],
  ["a mood", (l) => (l.H ?? 0) >= 1, 1],
];
/** levels that should be placed at least once; a vignette when no photo has them (base: Intentional display) */
const COVER: [string, number, string][] = [
  ["E", 1, "She is partially uncovered: breasts bare, or nude with the intimate area covered"],
  ["E", 4, "She urinates in front of the camera (a body function shown)"],
  ["I", 4, "many (4+) take part"], ["O", 1, "secluded outdoors"], ["O", 3, "passers-by in view"], ["O", 4, "strangers watch on purpose"],
  ["R", 1, "she is visibly aroused"], ["R", 2, "she has an orgasm"], ["T", 1, "it happens at her anus"],
  ["H", 1, "in a seductive mood"], ["H", 2, "in a playful mood"], ["H", 3, "experimenting"], ["H", 4, "in a naughty mood"], ["H", 5, "in a nasty mood"],
];
const COVER_GX: [number, number, string][] = [[3, 3, "semen on her face"], [3, 4, "urine on her face"], [4, 2, "anal contact in her mouth (ass to mouth)"], [1, 2, "anal contact at her mucous membranes (ass to pussy)"]];
const BASE: L = { E: 3, M: 1 };

const up = (p: L, add: L) => { for (const [k, v] of Object.entries(add)) p[k] = Math.max(p[k] ?? 0, v); };
const D_LEVELS: Record<string, L> = { D1: {}, D2: { E: 1 }, D3: { E: 2 }, D4: { E: 3, M: 1 }, D5: { E: 3, M: 2, "Ö": 1 }, D6: { E: 3, M: 2, "Ö": 1 }, D7: { E: 3, M: 2, "Ö": 2 }, D8: { E: 3, M: 2, "Ö": 4, U: 2 }, D9: { E: 3, M: 2, "Ö": 6, U: 3 } };
const STEP_LEVELS: Record<string, L> = {
  K1: { E: 4 }, K2: { G: 2, X: 4, I: 1 }, K3: { G: 3, X: 4, I: 1 }, K4: { G: 4, X: 4, I: 1 }, K5: { G: 5, X: 4, I: 1 },
  F1: { G: 2, X: 3, I: 2 }, F2: { G: 3, X: 3, I: 2 }, F3: { G: 4, X: 3, I: 2 }, F4: { G: 4, X: 3, I: 2 }, F5: { G: 5, X: 3, I: 2 },
  B1: { S: 2, U: 2 }, B2: { S: 2, U: 4, D: 1 }, C0: { A: 1 }, C1: { A: 2 }, C2: { A: 3 },
  P1: { W: 1 }, P2: { W: 1 }, P3: { W: 2 }, P4: { W: 2 }, P5: { W: 3 }, P6: { W: 3 },
};
const EXTRA_LEVELS: Record<string, L> = {
  "Outer labia: parted": { "Ö": 1 }, "Outer labia: yawning": { "Ö": 1 }, "Outer labia: wide open": { "Ö": 2 }, "Inner labia: open": { "Ö": 2 },
  "View inside: entrance": { "Ö": 3 }, "View inside: walls": { "Ö": 4 }, "View inside: canal": { "Ö": 5 }, "View inside: vault": { "Ö": 5 }, "View inside: cervix": { "Ö": 6 },
  "View inside anus: ring": { "Ö": 3 }, "View inside anus: canal": { "Ö": 4 }, "View inside anus: rectum": { "Ö": 5 }, "View inside anus: deep": { "Ö": 5 }, "View inside anus: far end": { "Ö": 6 },
  "Condition: reddened": { U: 2 }, "Condition: swollen": { U: 2 }, "Condition: wrecked": { U: 3 }, "Condition: prolapse": { U: 4, D: 1 },
  "Lead · mouth: he leads": { A: 1 }, "Substance: fecal": { X: 5 },
};
const MOOD: Record<string, number> = { seductive: 1, playful: 2, experimenting: 3, naughty: 4, nasty: 5 };
const PUBLIC: Record<string, number> = { "Secluded / hidden": 1, "Risk of being seen": 2, Crowded: 4, "People watching": 4 };

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { hash } = await import("../src/lib/scale-calibration");

  const run = async () => {
    const changes: string[] = [];
    const version = await prisma.scaleVersion.findUnique({ where: { name: VERSION }, select: { id: true, attributes: { select: { id: true, key: true, levels: { select: { id: true, ordinal: true } } } } } });
    if (!version && apply) { console.log(`no version "${VERSION}" — run scale-calibration-v2-2026-12.ts first`); return; }
    const opts = new Map((await prisma.intensityActionExtraOption.findMany({ select: { id: true, name: true, group: { select: { name: true } } } })).map((o) => [o.id, `${o.group.name}: ${o.name}`]));
    const marks = new Map((await prisma.intensityMark.findMany({ select: { id: true, name: true } })).map((m) => [m.id, m.name]));
    const descs = await prisma.photoDescription.findMany({
      where: { mediaItemId: { not: null } },
      select: {
        mediaItemId: true, exposure: true, public: { select: { name: true } }, scene: { select: { public: { select: { name: true } } } },
        persons: { select: { contributionId: true, aroused: true, visibleSigns: true, mood: { select: { name: true } }, abuseStep: { select: { code: true } }, markIds: true } },
        sentences: { select: { fromContributionId: true, toContributionId: true, fromManPosition: true, fromSomeone: true, fromMenCount: true, extraOptionIds: true, depth: true, action: { select: { name: true } }, toSite: { select: { name: true } }, fluid: true } },
        acts: { select: { step: { select: { code: true } }, strand: { select: { name: true } }, abuseStep: { select: { code: true } }, participants: { select: { contributionId: true, role: true, contribution: { select: { person: { select: { icgId: true, aliases: { where: { isCommon: true }, select: { name: true }, take: 1 } } } } } } } } },
      },
    });

    type C = { mediaItemId: string; contributionId: string; who: string; d: string; levels: L };
    const cands: C[] = [];
    for (const d of descs) {
      const women = new Map<string, string>();
      for (const a of d.acts) for (const pa of a.participants) if (pa.role !== "GIVES") women.set(pa.contributionId, `${pa.contribution.person?.aliases[0]?.name ?? "?"} (${pa.contribution.person?.icgId ?? "?"})`);
      for (const [cid, who] of women) {
        const l: L = {};
        let dCode = "";
        for (const a of d.acts) {
          const pa = a.participants.find((x) => x.contributionId === cid);
          if (!pa) continue;
          const code = a.step?.code ?? (a.strand.name === "Penetration" ? "Pe" : a.strand.name === "Oral" ? "Or" : "");
          if (D_LEVELS[code]) { up(l, D_LEVELS[code]!); if (code > dCode) dCode = code; }
          if (STEP_LEVELS[code]) up(l, STEP_LEVELS[code]!);
          if (a.abuseStep && STEP_LEVELS[a.abuseStep.code]) up(l, STEP_LEVELS[a.abuseStep.code]!);
          if (code === "Pe" || code === "Or") up(l, { E: code === "Pe" ? 3 : 0, I: 2, U: 1, G: 1, X: 1 });
        }
        const partners = new Set<string>();
        for (const s of d.sentences) {
          if (s.toContributionId !== cid) continue;
          const from = s.fromContributionId ? `c:${s.fromContributionId}` : s.fromManPosition != null ? `m:${s.fromManPosition}` : s.fromSomeone ? "someone" : null;
          if (from && from !== `c:${cid}`) { partners.add(from); if ((s.fromMenCount ?? 0) > 1) partners.add(`${from}+`); }
          if (s.action.name === "watches") up(l, { I: 1 });
          if (s.toSite.name === "Anus") up(l, { T: 1 });
          if (["Pussy", "Anus", "Inner labia", "Outer labia", "Clitoris", "Delta", "Mons", "Perineum"].includes(s.toSite.name) && !["show", "spread", "unfold", "arrange", "watches"].includes(s.action.name)) up(l, { E: 3 });
          if (s.action.name === "insert" && ["Pussy", "Anus", "Mouth"].includes(s.toSite.name)) up(l, { U: 1 });
          if (s.depth === "significant") up(l, { U: 2 });
          if (s.depth === "maxed out") up(l, { U: 3 });
          for (const id of s.extraOptionIds) { const x = EXTRA_LEVELS[opts.get(id) ?? ""]; if (x) up(l, x); }
        }
        if (partners.size >= 4) up(l, { I: 4 }); else if (partners.size >= 2) up(l, { I: 3 }); else if (partners.size === 1) up(l, { I: 2 });
        const person = d.persons.find((p) => p.contributionId === cid);
        if (person?.aroused || person?.visibleSigns) up(l, { R: 1 });
        for (const m of person?.markIds ?? []) if (marks.get(m) === "orgasm") up(l, { R: 2 });
        if (person?.mood && MOOD[person.mood.name]) up(l, { H: MOOD[person.mood.name]! });
        if (person?.abuseStep && STEP_LEVELS[person.abuseStep.code]) up(l, STEP_LEVELS[person.abuseStep.code]!);
        const pub = d.public?.name ?? d.scene?.public?.name;
        if (pub && PUBLIC[pub]) up(l, { O: PUBLIC[pub]! });
        if ((l.E ?? 0) >= 2) l.Z = d.exposure ?? 1;
        for (const k of Object.keys(l)) if (!l[k]) delete l[k];
        cands.push({ mediaItemId: d.mediaItemId!, contributionId: cid, who, d: dCode, levels: l });
      }
    }

    // display quotas, varied in Z × Ö; then the extras; a stable order by hash
    const picked: C[] = [];
    const key = (c: C) => `${c.mediaItemId}|${c.contributionId}`;
    const taken = new Set<string>();
    const order = (xs: C[]) => [...xs].sort((a, b) => hash(`v2p:${key(a)}`) - hash(`v2p:${key(b)}`));
    // prefer a model not picked yet, then a Z × Ö pair not seen yet in this grade
    const people = new Set<string>();
    const take = (pool: C[], seen: Set<string>) => {
      const free = pool.filter((c) => !taken.has(key(c)));
      const zo = (c: C) => `${c.levels.Z}|${c.levels["Ö"]}`;
      return free.find((c) => !people.has(c.who) && !seen.has(zo(c))) ?? free.find((c) => !people.has(c.who)) ?? free.find((c) => !seen.has(zo(c))) ?? free[0];
    };
    const add = (c: C, seen?: Set<string>) => { picked.push(c); taken.add(key(c)); people.add(c.who); seen?.add(`${c.levels.Z}|${c.levels["Ö"]}`); };
    for (const [d, n] of Object.entries(QUOTA)) {
      const seen = new Set<string>();
      const pool = order(cands.filter((c) => c.d === d));
      for (let i = 0; i < n; i++) { const next = take(pool, seen); if (!next) break; add(next, seen); }
    }
    for (const [, test, n] of EXTRA) {
      const pool = order(cands.filter((c) => test(c.levels)));
      for (let have = picked.filter((c) => test(c.levels)).length; have < n; have++) { const next = take(pool, new Set()); if (!next) break; add(next); }
    }
    const vignettes: { label: string; levels: L }[] = [];
    for (const [k, o, text] of COVER) if (!picked.some((c) => c.levels[k] === o)) vignettes.push(k === "E" ? { label: text, levels: { E: o } } : { label: `Intentional display — and ${text}`, levels: { ...BASE, [k]: o } });
    for (const [g, x, text] of COVER_GX) if (!picked.some((c) => c.levels.G === g && c.levels.X === x)) vignettes.push({ label: `Intentional display — and ${text}`, levels: { ...BASE, G: g, X: x } });

    const fmt = (l: L) => Object.entries(l).map(([k, o]) => `${k}${o}`).join(" ");
    changes.push(`${cands.length} candidates (woman × described photo) · picked ${picked.length} photos · ${vignettes.length} vignettes`);
    for (const c of picked) changes.push(`  photo ${c.mediaItemId} · ${c.who} · ${c.d || "–"} · ${fmt(c.levels)}`);
    for (const v of vignettes) changes.push(`  vignette · ${v.label} · ${fmt(v.levels)}`);

    if (apply && version) {
      const attr = new Map(version.attributes.map((a) => [a.key, a]));
      const rows = (l: L) => Object.entries(l).filter(([, o]) => o > 0).map(([k, o]) => ({ attributeId: attr.get(k)!.id, levelId: attr.get(k)!.levels.find((x) => x.ordinal === o)!.id }));
      const have = await prisma.scaleProfile.findMany({ where: { versionId: version.id, kind: "PLACED" }, select: { mediaItemId: true, contributionId: true, label: true } });
      const haveKey = new Set(have.map((h) => (h.mediaItemId ? `${h.mediaItemId}|${h.contributionId}` : h.label)));
      let n = 0;
      await prisma.$transaction(async (tx) => {
        for (const [i, c] of picked.entries()) {
          if (haveKey.has(key(c))) continue;
          await tx.scaleProfile.create({ data: { versionId: version.id, kind: "PLACED", label: `Photo · ${c.d || "–"}`, sortOrder: 3000 + i, mediaItemId: c.mediaItemId, contributionId: c.contributionId, levels: { create: rows(c.levels) } } });
          n++;
        }
        for (const [i, v] of vignettes.entries()) {
          if (haveKey.has(v.label)) continue;
          await tx.scaleProfile.create({ data: { versionId: version.id, kind: "PLACED", label: v.label, vignette: v.label, sortOrder: 4000 + i, levels: { create: rows(v.levels) } } });
          n++;
        }
      }, { timeout: 120_000 });
      changes.push(`added ${n} placements`);
    } else changes.push("dry run — nothing changed");
    console.log(`# Scale calibration v2 placements — ${TENANT}\n`);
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
