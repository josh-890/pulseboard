import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { DETAILS_UNSAID, DISPLAY_MATRIX, EXPOSURE_CLEAR, parseMatrix, scaledMatrix } from "@/lib/intensity-presentation";
import { getIntensityMax } from "@/lib/services/intensity-catalog-service";
import { tickValuesSql } from "@/lib/services/tag-predicates";

// Presentation (2026-12-04, intensity round 4) — the catalogue and the marks
// taken over: the ladders get their Exposure × Details matrix and anchors,
// Display / Hand / Body limit a Region group (the Anal actlet becomes Anus, with
// Both and Delta at the same points), Framing marks become Details sizes, Pose
// marks a provisional Exposure grade (unchecked) and their tags on the photo;
// then the Pose and Framing groups go. Run by scripts/intensity-presentation.ts,
// tested on fixtures. Idempotent: a ladder or act with anchors / a matrix keeps them.

type Tx = Prisma.TransactionClient | PrismaClient;

const OPENING = [
  "Act in frame, the opening partly covered (hand, angle, shadow)",
  "Opening free, towards the camera",
  "Opening presented to the camera, the centre",
  "Everything aimed at the opening, nothing covered",
];
const ACTION = [
  "Implied — recognisable, the decisive part covered",
  "Visible — the act can be seen",
  "Explicit — contact, penetration or result clearly in frame, the centre",
  "Everything aimed at the act, nothing covered",
];
const DISPLAY = [
  "Partly exposed — at the edge, partly covered (shadow, hair, fabric)",
  "Free in view",
  "Pushed forward, made the centre",
  "Everything aimed at it, nothing held back",
];

/** The ladders with presentation: start weight on the Display matrix, the anchors, whether a Region group comes */
export type LadderConfig = { weight: number; anchors: string[]; region: boolean; breasts?: boolean };
export const PRESENTATION_LADDERS: Record<string, LadderConfig> = {
  Display: { weight: 1, anchors: DISPLAY, region: true, breasts: true },
  Hand: { weight: 1, anchors: OPENING, region: true },
  "Body limit": { weight: 1, anchors: OPENING, region: true },
  Stimulation: { weight: 0.5, anchors: ACTION, region: false },
  "Partner sex": { weight: 0.5, anchors: ACTION, region: false },
  Disgust: { weight: 0.5, anchors: ACTION, region: false },
  Finish: { weight: 0.5, anchors: ACTION, region: false },
};

/** Acts with anchors of their own (the Display steps), by name */
export const ACT_ANCHORS: Record<string, string[]> = {
  "Crotch Shot": [
    "Crotch incidentally in frame, fabric loose",
    "Crotch free in view, fabric close",
    "Crotch pushed forward, the fabric traces the form",
    "Everything aimed at the crotch, the fabric hides hardly anything",
  ],
  Visible: [
    "Only incidentally recognisable — at the edge, partly covered (shadow, hair, a fabric edge)",
    "Uncovered in frame, but not the subject",
    "Conspicuous and free, without her presenting it",
    "Fully exposed though she does not present it — angle or situation deliver everything",
  ],
  Showing: [
    "Turned towards the camera, but partly covered or softened",
    "Free and towards the camera",
    "Pushed forward, made the centre",
    "Everything aimed at the feature, nothing held back",
  ],
  Exhibiting: [
    "Engagement visible, but little revealed (teasing)",
    "Freely presented, with visible engagement",
    "Offensively presented, the feature the centre",
    "Uninhibited — everything aimed at the greatest possible display",
  ],
};

/** Breasts as a region (2026-12-04): she presents them — below the Pussy boundary */
export const BREASTS_POINTS = -1;

/** No Region on these (the clothed crotch) */
const NO_REGION = new Set(["Crotch Shot"]);
/** The Composer tag every Pose mark leaves on its photo, for the person (the Pose actlets carried none) */
const POSE_TAG = "spread-legs";

/**
 * A Pose actlet's provisional Exposure grade, value-neutral (user, 2026-12-04): the
 * grade whose M-column cell in the act's matrix is nearest its old points — so the
 * value stays until the photo is looked at; on a tie the lower grade.
 */
