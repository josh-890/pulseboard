/**
 * Scene-description — solo names and poses (2026-12-15, decided with the user): names for a woman showing herself
 * (show · herself · grade · port), the spreading sentences by their port, and the industry pose names read from the
 * photo's posture tags (one of within a tag group, all groups). The posture vocabulary gains what the poses need:
 * Posture · crab, Posture detail · bent-over / face-down, Leg position · frog-legs / knees-pulled-up; the camera's side
 * is the existing group Facing (from-behind …). Run after scene-catalogue-s4b-2026-12.ts. Nothing
 * reads them for values: no act value may move (checked). Dry run by default.
 *
 *     npx tsx scripts/scene-catalogue-solo-poses-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-catalogue-solo-poses-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}

/** name, aliases, verb, at (target ports; empty = any), grades (show codes; empty = any), herself only */
const SOLO: [string, string[], string, string[], string[], boolean | null][] = [
  // most specific first: port + grade, then grade alone
  ["Gaping pussy", [], "show", ["Pussy"], ["D9"], false],
  ["Gaping anus", [], "show", ["Anus"], ["D9"], false],
  ["Wide open pussy", [], "show", ["Pussy"], ["D8"], false],
  ["Wide open anus", [], "show", ["Anus"], ["D8"], false],
  ["Open pussy", [], "show", ["Pussy"], ["D7"], false],
  ["Open anus", [], "show", ["Anus"], ["D7"], false],
  ["Exhibiting pussy", ["Revealing pussy"], "show", ["Pussy"], ["D6"], false],
  ["Exhibiting anus", ["Revealing anus"], "show", ["Anus"], ["D6"], false],
  ["Presenting pussy", [], "show", ["Pussy"], ["D5"], false],
  ["Presenting anus", [], "show", ["Anus"], ["D5"], false],
  ["Presenting breasts", [], "show", ["Breasts"], ["D5"], false],
  ["Presenting ass", [], "show", ["Buttocks"], ["D5"], false],
  ["Showing pussy", [], "show", ["Pussy"], ["D4"], false],
  ["Showing anus", [], "show", ["Anus"], ["D4"], false],
  ["Showing breasts", [], "show", ["Breasts"], ["D4"], false],
  ["Showing ass", [], "show", ["Buttocks"], ["D4"], false],
  ["Showing mound", [], "show", ["Delta"], ["D4"], false],
  ["Topless", [], "show", ["Breasts"], ["D2"], false],
  ["Nude posing", [], "show", [], ["D3"], false],
  ["Partial nudity", [], "show", [], ["D2"], false],
  ["Clothed posing", [], "show", [], ["D1"], false],
];
/** the spreading sentences — any person; name, aliases, at */
const SPREAD: [string, string[], string[]][] = [
  ["Spreading pussy", [], ["Pussy"]],
  ["Spreading lips", [], ["Inner labia", "Outer labia"]],
  ["Spreading anus", [], ["Anus"]],
  ["Spread ass", ["Spreading cheeks"], ["Buttocks"]],
];
/** new posture tags: group, tag, description */
const TAGS: [string, string, string][] = [
  ["Posture", "crab", "On hands and feet, belly up — the mirror of all-fours"],
  ["Posture detail", "bent-over", "The upper body bent forward over the hips"],
  ["Posture detail", "face-down", "Head and chest down, the hips up"],
  ["Leg position", "frog-legs", "Knees bent wide outward"],
  ["Leg position", "knees-pulled-up", "The knees drawn up toward the chest"],
];
/** pose, aliases, tags as "Group · tag" (one of within a group, all groups) — most groups first */
const POSES: [string, string[], string[]][] = [
  ["Frog pulled up", [], ["Posture · lying", "Orientation · on-back", "Leg position · frog-legs", "Leg position · knees-pulled-up"]],
  ["Spread eagle", [], ["Posture · lying", "Orientation · on-back", "Leg position · spread-legs"]],
  ["Legs up", [], ["Posture · lying", "Orientation · on-back", "Leg position · legs-up"]],
  ["Frog on back", ["Frog legs"], ["Posture · lying", "Orientation · on-back", "Leg position · frog-legs"]],
  ["Prone spread", [], ["Posture · lying", "Orientation · on-stomach", "Leg position · spread-legs"]],
  ["Side leg up", [], ["Posture · lying", "Orientation · on-side", "Leg position · leg-up"]],
  ["Prone", ["Lying face down"], ["Posture · lying", "Orientation · on-stomach"]],
  ["Side lying", [], ["Posture · lying", "Orientation · on-side"]],
  ["Face down ass up", ["Top-down bottom-up", "Ass up"], ["Posture · all-fours", "Posture detail · face-down"]],
  ["Kneeling bent over", ["Couch doggy", "Over the backrest"], ["Posture · kneeling", "Posture detail · bent-over"]],
  ["Bent over spread", [], ["Posture · standing", "Posture detail · bent-over", "Leg position · spread-legs"]],
  ["Bent over", [], ["Posture · standing", "Posture detail · bent-over"]],
  ["Kneeling spread", [], ["Posture · kneeling", "Leg position · spread-legs"]],
  ["Frog squat", ["Frog", "Squat spread"], ["Posture · squatting", "Leg position · frog-legs", "Leg position · spread-legs"]],
  ["Sitting spread", [], ["Posture · sitting", "Leg position · spread-legs"]],
  ["Crab spread", [], ["Posture · crab", "Leg position · spread-legs", "Leg position · frog-legs"]],
  ["Standing split", [], ["Posture · standing", "Leg position · standing-split"]],
  ["Doggy", ["All fours"], ["Posture · all-fours"]],
  ["Kneeling", [], ["Posture · kneeling"]],
  ["Squat", [], ["Posture · squatting"]],
  ["Crab", ["Reverse tabletop"], ["Posture · crab"]],
  ["Upside down", [], ["Posture · upside-down"]],
  ["Legs behind head", [], ["Leg position · legs-over-head"]],
  ["Splits", [], ["Leg position · split"]],
  ["V pose", [], ["Leg position · v-legs"]],
];

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");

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

        const site = new Map((await tx.intensitySite.findMany({ select: { id: true, name: true } })).map((x) => [x.name, x.id]));
        const sid = (n: string) => { const v = site.get(n); if (!v) throw new Error(`no port ${n}`); return v; };
        const verb = async (n: string) => { const v = (await tx.intensityAction.findUnique({ where: { name: n } }))?.id; if (!v) throw new Error(`no verb ${n}`); return v; };
        const show = await tx.intensityStrand.findFirst({ where: { name: "Showing herself" }, select: { steps: { select: { id: true, code: true } } } });
        if (!show) throw new Error("no strand Showing herself");
        const step = (c: string) => { const v = show.steps.find((x) => x.code === c)?.id; if (!v) throw new Error(`no grade ${c}`); return v; };

        // ── solo names: show · herself · grade · port ──
        let order = (await tx.intensitySentenceName.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? -1;
        const showId = await verb("show");
        for (const [name, aliases, v, at, grades, other] of SOLO) {
          if (await tx.intensitySentenceName.findUnique({ where: { name } })) continue;
          await tx.intensitySentenceName.create({
            data: { name, aliases, actionId: v === "show" ? showId : await verb(v), toSiteIds: at.map(sid), gradeStepIds: grades.map(step), otherPerson: other, sortOrder: ++order },
          });
          note("Solo names", `+ ${name}${aliases.length ? ` (also ${aliases.join(", ")})` : ""}: show · herself · ${grades.join("/")}${at.length ? ` at ${at.join("/")}` : " · any port"}`);
        }
        // ── the spreading sentences, by port ──
        const spreadId = await verb("spread");
        const old = await tx.intensitySentenceName.findUnique({ where: { name: "Spreading" } });
        if (old && !(await tx.intensitySentenceName.findUnique({ where: { name: "Spreading pussy" } }))) {
          await tx.intensitySentenceName.update({ where: { id: old.id }, data: { name: "Spreading pussy" } });
          note("Spreading", "Spreading → Spreading pussy");
        }
        for (const [name, aliases, at] of SPREAD) {
          if (await tx.intensitySentenceName.findUnique({ where: { name } })) continue;
          await tx.intensitySentenceName.create({ data: { name, aliases, actionId: spreadId, fromSiteIds: [sid("Hand")], toSiteIds: at.map(sid), sortOrder: ++order } });
          note("Spreading", `+ ${name}${aliases.length ? ` (also ${aliases.join(", ")})` : ""}: spread with Hand at ${at.join("/")}`);
        }

        // ── the posture vocabulary ──
        const groupId = async (name: string) => (await tx.tagGroup.findUnique({ where: { name }, select: { id: true } }))?.id ?? null;
        let skipped = false;
        for (const [group, name, description] of TAGS) {
          const gid = await groupId(group);
          if (!gid) { if (!skipped) note("Tags", `the posture groups are missing here — no tags, no poses`); skipped = true; continue; }
          if (await tx.tagDefinition.findUnique({ where: { groupId_name: { groupId: gid, name } } })) continue;
          const last = await tx.tagDefinition.aggregate({ where: { groupId: gid }, _max: { sortOrder: true } });
          await tx.tagDefinition.create({ data: { groupId: gid, name, slug: name, nameNorm: name, description, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
          note("Tags", `+ ${group} · ${name}`);
        }
        // Posture detail had no Composer section: it joins Base posture's
        const detail = await tx.tagGroup.findUnique({ where: { name: "Posture detail" }, select: { id: true, composerSections: true } });
        const base = await tx.tagGroup.findUnique({ where: { name: "Posture" }, select: { composerSections: { select: { sectionId: true, section: { select: { name: true } } } } } });
        if (detail && !detail.composerSections.length) {
          for (const s of base?.composerSections ?? []) {
            const n = await tx.composerSectionGroup.count({ where: { sectionId: s.sectionId } });
            await tx.composerSectionGroup.create({ data: { sectionId: s.sectionId, groupId: detail.id, sortOrder: n } });
            note("Tag groups", `Posture detail → the Composer section ${s.section.name}`);
          }
        }

        // ── poses ──
        if (!skipped) {
          const rows = await tx.tagDefinition.findMany({ where: { group: { name: { in: ["Posture", "Posture detail", "Orientation", "Leg position", "Facing"] } } }, select: { id: true, name: true, group: { select: { name: true } } } });
          const tagId = new Map(rows.map((t) => [`${t.group.name} · ${t.name}`, t.id]));
          let porder = (await tx.intensityPose.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? -1;
          for (const [name, aliases, tags] of POSES) {
            if (await tx.intensityPose.findUnique({ where: { name } })) continue;
            const ids = tags.map((t) => { const v = tagId.get(t); if (!v) throw new Error(`no tag ${t}`); return v; });
            await tx.intensityPose.create({ data: { name, aliases, tagIds: ids, sortOrder: ++porder } });
            note("Poses", `+ ${name}${aliases.length ? ` (also ${aliases.join(", ")})` : ""}: ${tags.map((t) => t.split(" · ")[1]).join(" + ")}`);
          }
        }

        const after = await valuesOf();
        moved = [...after].filter(([k, v]) => before.get(k) !== v).map(([k, v]) => `${k}: ${before.get(k)} → ${v}`);
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) await recomputeSphereValues();
    console.log(`# Scene catalogue — solo names and poses — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    if (!changes.length) console.log("Nothing to do — the starting stock is in place.\n");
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
