/**
 * Scene-description model S3 (2026-12-14, plan ~/.claude/plans/be-my-senior-software-parallel-stallman.md): every
 * rated photo's acts become ONE Bildbeschreibung (session-level acts: the description of Szene 1), its acts are
 * derived by the real writer (scene-description-service) and valued by the real engine, then compared with what is
 * stored. Dry run by default (a transaction rolled back) — the report groups every woman on every photo:
 *
 * - identical   — the same strands, steps and value;
 * - intended    — by an agreed rule (Stimulation → its action + aroused; a fluid act → a fluid arrow …);
 * - dropped     — an act without sentences, or one its own sentences contradict: deleted, listed for re-rating (the
 *                 user, 2026-12-14);
 * - open        — no safe description: listed for a decision with the user (nothing is applied while any is open,
 *                 unless --allow-open).
 *
 * The switch-day catalogue goes with it: the port extra "Lips…" (show at Pussy, D4–D6, the modifier's points) and the
 * public grade "People watching" (0, open). Old marks that would count twice go: the Location extras (→ the session's
 * public frame), the sign "Signs of Arousal" (→ aroused + visible signs).
 *
 *     npx tsx scripts/scene-description-migrate-2026-12.ts <tenant|default> [--apply] [--allow-open] [report.md]
 */

import dotenv from "dotenv";
import { writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const allowOpen = args.includes("--allow-open");
const plain = args.filter((a) => !a.startsWith("--"));
const TENANT = plain[0] ?? "";
const OUT = plain[1] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-description-migrate-2026-12.ts <tenant|default> [--apply] [--allow-open] [report.md]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}

