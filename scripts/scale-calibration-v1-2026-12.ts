/**
 * Scale calibration S2 (decided with the user 2026-12-20): version "v1 · 2026-12" — the 11 consequence attributes with
 * their levels, and the profiles that are compared: anchor 0, the 13 boundaries (Body protection as two: O2, K2), Control
 * as anchor 10. A cell is the level that describes the boundary (a level number, not a value — the distances come from
 * the paired judgments); "–" (null) = not applicable, counts as 0. Reference templates are chosen later on the page.
 * Opening, Stretching and Body limit: M 2 — the boundary is the inside and its depth, not her hands (user, 2026-12-20).
 * Only data, new tables only. Dry run by default.
 *
 *     npx tsx scripts/scale-calibration-v1-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scale-calibration-v1-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const VERSION = "v1 · 2026-12";

const ATTRIBUTES: [string, string, string, string[]][] = [
  ["E", "Exposure of her body", "How much of her is uncovered and shown", ["covered", "naked", "intimate area shown", "the inside shown"]],
  ["M", "Her own part", "What she does herself to show", ["passive", "poses for the region", "helps without touching", "handles the region herself"]],
  ["I", "Intimacy with others", "Who else is in it", ["alone", "someone watches", "another person in her intimacy", "several"]],
  ["S", "Pain", "Pain she bears", ["none", "light", "clear", "strong"]],
  ["U", "Integrity of her body", "What happens to her body", ["intact", "changed for a while (reddened, stretched)", "at the limit (gaping, load limit)", "harmed (marks, prolapse, injury)"]],
  ["G", "Taking in — where", "Where something foreign reaches her (disgust centres on taking in by mouth)", ["nothing", "contact of mucous membranes", "on her (skin, face)", "in her, in the mouth", "swallowed"]],
  ["X", "Taking in — what", "What it is", ["none, her own", "saliva", "semen", "urine", "faeces"]],
  ["W", "Dignity", "How she is treated as a person", ["kept", "embarrassed, shamed", "objectified, demeaned", "humiliated, degraded"]],
  ["A", "Self-determination", "How much she decides", ["full", "restricted (tied, held)", "a reaction forced", "her stop overridden"]],
  ["D", "Lasting", "How long the consequence lasts", ["passing", "days (marks, swelling)", "lasting (piercing, scar)"]],
  ["O", "Publicity", "Who can see it", ["private", "could be seen", "strangers watch"]],
];

type Row = { label: string; kind: "BOUNDARY" | "ANCHOR"; sphere?: string; value?: number; vignette: string; levels: (number | null)[] };
//                                                                                    E     M  I     S  U  G  X  W  A  D  O
const PROFILES: Row[] = [
  { label: "Anchor 0", kind: "ANCHOR", vignette: "Nothing given up: dressed", levels: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { label: "Nudity", kind: "BOUNDARY", sphere: "DISPLAY", value: 1, vignette: "Naked, not posing for the intimate area", levels: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { label: "Intentional display", kind: "BOUNDARY", sphere: "DISPLAY", value: 2, vignette: "Poses so the intimate area is clearly shown", levels: [2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { label: "Active assistance", kind: "BOUNDARY", sphere: "DISPLAY", value: 2.5, vignette: "A held pose or her hands improve the view, without touching", levels: [2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { label: "Hands at the region", kind: "BOUNDARY", sphere: "DISPLAY", value: 3, vignette: "Spreads, unfolds, arranges it herself", levels: [2, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { label: "Opening", kind: "BOUNDARY", sphere: "DISPLAY", value: 4, vignette: "One sees inside her", levels: [3, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { label: "Stretching", kind: "BOUNDARY", sphere: "DISPLAY", value: 5, vignette: "Opened beyond rest; one sees into the depth", levels: [3, 2, 0, 0, 1, 0, 0, 0, 0, 0, 0] },
  { label: "Interpersonal sexual", kind: "BOUNDARY", sphere: "SEXUAL", value: 5, vignette: "Another person enters her intimacy", levels: [2, 0, 2, 0, 0, 1, 1, 0, 0, 0, 0] },
  { label: "Body limit", kind: "BOUNDARY", sphere: "DISPLAY", value: 6, vignette: "Shown at her natural limit, gaping", levels: [3, 2, 0, 0, 2, 0, 0, 0, 0, 0, 0] },
  { label: "Body protection · O2", kind: "BOUNDARY", sphere: "USE", value: 6, vignette: "Stretched to the limit: a fist, something very large, two in one opening", levels: [2, 0, 0, 1, 2, 1, 0, 0, 0, 0, 0] },
  { label: "Body protection · K2", kind: "BOUNDARY", sphere: "USE", value: 6, vignette: "Someone's urine on her body", levels: [1, 0, 1, 0, 0, 2, 3, 1, 0, 0, 0] },
  { label: "Pain", kind: "BOUNDARY", sphere: "ABUSE", value: 8, vignette: "Force with a visible reaction: slapped, hair pulled, choked", levels: [null, 0, null, 2, 1, 0, 0, 0, 0, 0, 0] },
  { label: "Integrity", kind: "BOUNDARY", sphere: "ABUSE", value: 8.5, vignette: "Visibly harmed: welts, wax marks, a prolapse", levels: [null, 0, null, 2, 3, 0, 0, 0, 0, 1, 0] },
  { label: "Dignity", kind: "BOUNDARY", sphere: "ABUSE", value: 9, vignette: "Deliberately humiliated: spat on, called names, made to crawl, on a leash", levels: [null, 0, null, 0, 0, 0, 0, 3, 0, 0, 0] },
  { label: "Control", kind: "BOUNDARY", sphere: "ABUSE", value: 10, vignette: "Her stop is overridden; total control — anchor 10", levels: [null, 0, null, 0, 0, 0, 0, 0, 3, 0, 0] },
];

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");

  const run = async () => {
    const changes: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        if (await tx.scaleVersion.findUnique({ where: { name: VERSION } })) { changes.push(`version "${VERSION}" is already there — nothing to do`); throw new DryRun(); }
        await tx.scaleVersion.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } });
        const version = await tx.scaleVersion.create({ data: { name: VERSION, isCurrent: true } });
        changes.push(`+ version "${VERSION}" (current, open until the first judgment)`);
        const attrs: { id: string; levels: string[] }[] = [];
        for (const [i, [key, name, description, levels]] of ATTRIBUTES.entries()) {
          const a = await tx.scaleAttribute.create({ data: { versionId: version.id, key, name, description, sortOrder: i } });
          const ids: string[] = [];
          for (const [ordinal, n] of levels.entries()) ids.push((await tx.scaleLevel.create({ data: { attributeId: a.id, ordinal, name: n } })).id);
          attrs.push({ id: a.id, levels: ids });
          changes.push(`+ ${key} ${name}: ${levels.map((n, o) => `${o} ${n}`).join(" · ")}`);
        }
        const boundaries = await tx.intensitySphereBoundary.findMany({ select: { id: true, sphere: true, value: true, title: true } });
        for (const [i, p] of PROFILES.entries()) {
          const b = p.kind === "BOUNDARY" ? boundaries.find((x) => x.sphere === p.sphere && x.value === p.value) : null;
          if (p.kind === "BOUNDARY" && !b) changes.push(`! no boundary ${p.sphere} ${p.value} for "${p.label}" — the profile stands without a link`);
          const prof = await tx.scaleProfile.create({ data: { versionId: version.id, kind: p.kind, boundaryId: b?.id ?? null, label: p.label, vignette: p.vignette, sortOrder: i } });
          const cells: string[] = [];
          for (const [k, lv] of p.levels.entries()) {
            const key = ATTRIBUTES[k]![0];
            if (lv == null) { cells.push(`${key}–`); continue; }
            const a = attrs[k]!;
            const levelId = a.levels[lv];
            if (!levelId) throw new Error(`${p.label}: ${key} has no level ${lv}`);
            await tx.scaleProfileLevel.create({ data: { profileId: prof.id, attributeId: a.id, levelId } });
            cells.push(`${key}${lv}`);
          }
          changes.push(`+ ${p.kind === "ANCHOR" ? "anchor" : `boundary ${b?.title ?? "?"} ${p.value}`} · ${p.label}: ${cells.join(" ")} — "${p.vignette}"`);
        }
        if (!apply) throw new DryRun();
      });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    console.log(`# Scale calibration v1 — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
