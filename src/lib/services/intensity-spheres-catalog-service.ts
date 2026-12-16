import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { getContactUsage, type ContactUsage, type RuleKind } from "@/lib/services/intensity-contacts-editor-service";
import { parsePresetPayload, type Opening, type PortSide, type PresetPayload, type Sphere } from "@/lib/intensity-spheres";
import { parseConditions, type ModifierCondition } from "@/lib/modifier-conditions";
import { CONNECTION_BONUS_KEY, parseConnectionBonus, parseSiteActionMatrix, type ConnectionBonus, type SiteActionMatrix } from "@/lib/contact-value";
import { getObjectTitleExamples } from "@/lib/services/intensity-object-example-service";
import { OBJECT_SCALE_KEY, parseObjectScale, type ObjectKind, type ObjectScale } from "@/lib/intensity-objects";

// The catalogue of the intensity spheres (ADR-0036 round 6): strands with their steps, modifiers and options,
// the fillings, the presets and the boundaries per sphere — what the rating card and the editor read.

export type SpheresStep = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  sortOrder: number;
  valueSelf: number | null;
  valueReceives: number | null;
  valueGives: number | null;
  manBonus: number;
  bothAllowed: boolean;
  needsOthers: boolean;
  /** The anal premium at this step; null = none (2026-12-09) */
  anusPoints: number | null;
  /** The step already is the size: no load for what fills an opening */
  includesSize: boolean;
  /** On an abuse step: added on top of the act (2026-12-10) */
  frameSurcharge: number;
  boundaryId: string | null;
  boundary: { value: number; title: string } | null;
};
export type SpheresOption = {
  id: string;
  name: string;
  points: number;
  pointsGiver: number | null;
  pointsReceiver: number | null;
  pointsGiverMan: number | null;
  needsMen: boolean;
  isDefault: boolean;
  hint: string | null;
};
export type SpheresModifier = {
  id: string;
  name: string;
  hint: string | null;
  kind: "TOGGLE" | "ONE" | "MULTI";
  load: boolean;
  giverOnly: boolean;
  perPerson: boolean;
  /** The steps it applies on; empty = all (2026-12-08) */
  stepIds: string[];
  /** When it is offered — all must hold */
  conditions: ModifierCondition[];
  required: boolean;
  isTbd: boolean;
  options: SpheresOption[];
};
export type SpheresStrand = {
  id: string;
  sphere: Sphere;
  name: string;
  hint: string | null;
  kind: "STEPS" | "OPENINGS" | "PLACES";
  matrix: number[][] | null;
  /** The pair an act that names none gets (Clear × M until chosen) */
  matrixDefault: { exposure: number; details: number };
  /** What each Exposure grade means here — four texts */
  exposureAnchors: string[] | null;
  limits: { minWomen: number | null; maxWomen: number | null; minMen: number | null; minOthers: number | null };
  steps: SpheresStep[];
  modifiers: SpheresModifier[];
  /** The means is a catalogue object */
  objectPicker: boolean;
  /** A filled anus (Penetration); null = the default 1.5 */
  anusPoints: number | null;
  /** The strand reads contacts — who · action · where · with what (2026-12-09) */
  usesContacts: boolean;
};
export type SpheresObject = {
  id: string;
  name: string;
  aliases: string[];
  kind: ObjectKind;
  groupId: string | null;
  diameterCm: number;
  lengthCm: number | null;
  form: number;
  texture: number;
  weird: number;
  openings: Opening[];
  isGeneric: boolean;
  hint: string | null;
  sortOrder: number;
  /** How often it is used (acts and fillings) — the picker puts the most used first */
  uses: number;
  /** Its first example (2026-12-08): the picture in the catalogue */
  picture: { url: string; crop: { x: number; y: number; w: number; h: number } } | null;
};
export type SpheresObjectGroup = { id: string; name: string; sortOrder: number; parentId: string | null };
export type SpheresPreset = {
  id: string;
  name: string;
  aliases: string[];
  /** What it means, in words (2026-12-10) */
  description: string | null;
  strandId: string;
  stepId: string | null;
  payload: PresetPayload;
  limits: { minMen: number | null; minWomen: number | null; exactWomen: number | null; minOthers: number | null; maxOthers: number | null };
};
/** The contact model's catalogue (2026-12-09): sites, actions, which action a site takes, the actions' extras */
export type ContactSite = {
  id: string; name: string; owner: "WOMAN" | "MAN" | "BOTH"; opening: Opening | null; area: string; description: string | null;
  /** The scene-description port (S1, 2026-12-14) */
  closeness: "NONE" | "INTIMATE" | "GENITAL"; depthReach: string[]; fluids: string[];
  /** The points of each depth grade (order of depthReach) and what "maxed out" means here (2026-12-15) */
  depthPoints: number[]; depthAnchor: string | null;
  /** Its side on the person's block in the node view (S6, 2026-12-16) */
  side: PortSide;
  /** Its value as the photo's focus (S2c); null = "?" */
  focusPoints: number | null;
};
/** A sentence name (S4b, 2026-12-15) */
export type ContactSentenceName = {
  id: string; name: string; aliases: string[]; actionId: string; fromSiteIds: string[]; sizes: string[]; object: string | null; toSiteIds: string[];
  leads: "SOURCE" | "TARGET" | "BOTH" | null; otherPerson: boolean | null; depth: string | null; gradeStepIds: string[]; description: string | null;
};
/** A pose name (2026-12-15): the tags it asks for (one of within a tag group, all groups) */
export type ContactPose = { id: string; name: string; aliases: string[]; tagIds: string[]; description: string | null };
/** A tag a pose can ask for — the posture groups */
export type ContactPoseTag = { id: string; name: string; groupId: string; groupName: string };
/** A played role pair (S2a, 2026-12-14): two named sides, one may lead; value 0 */
export type ContactPlayedRole = { id: string; sideA: string; sideB: string; leads: "A" | "B" | null; description: string | null; used: number };
/** A mood (S2c, 2026-12-14): a frame per woman, with what it adds per strand */
/** A person mark (2026-12-15): rows on a strand or a port, points by role (null = 0) */
export type ContactMark = { id: string; name: string; description: string | null; bringsAbuseStepId: string | null; rows: { id: string; strandId: string | null; siteId: string | null; pointsSelf: number | null; pointsReceives: number | null; pointsGives: number | null }[] };
export type ContactMood = { id: string; name: string; description: string | null; points: { strandId: string; points: number | null; stepIds: string[] }[] };
/** An action family (S1, 2026-12-14) and the rule the code derives by */
export type ContactFamily = { id: string; name: string; description: string | null; rule: RuleKind; details: string[] };
export type ContactAction = {
  id: string; name: string; description: string | null; fills: boolean; instruments: string[]; familyId: string | null; manners: string[];
  /** told from the other side (S4b) */
  inverseOfId: string | null; inverseAtSiteIds: string[]; inverseDepth: string | null;
  /** the "+" details switched on / off against its family's (2026-12-15) */
  detailsOn: string[]; detailsOff: string[];
  /** the abuse frame it brings at least on the one it is done to (S5) */
  bringsAbuseStepId: string | null;
  extraGroups: { id: string; name: string; hint: string | null; siteIds: string[]; withWhat: string[]; stepIds: string[]; options: { id: string; name: string; hint: string | null; points: number; pointsGiver: number | null }[] }[];
};
export type ContactCatalogData = {
  sites: ContactSite[];
  actions: ContactAction[];
  siteActions: { siteId: string; actionId: string; points: number; pointsGiver: number | null; /** outer × inner labia (2026-12-16) */ matrix: SiteActionMatrix | null }[];
  /** What a port does as a means, with its sizes (S1) */
  means: { siteId: string; actionId: string; sizes: string[] }[];
  families: ContactFamily[];
  moods: ContactMood[];
  marks: ContactMark[];
  playedRoles: ContactPlayedRole[];
  sentenceNames: ContactSentenceName[];
  poses: ContactPose[];
  /** The tags of the posture groups (Posture, Posture detail, Orientation, Leg position, Facing) */
  poseTags: ContactPoseTag[];
  /** Descriptions a catalogue change derives differently (S2b) */
  staleDescriptions: number;
  bonus: ConnectionBonus;
  /** How many sentences on acts use each site, action, pair and extra option (the editor's delete guard) */
  use: ContactUsage;
};