export function neutralGrade(matrix: number[][], oldPoints: number): number {
  let best = EXPOSURE_CLEAR;
  for (let e = 0; e < matrix.length; e++) {
    const d = Math.abs((matrix[e]?.[DETAILS_UNSAID] ?? 0) - oldPoints);
    const had = Math.abs((matrix[best]?.[DETAILS_UNSAID] ?? 0) - oldPoints);
    if (d < had || (d === had && e < best)) best = e;
  }
  return best;
}
/** Framing actlet → Details size */
const FRAMING_SIZE: Record<string, number> = { "Close-up": 5, Macro: 6 };

export type PresentationReport = {
  ladders: string[];
  acts: string[];
  regions: string[];
  details: number;
  exposure: number;
  tags: number;
  loose: string[];
  groupsDropped: number;
  changes: string[];
};

export async function migratePresentation(
  tx: Tx,
  /** The ladders by name (tests pass their own) */
  config: Record<string, LadderConfig> = PRESENTATION_LADDERS,
): Promise<PresentationReport> {
  const r: PresentationReport = { ladders: [], acts: [], regions: [], details: 0, exposure: 0, tags: 0, loose: [], groupsDropped: 0, changes: [] };
  const max = await getIntensityMax();
  const valuesNow = async () =>
    new Map((await tx.$queryRaw<{ contributionActId: string; value: number }[]>(tickValuesSql(max))).map((x) => [x.contributionActId, Number(x.value)]));
  const before = await valuesNow();

  // 1. Ladders: matrix + anchors where none yet
  const ladders = await tx.intensityLadder.findMany({ select: { id: true, name: true, presentationMatrix: true, exposureAnchors: true } });
  for (const l of ladders) {
    const conf = config[l.name];
    if (!conf) continue;
    await tx.intensityLadder.update({
      where: { id: l.id },
      data: {
        presentation: true,
        ...(l.presentationMatrix === null ? { presentationMatrix: scaledMatrix(DISPLAY_MATRIX, conf.weight) } : {}),
        ...(l.exposureAnchors === null ? { exposureAnchors: conf.anchors } : {}),
      },
    });
    r.ladders.push(`${l.name} ×${conf.weight}${l.presentationMatrix === null ? "" : " (matrix kept)"}`);
  }

  // 2. Acts with anchors of their own
  const acts = await tx.intensityAct.findMany({
    select: { id: true, name: true, exposureAnchors: true, scenario: { select: { name: true } }, ladder: { select: { name: true } } },
  });
  for (const a of acts) {
    const anchors = ACT_ANCHORS[a.name];
    if (!anchors || !a.ladder || !config[a.ladder.name] || a.exposureAnchors !== null) continue;
    await tx.intensityAct.update({ where: { id: a.id }, data: { exposureAnchors: anchors } });
    r.acts.push(`${a.scenario.name} · ${a.name}`);
  }

  // 3. Region on the region ladders (2026-12-04): checkboxes, the highest counts — Breasts (Display only),
  //    Pussy ±0, Anus at the old Anal points, Delta (Pussy and Anus as one view) at the same; Both → Pussy + Anus
  for (const a of acts) {
    const conf = a.ladder ? config[a.ladder.name] : undefined;
    if (!conf?.region || NO_REGION.has(a.name)) continue;
    const { points, anal, both, fromBoth } = await ensureRegionGroup(tx, a.id, { breasts: !!conf.breasts });
    r.regions.push(
      `${a.scenario.name} · ${a.name} — ${conf.breasts ? `Breasts ${BREASTS_POINTS} / ` : ""}Pussy ±0 / Anus / Delta ${points >= 0 ? "+" : ""}${points}${anal ? " (from Anal)" : ""}${both ? ` · Both → Pussy + Anus on ${fromBoth} photo(s)` : ""}`,
    );
  }

  // 4. Framing marks → Details; Pose marks → Exposure (unchecked) + their tags on the photo
  const ours = acts.filter((a) => a.ladder && config[a.ladder.name]).map((a) => a.id);
  const dropGroups = await tx.intensityActletGroup.findMany({ where: { name: { in: ["Pose", "Framing"] }, actId: { in: ours } }, select: { id: true, name: true } });
  const marks = await tx.contributionActMediaActlet.findMany({
    where: { actlet: { groupId: { in: dropGroups.map((g) => g.id) } } },
    select: {
      contributionActId: true,
      mediaItemId: true,
      actlet: {
        select: {
          name: true,
          points: true,
          group: { select: { name: true } },
          tags: { select: { tagDefinitionId: true } },
          act: { select: { ladder: { select: { presentationMatrix: true } } } },
        },
      },
      evidence: { select: { exposure: true, details: true, contributionAct: { select: { contribution: { select: { personId: true } } } } } },
    },
  });
  const poseTag = await tx.tagDefinition.findFirst({ where: { slug: POSE_TAG }, select: { id: true } });
  if (!poseTag && marks.some((m) => m.actlet.group?.name === "Pose")) r.loose.push(`(no tag "${POSE_TAG}" — Pose marks leave no tag)`);
  for (const m of marks) {
    const where = { contributionActId_mediaItemId: { contributionActId: m.contributionActId, mediaItemId: m.mediaItemId } };
    if (m.actlet.group?.name === "Framing" && FRAMING_SIZE[m.actlet.name] !== undefined) {
      const size = Math.max(FRAMING_SIZE[m.actlet.name]!, m.evidence.details ?? -1);
      await tx.contributionActMedia.update({ where, data: { details: size } });
      r.details++;
    }
    const matrix = parseMatrix(m.actlet.act.ladder?.presentationMatrix);
    if (m.actlet.group?.name === "Pose" && matrix) {
      const grade = Math.max(neutralGrade(matrix, m.actlet.points), m.evidence.exposure ?? -1);
      await tx.contributionActMedia.update({ where, data: { exposure: grade, exposureChecked: false } });
      r.exposure++;
      const personId = m.evidence.contributionAct.contribution.personId;
      const tagIds = [...new Set([...m.actlet.tags.map((t) => t.tagDefinitionId), ...(poseTag ? [poseTag.id] : [])])];
      if (tagIds.length) {
        await tx.mediaItemTag.createMany({ data: tagIds.map((tagDefinitionId) => ({ mediaItemId: m.mediaItemId, tagDefinitionId, source: "MANUAL" as const })), skipDuplicates: true });
        await tx.mediaItemTagPerson.createMany({ data: tagIds.map((tagDefinitionId) => ({ mediaItemId: m.mediaItemId, tagDefinitionId, personId })), skipDuplicates: true });
        r.tags += tagIds.length;
      }
    }
  }

  // Ticked without a photo: nothing to carry the presentation — listed, they go with the groups
  const markedPairs = new Set(
    (
      await tx.contributionActMediaActlet.findMany({
        where: { actlet: { groupId: { in: dropGroups.map((g) => g.id) } } },
        select: { contributionActId: true, actletId: true },
      })
    ).map((x) => `${x.contributionActId}:${x.actletId}`),
  );
  const ticks = await tx.contributionActActlet.findMany({
    where: { actlet: { groupId: { in: dropGroups.map((g) => g.id) } } },
    select: {
      contributionActId: true,
      actletId: true,
      actlet: { select: { name: true, act: { select: { name: true } } } },
      contributionAct: { select: { contribution: { select: { session: { select: { name: true } }, person: { select: { icgId: true, aliases: { where: { isCommon: true }, take: 1, select: { name: true } } } } } } } },
    },
  });
  for (const x of ticks.filter((t) => !markedPairs.has(`${t.contributionActId}:${t.actletId}`))) {
    const c = x.contributionAct.contribution;
    r.loose.push(`${c.session.name} · ${c.person.aliases[0]?.name ?? "?"} (${c.person.icgId}) · ${x.actlet.act.name} · ${x.actlet.name}`);
  }

  // 5. The Pose and Framing groups go, with their actlets, ticks and marks
  await tx.intensityActlet.deleteMany({ where: { groupId: { in: dropGroups.map((g) => g.id) } } });
  await tx.intensityActletGroup.deleteMany({ where: { id: { in: dropGroups.map((g) => g.id) } } });
  r.groupsDropped = dropGroups.length;

  // 6. What changed in value
  const after = await valuesNow();
  const changed = [...after].filter(([id, v]) => before.has(id) && before.get(id) !== v);
  if (changed.length) {
    const rows = await tx.contributionAct.findMany({
      where: { id: { in: changed.map(([id]) => id) } },
      select: {
        id: true,
        act: { select: { name: true } },
        contribution: { select: { session: { select: { name: true } }, person: { select: { icgId: true, aliases: { where: { isCommon: true }, take: 1, select: { name: true } } } } } },
      },
    });
    for (const x of rows) {
      const c = x.contribution;
      r.changes.push(`${c.session.name} · ${c.person.aliases[0]?.name ?? "?"} (${c.person.icgId}) · ${x.act.name}: ${before.get(x.id)} → ${after.get(x.id)}`);
    }
    r.changes.sort();
  }
  return r;
}