type Role = "SELF" | "RECEIVES" | "GIVES" | "BOTH";
type SentenceIn = {
  fromContributionId?: string | null; fromManPosition?: number | null; fromSomeone?: boolean; fromSiteId?: string | null;
  objectId?: string | null; size?: string | null; fluid?: string | null;
  toContributionId?: string | null; toManPosition?: number | null; toSiteId: string; actionId: string;
  leads?: "SOURCE" | "TARGET" | "BOTH" | null; depth?: string | null; manners?: string[]; result?: string | null; gradeStepId?: string | null; extraOptionIds?: string[];
};
/** Deviations the user accepted one by one (2026-12-14) */
const ACCEPTED: Record<string, string> = { "Hloe - Anal Pleasure - 069.jpg": "accepted −0.1 (the anus premium at A1)" };
type Kind = "identical" | "intended" | "dropped" | "open";

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  const { loadSceneCatalogue, writeDescriptionCacheInTx } = await import("../src/lib/services/scene-description-service");
  const { strandOf } = await import("../src/lib/scene-derive");

  const run = async () => {
    const lines: string[] = [];
    const say = (s = "") => lines.push(s);
    let report: { kind: Kind; photo: string; woman: string; before: string; after: string; why: string[] }[] = [];
    const catalogueNotes: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        // ── the catalogue by name ──
        const siteId = new Map((await tx.intensitySite.findMany({ select: { id: true, name: true } })).map((x) => [x.name, x.id]));
        const actionId = new Map((await tx.intensityAction.findMany({ select: { id: true, name: true } })).map((x) => [x.name, x.id]));
        const strands = await tx.intensityStrand.findMany({ include: { steps: true, modifiers: { include: { options: true } } } });
        const moods = new Map((await tx.intensityMood.findMany({ select: { id: true, name: true } })).map((m) => [m.name, m.id]));
        const need = (m: Map<string, string>, k: string, what: string) => { const v = m.get(k); if (!v) throw new Error(`no ${what} “${k}”`); return v; };
        const site = (n: string) => need(siteId, n, "port");
        const action = (n: string) => need(actionId, n, "action");
        const optionName = new Map(strands.flatMap((s) => s.modifiers.flatMap((m) => m.options.map((o) => [o.id, { strand: s.name, modifier: m.name, option: o.name, points: o.points }] as const))));

        // ── the switch-day catalogue: Lips… as a port extra of show at Pussy (D4–D6); People watching ──
        const show = strands.find((s) => s.name === "Showing herself")!;
        const lipsMod = show.modifiers.find((m) => m.name.startsWith("Lips"));
        const lipsOption = new Map<string, string>(); // modifier option id → extra option id
        if (lipsMod) {
          const showAction = action("show");
          let group = await tx.intensityActionExtraGroup.findUnique({ where: { actionId_name: { actionId: showAction, name: lipsMod.name } }, include: { options: true } });
          if (!group) {
            group = await tx.intensityActionExtraGroup.create({
              data: {
                actionId: showAction, name: lipsMod.name, hint: lipsMod.hint, siteIds: [site("Pussy")], stepIds: lipsMod.stepIds,
                options: { create: lipsMod.options.map((o, i) => ({ name: o.name, points: o.points, pointsGiver: o.pointsGiver, sortOrder: i })) },
              },
              include: { options: true },
            });
            catalogueNotes.push(`+ port extra ${lipsMod.name} (show at Pussy, ${lipsMod.options.length} options, the modifier's points)`);
          }
          for (const o of lipsMod.options) { const e = group.options.find((x) => x.name === o.name); if (e) lipsOption.set(o.id, e.id); }
        }
        const publicGroup = await tx.intensityExtraGroup.findUnique({ where: { name: "Public" } });
        if (publicGroup && !(await tx.intensityExtra.findUnique({ where: { name: "People watching" } }))) {
          await tx.intensityExtra.create({ data: { name: "People watching", points: 0, groupId: publicGroup.id, sortOrder: 99 } });
          catalogueNotes.push("+ public grade People watching (0 — open)");
        }

        // fecal (decided 2026-12-14): Body function reads its sentences; "lets go · Substance · fecal" = 1, the retiring modifier's value
        if ((await tx.intensityStrand.updateMany({ where: { name: "Body function", usesContacts: false }, data: { usesContacts: true } })).count) catalogueNotes.push("Body function reads its sentences");
        if ((await tx.intensityActionExtraOption.updateMany({ where: { name: "fecal", points: { not: 1 }, group: { name: "Substance", action: { name: "lets go" } } }, data: { points: 1 } })).count) catalogueNotes.push("lets go · Substance · fecal → 1");

        // ── what is stored ──
        const acts = await tx.photoAct.findMany({
          where: { descriptionId: null },
          include: {
            strand: { select: { name: true } }, step: { select: { id: true, code: true } },
            participants: { include: { options: { select: { optionId: true } } } },
            men: { select: { position: true } }, options: { select: { optionId: true } },
            contacts: { orderBy: { sortOrder: "asc" }, include: { site: { select: { name: true } }, action: { select: { name: true } }, object: { select: { name: true, kind: true } } } },
            mediaItem: { select: { filename: true } },
            session: { select: { name: true } },
          },
          orderBy: { createdAt: "asc" },
        });
        const sessions = [...new Set(acts.map((a) => a.sessionId))];
        const valuesOf = async () => {
          const m = new Map<string, { value: number; act: string }[]>(); // "photo|woman" → her acts
          for (let i = 0; i < sessions.length; i += 200) {
            const vals = await getSphereValues(sessions.slice(i, i + 200), tx);
            const ids = [...vals.values()].flatMap((rows) => rows.flatMap((r) => r.acts.map((a) => a.photoActId)));
            const label = new Map((await tx.photoAct.findMany({ where: { id: { in: ids } }, select: { id: true, mediaItemId: true, sessionId: true, strand: { select: { name: true } }, step: { select: { code: true } } } }))
              .map((a) => [a.id, { key: a.mediaItemId ?? `session:${a.sessionId}`, act: `${a.strand.name}${a.step ? ` ${a.step.code}` : ""}` }]));
            for (const rows of vals.values()) for (const r of rows) for (const a of r.acts) {
              const l = label.get(a.photoActId)!;
              const k = `${l.key}|${r.contributionId}`;
              m.set(k, [...(m.get(k) ?? []), { value: a.value, act: l.act }]);
            }
          }
          return m;
        };
        const before = await valuesOf();

        // ── session-level frames: Location extras → the session's public frame; Signs of Arousal → aroused ──
        const location = await tx.contributionExtra.findMany({ where: { extra: { group: { name: "Public" } }, contribution: { sessionId: { in: sessions } } }, include: { extra: true, contribution: { select: { sessionId: true } } } });
        for (const l of location) {
          await tx.session.update({ where: { id: l.contribution.sessionId }, data: { scenePublicId: l.extraId } });
          await tx.contributionExtra.delete({ where: { contributionId_extraId: { contributionId: l.contributionId, extraId: l.extraId } } });
        }
        const arousalSigns = await tx.contributionMediaSign.findMany({ where: { sign: { name: "Signs of Arousal" } }, select: { contributionId: true, mediaItemId: true, signId: true } });
        const visible = new Set(arousalSigns.map((s) => `${s.mediaItemId}|${s.contributionId}`));
        await tx.contributionMediaSign.deleteMany({ where: { sign: { name: "Signs of Arousal" } } });

        // ── one description per photo (session-level acts: Szene 1's) ──
        const groups = new Map<string, typeof acts>();
        for (const a of acts) { const k = a.mediaItemId ?? `session:${a.sessionId}`; groups.set(k, [...(groups.get(k) ?? []), a]); }
        const cat = await loadSceneCatalogue(tx);
        const BODY_PORT: Record<string, [string, string | null]> = {
          "1 finger": ["Hand", "1 finger"], "2 fingers": ["Hand", "2 fingers"], "3 fingers": ["Hand", "3 fingers"], "4 fingers": ["Hand", "4 fingers"],
          "hand (to the knuckles)": ["Hand", "hand"], fist: ["Hand", "fist"], "two hands": ["Hand", "two hands"],
          penis: ["Penis", null], tongue: ["Mouth", null], foot: ["Feet", null], toes: ["Feet", null],
        };
        const INSTRUMENT_PORT: Record<string, string> = { fingers: "Hand", hand: "Hand", tongue: "Mouth", mouth: "Mouth", lips: "Mouth", foot: "Feet" };
        const FLUID_PORT: Record<string, [string, string | null]> = { K2: ["Trunk", null], K3: ["Face", null], K4: ["Mouth", null], K5: ["Mouth", "swallowed"], F1: ["Trunk", null], F2: ["Face", null], F3: ["Mouth", null], F4: ["Pussy", null], F5: ["Mouth", "swallowed"] };
        // depth (2026-12-15): the Depth extras retire — their choice becomes the sentence's depth grade
        const depthGroups = await tx.intensityActionExtraGroup.findMany({ where: { name: { startsWith: "Depth" } }, include: { options: true } });
        const DEPTH_OF: Record<string, string> = { normal: "significant", deep: "significant", "very deep": "maxed out" };
        const depthOf = new Map(depthGroups.flatMap((g) => g.options.map((o) => [o.id, g.name === "Depth · mouth" && o.name === "deep" ? "maxed out" : (DEPTH_OF[o.name] ?? "significant")] as const)));
        // fecal: the Substance extra of "lets go" (the modifier "Means · Fecal" retires)
        const substanceFecal = (await tx.intensityActionExtraOption.findFirst({ where: { name: "fecal", group: { name: "Substance", action: { name: "lets go" } } }, select: { id: true } }))?.id ?? null;
        const descriptionIds: { id: string; key: string; name: string; conv: string[]; open: string[]; women: string[]; dropped: string[]; droppedWomen: string[] }[] = [];

        for (const [key, pa] of groups) {
          const first = pa[0]!;
          const name = first.mediaItem?.filename ?? `${first.session.name} (no photo)`;
          const conv: string[] = [], open: string[] = [], dropped: string[] = [], droppedWomen: string[] = [];
          const sentences: SentenceIn[] = [];
          const persons = new Map<string, { aroused: boolean; visibleSigns: boolean; moodId: string | null; abuseStepId: string | null }>();
          const person = (w: string) => { let p = persons.get(w); if (!p) { p = { aroused: false, visibleSigns: false, moodId: null, abuseStepId: null }; persons.set(w, p); } return p; };
          let focus: { w: string; siteId: string } | null = null;
          const display = pa.find((a) => a.strand.name === "Showing herself") ?? first;
          const women = [...new Set(pa.flatMap((a) => a.participants.map((p) => p.contributionId)))];
          for (const w of women) { person(w); if (first.mediaItemId && visible.has(`${first.mediaItemId}|${w}`)) { person(w).aroused = true; person(w).visibleSigns = true; conv.push("Signs of Arousal → aroused + visible signs"); } }

          for (const a of pa) {
            const roleOf = new Map(a.participants.map((p) => [p.contributionId, p.role as Role]));
            const man = a.men[0]?.position ?? null;
            const opts = a.options.map((o) => optionName.get(o.optionId)).filter(Boolean) as { strand: string; modifier: string; option: string; points: number }[];
            // St4 and up is lust (→ its action + aroused); St1–St3 are closeness without it (Nähe)
            if (a.strand.name === "Stimulation" && a.step && !["St1", "St2", "St3"].includes(a.step.code)) { for (const p of a.participants) person(p.contributionId).aroused = true; conv.push("Stimulation → its action + aroused"); }
            if (a.abuseStepId) for (const p of a.participants) if (p.role !== "GIVES") person(p.contributionId).abuseStepId = a.abuseStepId;
            for (const o of opts) {
              if (o.modifier === "Mood" || o.modifier === "Experimenting" || o.modifier === "Seductive") {
                const m = moods.get(o.option.toLowerCase().replace("playfull", "playful"));
                if (m) for (const p of a.participants) person(p.contributionId).moodId = m;
                conv.push(`${o.modifier} ${o.option} → mood`);
              }
              if (o.modifier === "Anal focus") { const w = a.participants.find((p) => p.role !== "GIVES")?.contributionId; if (w) focus = { w, siteId: site("Anus") }; conv.push("Anal focus → focus Anus"); }
            }
            const lips = a.options.map((o) => lipsOption.get(o.optionId)).filter(Boolean) as string[];

            if (!a.contacts.length) {
              // fluids without sentences: a fluid arrow, where it lands is the step
              if ((a.strand.name === "Body function" || a.strand.name === "Finish") && a.step) {
                const fecal = opts.some((o) => o.option === "Fecal");
                const fluid = a.strand.name === "Finish" ? "cum" : fecal ? "expelled" : "urine";
                for (const p of a.participants) {
                  if (a.step.code === "K1") { sentences.push({ fromContributionId: p.contributionId, fromSiteId: site("Urethra"), fluid, toContributionId: p.contributionId, toSiteId: site("Urethra"), actionId: action("lets go") }); continue; }
                  const [to, result] = FLUID_PORT[a.step.code] ?? ["Trunk", null];
                  const verb = a.strand.name === "Finish" ? "ejaculates" : "lets go";
                  const substance = fecal ? substanceFecal : null;
                  sentences.push({
                    ...(man != null ? { fromManPosition: man, fromSiteId: site(a.strand.name === "Finish" ? "Penis" : "Penis") } : { fromSomeone: true }),
                    fluid, toContributionId: p.contributionId, toSiteId: site(to), actionId: action(verb), result, extraOptionIds: substance ? [substance] : [],
                  });
                }
                conv.push(`${a.strand.name} ${a.step.code} → a fluid arrow`);
                continue;
              }
              // a kiss between two women: mouth ↔ mouth (decided)
              const kissers = [...new Set(pa.filter((x) => x.strand.name === "Stimulation" && x.step?.code === "St2" && !x.contacts.length).flatMap((x) => x.participants.filter((p) => p.role === "BOTH").map((p) => p.contributionId)))];
              if (a.strand.name === "Stimulation" && a.step?.code === "St2" && kissers.length === 2) {
                if (sentences.some((x) => x.actionId === action("kiss") && x.fromSiteId === site("Mouth") && x.toSiteId === site("Mouth"))) continue;
                const [x, y] = kissers.map((contributionId) => ({ contributionId }));
                sentences.push({ fromContributionId: x!.contributionId, fromSiteId: site("Mouth"), toContributionId: y!.contributionId, toSiteId: site("Mouth"), actionId: action("kiss") });
                conv.push("St2 between two women → mouth ↔ mouth kiss");
                continue;
              }
              dropped.push(`${a.strand.name} ${a.step?.code ?? ""}: no sentences`.replace("  ", " "));
              droppedWomen.push(...a.participants.map((p) => p.contributionId));
              continue;
            }

            const actSentences: SentenceIn[] = [];
            for (const c of a.contacts) {
              const bodyKey = c.object?.kind === "BODY" ? c.object.name.toLowerCase() : null;
              let fromSite: string | null = null, size: string | null = null, objectId: string | null = c.objectId;
              if (bodyKey && BODY_PORT[bodyKey]) { [fromSite, size] = BODY_PORT[bodyKey]!; objectId = null; }
              else if (c.instrument && INSTRUMENT_PORT[c.instrument.toLowerCase()]) fromSite = INSTRUMENT_PORT[c.instrument.toLowerCase()]!;
              else if (c.objectId) fromSite = "Hand"; // an object is held
              if (fromSite === "Mouth" && c.actorManPosition != null) fromSite = "His mouth";
              const s: SentenceIn = {
                fromContributionId: c.actorContributionId, fromManPosition: c.actorManPosition, fromSiteId: fromSite ? site(fromSite) : null, objectId, size,
                toContributionId: c.targetContributionId, toManPosition: c.targetManPosition, toSiteId: c.siteId, actionId: c.actionId,
                extraOptionIds: [...c.extraOptionIds], manners: [],
              };
              // the grade of the act on its sentences
              if (a.step && (a.strand.name === "Showing herself" && c.action.name === "show" || a.strand.name === "Openings" && c.action.name === "insert" || a.strand.name === "On the body")) s.gradeStepId = a.step.id;
              if (c.action.name === "show" && c.site.name === "Pussy" && lips.length) { s.extraOptionIds = [...s.extraOptionIds!, ...lips]; conv.push("Lips… → port extra"); }
              // his penis in her mouth: who leads (blowjob / facefuck)
              if (c.action.name === "insert" && c.site.name === "Mouth" && fromSite === "Penis" && c.targetContributionId) {
                const sheLeads = a.strand.name === "Oral" && roleOf.get(c.targetContributionId) === "GIVES";
                s.leads = sheLeads ? "TARGET" : "SOURCE";
                conv.push(sheLeads ? "penis in her mouth, she leads" : "penis in her mouth, he leads");
              }
              actSentences.push(s);
            }
            // an act its own sentences contradict (Oral with only show sentences …) is dropped — Stimulation becomes its action
            if (a.strand.name !== "Stimulation") {
              const derives = new Set(actSentences.flatMap((x) => {
                const r = strandOf(cat, {
                  id: "", from: x.fromContributionId ? { w: x.fromContributionId } : x.fromManPosition != null ? { m: x.fromManPosition } : null, fromSiteId: x.fromSiteId ?? null,
                  objectId: x.objectId ?? null, size: x.size ?? null, fluid: x.fluid ?? null, to: x.toContributionId ? { w: x.toContributionId } : { m: x.toManPosition ?? 0 },
                  toSiteId: x.toSiteId, actionId: x.actionId, leads: x.leads ?? null, depth: null, manners: x.manners ?? [], result: x.result ?? null,
                  gradeStepId: x.gradeStepId ?? null, extraOptionIds: x.extraOptionIds ?? [], sits: false,
                });
                return "strand" in r ? [r.strand] : [];
              }));
              if (!derives.has(a.strand.name)) {
                dropped.push(`${a.strand.name} ${a.step?.code ?? ""}: its sentences derive ${[...derives].join(", ") || "nothing"}`.replace("  ", " "));
                droppedWomen.push(...a.participants.map((p) => p.contributionId));
                continue;
              }
            }
            for (const s of actSentences) {
              const d = (s.extraOptionIds ?? []).find((id) => depthOf.has(id));
              if (d) { s.depth = depthOf.get(d)!; s.extraOptionIds = s.extraOptionIds!.filter((id) => !depthOf.has(id)); conv.push(`Depth → ${s.depth}`); }
              const k = JSON.stringify([s.fromContributionId, s.fromManPosition, s.fromSiteId, s.toContributionId, s.toManPosition, s.toSiteId, s.actionId, s.objectId, s.size]);
              const dup = sentences.find((x) => JSON.stringify([x.fromContributionId, x.fromManPosition, x.fromSiteId, x.toContributionId, x.toManPosition, x.toSiteId, x.actionId, x.objectId, x.size]) === k);
              if (dup) { if (s.gradeStepId && !dup.gradeStepId) dup.gradeStepId = s.gradeStepId; dup.extraOptionIds = [...new Set([...(dup.extraOptionIds ?? []), ...(s.extraOptionIds ?? [])])]; continue; }
              sentences.push(s);
            }
            // a man present while every sentence of hers is herself and she receives → he watches
            for (const p of a.participants) {
              const mine = a.contacts.filter((c) => c.targetContributionId === p.contributionId || c.actorContributionId === p.contributionId);
              if (p.role === "RECEIVES" && a.men.length && mine.length && mine.every((c) => c.actorContributionId === p.contributionId && c.targetContributionId === p.contributionId)) {
                for (const m of a.men) sentences.push({ fromManPosition: m.position, toContributionId: p.contributionId, toSiteId: site("Trunk"), actionId: action("watches") });
                conv.push("a man present, she receives → he watches");
              }
            }
          }

          // the description: of the photo, or of Szene 1 (session-level acts)
          let sceneId: string | null = null;
          if (!first.mediaItemId) {
            const scene = await tx.sessionScene.upsert({ where: { sessionId_number: { sessionId: first.sessionId, number: 1 } }, create: { sessionId: first.sessionId, number: 1 }, update: {} });
            sceneId = scene.id;
          }
          const d = await tx.photoDescription.create({
            data: {
              sessionId: first.sessionId, mediaItemId: first.mediaItemId, sceneId,
              focusContributionId: focus?.w ?? null, focusSiteId: focus?.siteId ?? null,
              exposure: display.exposure, details: display.details, exposureChecked: pa.every((a) => a.exposureChecked),
              // the template moved from the act's preset (S5 clean-up: the link points at DescriptionTemplate)
              templateId: await (async () => { const presetId = pa.find((a) => a.presetId)?.presetId; return presetId ? ((await tx.descriptionTemplate.findUnique({ where: { presetId }, select: { id: true } }))?.id ?? null) : null; })(),
              anchors: pa.filter((a) => a.isAnchor).map((a) => `${a.strand.name} · ${a.step?.code ?? ""}`.trim()),
              persons: { create: [...persons].map(([w, p]) => ({ contributionId: w, ...p })) },
              sentences: { create: sentences.map((s, i) => ({ ...s, sortOrder: i })) },
            },
          });
          if (new Set(pa.map((a) => `${a.exposure}|${a.details}`)).size > 1) conv.push("acts with different presentations — the Display act's taken");
          descriptionIds.push({ id: d.id, key, name, conv: [...new Set(conv)], open, women, dropped, droppedWomen: [...new Set(droppedWomen)] });
        }

        // the retired Depth extras go (their choices are depths now; old sentences went with their acts)
        if (depthGroups.length) { await tx.intensityActionExtraGroup.deleteMany({ where: { id: { in: depthGroups.map((g) => g.id) } } }); catalogueNotes.push(`retired ${depthGroups.map((g) => g.name).join(", ")} (→ depth grades)`); }

        // ── derive and write the cache, value, compare ──
        const notesOf = new Map<string, string[]>();
        for (const d of descriptionIds) notesOf.set(d.id, (await writeDescriptionCacheInTx(tx, d.id, cat)).notes);
        const after = await valuesOf();
        // S3_DEBUG=<filename part>: the derived acts' value parts of those photos
        if (process.env.S3_DEBUG) for (const d of descriptionIds.filter((x) => x.name.includes(process.env.S3_DEBUG!))) {
          const row = await tx.photoDescription.findUniqueOrThrow({ where: { id: d.id }, select: { sessionId: true, focusContributionId: true, focusSiteId: true, acts: { select: { id: true, focusSiteId: true, focusContributionId: true } } } });
          console.log("DEBUG", d.name, JSON.stringify(row));
          const { deriveDescription } = await import("../src/lib/services/scene-description-service");
          const dd = await deriveDescription(d.id, tx);
          console.log("DEBUG sentences", JSON.stringify(dd.resolved.sentences.map((x) => [x.from, x.to, x.toSiteId, x.actionId])), "focus", JSON.stringify(dd.resolved.focus));
          console.log("DEBUG acts", JSON.stringify(dd.acts.map((x) => [x.strand, x.stepCode, x.focus, x.sentences.length])));
          for (const rows of (await getSphereValues([row.sessionId], tx)).values()) for (const r of rows) for (const a of r.acts) if (row.acts.some((x) => x.id === a.photoActId)) console.log("DEBUG", a.value, a.parts.join(" | "));
        }
        const fmt = (v: number) => String(Math.round(v * 10) / 10);
        const describe = (xs: { value: number; act: string }[] | undefined) => (xs ?? []).map((x) => `${x.act} ${fmt(x.value)}`).sort().join(" + ") || "—";
        const peak = (xs: { value: number }[] | undefined) => (xs?.length ? Math.max(...xs.map((x) => x.value)) : null);
        report = [];
        for (const d of descriptionIds) {
          for (const w of d.women) {
            const b = before.get(`${d.key}|${w}`), a = after.get(`${d.key}|${w}`);
            const pb = peak(b), pa = peak(a);
            // the same strands and steps (a duplicate act merged counts once) and the same peak
            const set = (xs: { act: string }[] | undefined) => [...new Set((xs ?? []).map((x) => x.act))].sort().join(" + ");
            const sameActs = describe(b) === describe(a) || (set(b) === set(a) && pb === pa);
            const why = [...d.conv, ...d.open, ...(d.droppedWomen.includes(w) ? d.dropped.map((x) => `dropped — ${x}`) : []), ...(notesOf.get(d.id) ?? [])];
            const kind: Kind = d.open.length ? "open" : d.droppedWomen.includes(w) ? "dropped" : sameActs ? "identical" : d.conv.length && pa != null && pb != null && pa >= pb ? "intended" : "open";
            const accepted = kind === "open" && !d.open.length ? ACCEPTED[d.name] : undefined;
            if (accepted) { report.push({ kind: "intended", photo: d.name, woman: w.slice(-6), before: describe(b), after: describe(a), why: [...new Set([...why, accepted])] }); continue; }
            if (kind === "open" && !d.open.length) why.push(pa == null ? "she is in no derived act" : `value ${pb == null ? "—" : fmt(pb)} → ${fmt(pa)}`);
            report.push({ kind, photo: d.name, woman: w.slice(-6), before: describe(b), after: describe(a), why: [...new Set(why)] });
          }
        }
        // the photos whose acts were dropped: tagged "to-re-rate" (S4, decided 2026-12-14) — saving a description takes it off
        const reRate = [...new Set(descriptionIds.filter((d) => d.dropped.length && !d.key.startsWith("session:")).map((d) => d.key))];
        if (reRate.length) {
          const { ensureReRateTag } = await import("../src/lib/services/re-rate-tag-service");
          const tagId = await ensureReRateTag(tx);
          await tx.mediaItemTag.createMany({ data: reRate.map((mediaItemId) => ({ mediaItemId, tagDefinitionId: tagId })), skipDuplicates: true });
          catalogueNotes.push(`tagged ${reRate.length} photos "to-re-rate" (group Rating)`);
        }
        const open = report.filter((r) => r.kind === "open").length;
        if (!apply || (open && !allowOpen)) throw new DryRun();
      }, { timeout: 3_600_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    const open = report.filter((r) => r.kind === "open").length;
    const applied = apply && (!open || allowOpen);
    if (applied) await recomputeSphereValues();

    const count = (k: Kind) => report.filter((r) => r.kind === k).length;
    say(`# Scene description migration — ${TENANT} — ${applied ? "APPLIED" : "dry run (rolled back, nothing changed)"}`);
    say();
    say(`${report.length} women on photos: **${count("identical")} identical · ${count("intended")} intended · ${count("dropped")} dropped (to re-rate) · ${count("open")} open**`);
    say();
    if (catalogueNotes.length) { say("## Switch-day catalogue"); say(); for (const n of catalogueNotes) say(`- ${n}`); say(); }
    for (const k of ["open", "dropped", "intended", "identical"] as const) {
      const rows = report.filter((r) => r.kind === k);
      if (!rows.length) continue;
      say(`## ${k} (${rows.length})`);
      say();
      if (k === "identical") { say(`(${rows.length} rows — not listed)`); say(); continue; }
      say("| photo | woman | before | after | why |");
      say("|---|---|---|---|---|");
      for (const r of rows) say(`| ${r.photo} | ${r.woman} | ${r.before} | ${r.after} | ${r.why.join("; ")} |`);
      say();
    }
    if (apply && !applied) say(`Not applied: ${open} open — settle them first (or --allow-open).`);
    const text = lines.join("\n");
    if (OUT) writeFileSync(OUT, text);
    console.log(OUT ? `${text.split("\n").slice(0, 8).join("\n")}\n… full report: ${OUT}` : text);
  };

  if (TENANT === "default") await run();
  else await runWithTenant(TENANT, run);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.stack ?? e.message : e);
  process.exit(1);
});