export type SpheresCatalog = {
  strands: SpheresStrand[];
  fillings: { id: string; name: string; loadPoints: number }[];
  presets: SpheresPreset[];
  boundaries: { id: string; sphere: Sphere; value: number; title: string; description: string | null }[];
  objects: SpheresObject[];
  objectGroups: SpheresObjectGroup[];
  objectScale: ObjectScale;
  contacts: ContactCatalogData;
};

function asMatrix(raw: unknown): number[][] | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  return raw.every((r) => Array.isArray(r) && r.length === 7 && r.every((v) => typeof v === "number")) ? (raw as number[][]) : null;
}

/** The tag groups a pose reads (2026-12-15) */
export const POSE_TAG_GROUPS = ["Posture", "Posture detail", "Orientation", "Leg position", "Facing"] as const;

/** db: a transaction to read a catalogue changed inside it (dry runs, the simulation) */
export async function getSpheresCatalog(db: Prisma.TransactionClient | typeof prisma = prisma): Promise<SpheresCatalog> {
  const [strands, fillings, presets, boundaries, objects, objectGroups, scaleRow, pictures, sites, actions, siteActions, bonusRow, means, families, moods, playedRoles, staleDescriptions, sentenceNames, poses, poseTagRows, marks] = await Promise.all([
    db.intensityStrand.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        steps: { orderBy: { sortOrder: "asc" }, include: { boundary: { select: { value: true, title: true } } } },
        modifiers: { orderBy: { sortOrder: "asc" }, include: { options: { orderBy: { sortOrder: "asc" } } } },
      },
    }),
    db.intensityFilling.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, loadPoints: true } }),
    db.intensityPreset.findMany({ orderBy: { sortOrder: "asc" } }),
    db.intensitySphereBoundary.findMany({ orderBy: [{ sphere: "asc" }, { value: "asc" }], select: { id: true, sphere: true, value: true, title: true, description: true } }),
    db.intensityObject.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { acts: true, fills: true } } } }),
    db.intensityObjectGroup.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, sortOrder: true, parentId: true } }),
    db.setting.findUnique({ where: { key: OBJECT_SCALE_KEY } }),
    getObjectTitleExamples(),
    db.intensitySite.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, owner: true, opening: true, area: true, description: true, closeness: true, depthReach: true, fluids: true, focusPoints: true, depthPoints: true, depthAnchor: true, side: true } }),
    db.intensityAction.findMany({
      orderBy: { sortOrder: "asc" },
      include: { extraGroups: { orderBy: { sortOrder: "asc" }, include: { options: { orderBy: { sortOrder: "asc" }, select: { id: true, name: true, hint: true, points: true, pointsGiver: true } } } } },
    }),
    db.intensitySiteAction.findMany({ select: { siteId: true, actionId: true, points: true, pointsGiver: true, matrix: true } }),
    db.setting.findUnique({ where: { key: CONNECTION_BONUS_KEY } }),
    db.intensitySiteMeans.findMany({ select: { siteId: true, actionId: true, sizes: true } }),
    db.intensityActionFamily.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, description: true, rule: true, details: true } }),
    db.intensityMood.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, description: true, points: { select: { strandId: true, points: true, stepIds: true } } } }),
    db.intensityPlayedRole.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, sideA: true, sideB: true, leads: true, description: true, _count: { select: { scenes: true } } } }),
    db.photoDescription.count({ where: { stale: true } }),
    db.intensitySentenceName.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, aliases: true, actionId: true, fromSiteIds: true, sizes: true, object: true, toSiteIds: true, leads: true, otherPerson: true, depth: true, gradeStepIds: true, description: true } }),
    db.intensityPose.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, aliases: true, tagIds: true, description: true } }),
    db.tagDefinition.findMany({
      where: { group: { name: { in: [...POSE_TAG_GROUPS] } } },
      orderBy: [{ group: { sortOrder: "asc" } }, { sortOrder: "asc" }],
      select: { id: true, name: true, groupId: true, group: { select: { name: true } } },
    }),
    db.intensityMark.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true, description: true, bringsAbuseStepId: true, points: { orderBy: { sortOrder: "asc" }, select: { id: true, strandId: true, siteId: true, pointsSelf: true, pointsReceives: true, pointsGives: true } } },
    }),
  ]);
  return {
    strands: strands.map((s) => ({
      id: s.id,
      sphere: s.sphere,
      name: s.name,
      hint: s.hint,
      kind: s.kind,
      matrix: asMatrix(s.matrix),
      matrixDefault: { exposure: s.defaultExposure, details: s.defaultDetails },
      exposureAnchors: Array.isArray(s.exposureAnchors) && s.exposureAnchors.length === 4 ? (s.exposureAnchors as string[]) : null,
      limits: { minWomen: s.minWomen, maxWomen: s.maxWomen, minMen: s.minMen, minOthers: s.minOthers },
      steps: s.steps.map((t) => ({
        id: t.id,
        code: t.code,
        name: t.name,
        description: t.description,
        sortOrder: t.sortOrder,
        valueSelf: t.valueSelf,
        valueReceives: t.valueReceives,
        valueGives: t.valueGives,
        manBonus: t.manBonus,
        bothAllowed: t.bothAllowed,
        needsOthers: t.needsOthers,
        anusPoints: t.anusPoints,
        includesSize: t.includesSize,
        frameSurcharge: t.frameSurcharge,
        boundaryId: t.boundaryId,
        boundary: t.boundary,
      })),
      modifiers: s.modifiers.map((m) => ({
        id: m.id,
        name: m.name,
        hint: m.hint,
        kind: m.kind,
        load: m.load,
        giverOnly: m.giverOnly,
        perPerson: m.perPerson,
        stepIds: m.stepIds,
        conditions: parseConditions(m.conditions),
        required: m.required,
        isTbd: m.isTbd,
        options: m.options.map((o) => ({
          id: o.id,
          name: o.name,
          points: o.points,
          pointsGiver: o.pointsGiver,
          pointsReceiver: o.pointsReceiver,
          pointsGiverMan: o.pointsGiverMan,
          needsMen: o.needsMen,
          isDefault: o.isDefault,
          hint: o.hint,
        })),
      })),
      objectPicker: s.objectPicker,
      anusPoints: s.anusPoints,
      usesContacts: s.usesContacts,
    })),
    fillings,
    presets: presets.map((p) => ({
      id: p.id,
      name: p.name,
      aliases: p.aliases,
      description: p.description,
      strandId: p.strandId,
      stepId: p.stepId,
      payload: parsePresetPayload(p.payload),
      limits: { minMen: p.minMen, minWomen: p.minWomen, exactWomen: p.exactWomen, minOthers: p.minOthers, maxOthers: p.maxOthers },
    })),
    boundaries,
    objects: objects.map(({ _count, createdAt: _c, ...o }) => ({ ...o, uses: _count.acts + _count.fills, picture: pictures[o.id] ?? null })),
    objectGroups,
    objectScale: parseObjectScale(scaleRow?.value),
    contacts: {
      sites,
      actions: actions.map((a) => ({
        id: a.id, name: a.name, description: a.description, fills: a.fills, instruments: a.instruments, familyId: a.familyId, manners: a.manners,
        inverseOfId: a.inverseOfId, inverseAtSiteIds: a.inverseAtSiteIds, inverseDepth: a.inverseDepth, detailsOn: a.detailsOn, detailsOff: a.detailsOff, bringsAbuseStepId: a.bringsAbuseStepId,
        extraGroups: a.extraGroups.map((g) => ({ id: g.id, name: g.name, hint: g.hint, siteIds: g.siteIds, withWhat: g.withWhat, stepIds: g.stepIds, options: g.options })),
      })),
      siteActions: siteActions.map((x) => ({ ...x, matrix: parseSiteActionMatrix(x.matrix) })),
      means,
      families,
      moods,
      marks: marks.map(({ points, ...m }) => ({ ...m, rows: points })),
      playedRoles: playedRoles.map(({ _count, leads, ...r }) => ({ ...r, leads: leads === "A" || leads === "B" ? leads : null, used: _count.scenes })),
      staleDescriptions,
      sentenceNames,
      poses,
      poseTags: poseTagRows.map((t) => ({ id: t.id, name: t.name, groupId: t.groupId, groupName: t.group.name })),
      bonus: parseConnectionBonus(bonusRow?.value),
      use: await getContactUsage(),
    },
  };
}