/**
 * The Region group of an act (2026-12-04; extracted 2026-12-05 for round 5): checkboxes, the highest counts —
 * Breasts (Display only), Pussy ±0, Anus at the old Anal points (else `points`), Delta at the same; an old Both
 * becomes Pussy + Anus on its photos. Idempotent.
 */
export async function ensureRegionGroup(tx: Tx, actId: string, opts: { breasts: boolean; points?: number }) {
  const found = await tx.intensityActletGroup.findFirst({ where: { actId, name: "Region" }, select: { id: true, isRegion: true } });
  const group = found ?? (await tx.intensityActletGroup.create({ data: { actId, name: "Region", sortOrder: -1, isRegion: true }, select: { id: true, isRegion: true } }));
  if (!group.isRegion) await tx.intensityActletGroup.update({ where: { id: group.id }, data: { isRegion: true } });
  const named = async (name: string) => tx.intensityActlet.findFirst({ where: { actId, name }, select: { id: true, points: true } });
  const anal = await named("Anal");
  let anus = await named("Anus");
  const points = anal?.points ?? anus?.points ?? opts.points ?? 0;
  if (anal && !anus) {
    await tx.intensityActlet.update({ where: { id: anal.id }, data: { name: "Anus", groupId: group.id, sortOrder: 2 } });
    anus = { id: anal.id, points };
  }
  const ensure = async (name: string, pts: number, sortOrder: number) => {
    const had = await named(name);
    if (had) {
      await tx.intensityActlet.update({ where: { id: had.id }, data: { groupId: group.id, sortOrder } });
      return had;
    }
    return tx.intensityActlet.create({ data: { actId, name, points: pts, groupId: group.id, sortOrder }, select: { id: true, points: true } });
  };
  if (opts.breasts) await ensure("Breasts", BREASTS_POINTS, 0);
  const pussy = await ensure("Pussy", 0, 1);
  anus = await ensure("Anus", points, 2);
  await ensure("Delta", points, 3);
  // Both was a combination, not a region: its ticks and marks become Pussy + Anus
  const both = await named("Both");
  let fromBoth = 0;
  if (both) {
    const ticks = await tx.contributionActActlet.findMany({ where: { actletId: both.id }, select: { contributionActId: true } });
    const marksBoth = await tx.contributionActMediaActlet.findMany({ where: { actletId: both.id }, select: { contributionActId: true, mediaItemId: true } });
    for (const id of [pussy.id, anus.id]) {
      await tx.contributionActActlet.createMany({ data: ticks.map((t) => ({ ...t, actletId: id })), skipDuplicates: true });
      await tx.contributionActMediaActlet.createMany({ data: marksBoth.map((m) => ({ ...m, actletId: id })), skipDuplicates: true });
    }
    fromBoth = marksBoth.length;
    await tx.intensityActlet.delete({ where: { id: both.id } });
  }
  return { points, anal, both, fromBoth };
}
