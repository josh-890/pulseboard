import { prisma } from "@/lib/db";
import { detailsOf, type SentenceDetail } from "@/lib/sentence-details";
import { POSE_TAG_GROUPS } from "@/lib/services/intensity-spheres-catalog-service";
import type { Prisma } from "@/generated/prisma/client";
import type { RuleKind } from "@/lib/scene-derive";
import { getIntensityMax } from "@/lib/services/intensity-catalog-service";
import { getSphereValues, recomputeSphereValues } from "@/lib/services/photo-act-value-service";
import { loadSceneCatalogue, writeDescriptionCacheInTx } from "@/lib/services/scene-description-service";

// The description editor's server side (scene-description S4a, 2026-12-14): what the panel needs to describe a photo,
// a preview of what a draft derives (written and valued in a transaction that is rolled back) and the save (the
// description replaces the photo's acts, the values are recomputed).

type Tx = Prisma.TransactionClient;
export type Ref = { w: string } | { m: number } | { someone: true };

export type SentenceDraft = {
  from: Ref | null;
  fromSiteId: string | null;
  objectId: string | null;
  size: string | null;
  fluid: string | null;
  to: Ref;
  toSiteId: string;
  actionId: string;
  leads: "SOURCE" | "TARGET" | "BOTH" | null;
  depth: string | null;
  manners: string[];
  result: string | null;
  gradeStepId: string | null;
  extraOptionIds: string[];
};
export type PersonDraft = { ref: { w: string } | { m: number }; aroused: boolean; visibleSigns: boolean; moodId: string | null; abuseStepId: string | null };
export type DescriptionDraft = {
  persons: PersonDraft[];
  sentences: SentenceDraft[];
  focus: { w: string; siteId: string } | null;
  exposure: number | null;
  details: number | null;
  exposureChecked: boolean;
  publicId: string | null;
  sitsOff: string[];
};

export type EditorPerson = { ref: { w: string } | { m: number }; label: string; kind: "woman" | "man" };
export type EditorPort = {
  id: string; name: string; owner: "WOMAN" | "MAN" | "BOTH"; area: string; closeness: "NONE" | "INTIMATE" | "GENITAL";
  depthReach: string[]; fluids: string[];
  /** the points of each depth grade and what "maxed out" means here */
  depthPoints: number[]; depthAnchor: string | null;
  /** the actions it takes (receiving) */
  takes: string[];
  /** the actions it does as a means, with the sizes */
  means: { actionId: string; sizes: string[] }[];
};
export type EditorAction = {
  id: string; name: string; rule: RuleKind | null; family: string | null; manners: string[];
  /** told from the other side: at these target ports stored as `inverseOfId`, ends swapped, the actor leading (S4b) */
  inverseOfId: string | null; inverseAtSiteIds: string[]; inverseDepth: string | null;
  /** what its sentence's "+" menus offer (family + its own switches, 2026-12-15) */
  details: SentenceDetail[];
  extras: { id: string; name: string; hint: string | null; siteIds: string[]; stepIds: string[]; options: { id: string; name: string; points: number }[] }[];
};
/** A sentence name (S4b): optional conditions on a canonical sentence */
export type EditorName = {
  id: string; name: string; aliases: string[]; actionId: string; fromSiteIds: string[]; sizes: string[]; object: "none" | "held" | "worn" | null;
  toSiteIds: string[]; leads: "SOURCE" | "TARGET" | "BOTH" | null; otherPerson: boolean | null; depth: string | null; gradeStepIds: string[];
};
/** A pose name (2026-12-15): the tags it asks for */
export type EditorPose = { id: string; name: string; aliases: string[]; tags: { id: string; group: string }[] };
/** A posture tag on this photo: its group, and the women it is marked on (null = the photo, everyone) */
export type EditorPhotoTag = { id: string; name: string; group: string; women: string[] | null };
export type EditorData = {
  sessionId: string;
  names: EditorName[];
  poses: EditorPose[];
  /** The photo's tags in the posture groups (Posture, Posture detail, Orientation, Leg position, Facing) */
  photoTags: EditorPhotoTag[];
  /** The scale's top (Settings: intensity max) — for the value colours */
  max: number;
  mediaItemId: string;
  people: EditorPerson[];
  ports: EditorPort[];
  actions: EditorAction[];
  objects: { id: string; name: string; kind: string }[];
  /** the grades a sentence can carry, by strand (show D1–D9, insert O1–O3, manipulate A1–A4) */
  grades: { strand: string; rule: RuleKind; steps: { id: string; code: string; name: string }[] }[];
  moods: { id: string; name: string }[];
  abuseSteps: { id: string; code: string; name: string; strand: string }[];
  publicGrades: { id: string; name: string; points: number }[];
  /** its own description, if any */
  draft: DescriptionDraft | null;
  /** what the Szene / session lay down: its number, the public frame, her moods, what sits */
  inherited: { sceneNumber: number; publicName: string | null; publicFrom: "Szene" | "Session" | null; moods: Record<string, string>; sits: { id: string; text: string }[] };
  /** What an unset Exposure / Details counts as, per strand with a matrix (its default pair) */
  presentationDefaults: { strand: string; exposure: number; details: number }[];
};

/** What a draft derives: per act its women with their values and the parts of each */
export type DerivedView = {
  acts: { strand: string; step: string | null; women: { w: string; role: string; value: number; parts: string[] }[]; men: number[] }[];
  notes: string[];
};

const GRADE_STRANDS: [string, RuleKind][] = [["Showing herself", "SHOW"], ["Openings", "INSERT"], ["On the body", "MANIPULATE"]];

export async function getEditorData(mediaItemId: string): Promise<EditorData> {
  const media = await prisma.mediaItem.findUniqueOrThrow({ where: { id: mediaItemId }, select: { sessionId: true } });
  if (!media.sessionId) throw new Error("The photo belongs to no session");
  const sessionId = media.sessionId;
  const [contributions, men, sites, actions, objects, strands, moods, publicGroup, description, assignment, sceneOne, session, max] = await Promise.all([
    prisma.sessionContribution.findMany({
      where: { sessionId, person: { sexAtBirth: { not: "male" } } },
      select: { id: true, personId: true, person: { select: { icgId: true, aliases: { where: { isCommon: true }, select: { name: true }, take: 1 } } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.sessionMan.findMany({ where: { sessionId }, orderBy: { position: "asc" }, select: { position: true, note: true } }),
    prisma.intensitySite.findMany({ orderBy: { sortOrder: "asc" }, include: { actions: { select: { actionId: true } }, means: { select: { actionId: true, sizes: true } } } }),
    prisma.intensityAction.findMany({
      orderBy: { sortOrder: "asc" },
      include: { family: { select: { name: true, rule: true, details: true } }, extraGroups: { orderBy: { sortOrder: "asc" }, include: { options: { orderBy: { sortOrder: "asc" }, select: { id: true, name: true, points: true } } } } },
    }),
    prisma.intensityObject.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, kind: true } }),
    prisma.intensityStrand.findMany({ orderBy: { sortOrder: "asc" }, select: { name: true, sphere: true, matrix: true, defaultExposure: true, defaultDetails: true, steps: { orderBy: { sortOrder: "asc" }, select: { id: true, code: true, name: true } } } }),
    prisma.intensityMood.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    prisma.intensityExtraGroup.findUnique({ where: { name: "Public" }, select: { extras: { orderBy: { sortOrder: "asc" }, select: { id: true, name: true, points: true } } } }),
    prisma.photoDescription.findUnique({ where: { mediaItemId }, include: { persons: true, sentences: { orderBy: { sortOrder: "asc" } } } }),
    prisma.sceneAssignment.findUnique({ where: { mediaItemId }, select: { scene: { select: { id: true } } } }),
    prisma.sessionScene.findUnique({ where: { sessionId_number: { sessionId, number: 1 } }, select: { id: true } }),
    prisma.session.findUniqueOrThrow({ where: { id: sessionId }, select: { scenePublic: { select: { name: true } } } }),
    getIntensityMax(),
  ]);
  const [names, poses, tagRows, poseTagGroups] = await Promise.all([
    prisma.intensitySentenceName.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.intensityPose.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, aliases: true, tagIds: true } }),
    prisma.mediaItemTag.findMany({
      where: { mediaItemId, tagDefinition: { group: { name: { in: [...POSE_TAG_GROUPS] } } } },
      select: { tagDefinition: { select: { id: true, name: true, group: { select: { name: true } }, personAttributions: { where: { mediaItemId }, select: { personId: true } } } } },
    }),
    prisma.tagDefinition.findMany({ where: { group: { name: { in: [...POSE_TAG_GROUPS] } } }, select: { id: true, group: { select: { name: true } } } }),
  ]);
  const groupOfTag = new Map(poseTagGroups.map((t) => [t.id, t.group.name]));
  const contributionOf = new Map(contributions.map((c) => [c.personId, c.id]));
  const sceneId = assignment?.scene.id ?? sceneOne?.id ?? null;
  const scene = sceneId
    ? await prisma.sessionScene.findUnique({
        where: { id: sceneId },
        include: { public: { select: { name: true } }, moods: { include: { mood: { select: { name: true } } } }, description: { include: { sentences: { where: { sits: true }, include: { toSite: { select: { name: true } }, action: { select: { name: true } } } } } } },
      })
    : null;
  const ref = (w: string | null, m: number | null): { w: string } | { m: number } | null => (w ? { w } : m != null ? { m } : null);
  const labelOf = (c: (typeof contributions)[number]) => `${c.person.aliases[0]?.name ?? "?"} (${c.person.icgId})`;
  return {
    sessionId,
    names: names.map((n) => ({
      id: n.id, name: n.name, aliases: n.aliases, actionId: n.actionId, fromSiteIds: n.fromSiteIds, sizes: n.sizes,
      object: n.object === "none" || n.object === "held" || n.object === "worn" ? n.object : null, toSiteIds: n.toSiteIds, leads: n.leads, otherPerson: n.otherPerson, depth: n.depth,
      gradeStepIds: n.gradeStepIds,
    })),
    poses: poses.map((p) => ({ id: p.id, name: p.name, aliases: p.aliases, tags: p.tagIds.flatMap((id) => { const g = groupOfTag.get(id); return g ? [{ id, group: g }] : []; }) })),
    photoTags: tagRows.map(({ tagDefinition: t }) => ({
      id: t.id, name: t.name, group: t.group.name,
      women: t.personAttributions.length ? t.personAttributions.flatMap((a) => { const c = contributionOf.get(a.personId); return c ? [c] : []; }) : null,
    })),
    max,
    mediaItemId,
    people: [
      ...contributions.map((c): EditorPerson => ({ ref: { w: c.id }, label: labelOf(c), kind: "woman" })),
      ...men.map((m): EditorPerson => ({ ref: { m: m.position }, label: `M${m.position}${m.note ? ` ${m.note}` : ""}`, kind: "man" })),
    ],
    ports: sites.map((s) => ({
      id: s.id, name: s.name, owner: s.owner, area: s.area, closeness: s.closeness, depthReach: s.depthReach, fluids: s.fluids, depthPoints: s.depthPoints, depthAnchor: s.depthAnchor,
      takes: s.actions.map((a) => a.actionId), means: s.means,
    })),
    actions: actions.map((a) => ({
      id: a.id, name: a.name, rule: (a.family?.rule ?? null) as RuleKind | null, family: a.family?.name ?? null, manners: a.manners,
      inverseOfId: a.inverseOfId, inverseAtSiteIds: a.inverseAtSiteIds, inverseDepth: a.inverseDepth,
      details: detailsOf(a.family?.details ?? null, a.detailsOn, a.detailsOff),
      extras: a.extraGroups.map((g) => ({ id: g.id, name: g.name, hint: g.hint, siteIds: g.siteIds, stepIds: g.stepIds, options: g.options })),
    })),
    objects,
    grades: GRADE_STRANDS.flatMap(([name, rule]) => { const s = strands.find((x) => x.name === name); return s ? [{ strand: name, rule, steps: s.steps }] : []; }),
    moods,
    presentationDefaults: strands.filter((s) => s.matrix != null).map((s) => ({ strand: s.name, exposure: s.defaultExposure, details: s.defaultDetails })),
    abuseSteps: strands.filter((s) => s.sphere === "ABUSE").flatMap((s) => s.steps.map((t) => ({ ...t, strand: s.name }))),
    publicGrades: publicGroup?.extras ?? [],
    draft: description
      ? {
          persons: description.persons.flatMap((p) => { const r = ref(p.contributionId, p.manPosition); return r ? [{ ref: r, aroused: p.aroused, visibleSigns: p.visibleSigns, moodId: p.moodId, abuseStepId: p.abuseStepId }] : []; }),
          sentences: description.sentences.map((s) => ({
            from: s.fromSomeone ? { someone: true as const } : ref(s.fromContributionId, s.fromManPosition), fromSiteId: s.fromSiteId, objectId: s.objectId, size: s.size, fluid: s.fluid,
            to: ref(s.toContributionId, s.toManPosition) ?? { someone: true as const }, toSiteId: s.toSiteId, actionId: s.actionId, leads: s.leads, depth: s.depth, manners: s.manners,
            result: s.result, gradeStepId: s.gradeStepId, extraOptionIds: s.extraOptionIds,
          })),
          focus: description.focusContributionId && description.focusSiteId ? { w: description.focusContributionId, siteId: description.focusSiteId } : null,
          exposure: description.exposure, details: description.details, exposureChecked: description.exposureChecked, publicId: description.publicId, sitsOff: description.sitsOff,
        }
      : null,
    inherited: {
      sceneNumber: (scene && "number" in scene ? scene.number : 1) as number,
      publicName: scene?.public?.name ?? session.scenePublic?.name ?? null,
      publicFrom: scene?.public ? "Szene" : session.scenePublic ? "Session" : null,
      moods: Object.fromEntries((scene?.moods ?? []).map((m) => [m.contributionId, m.mood.name])),
      sits: (scene?.description?.sentences ?? []).map((s) => ({ id: s.id, text: `${s.action.name} · ${s.toSite.name}` })),
    },
  };
}

/** Writes a draft as the photo's description (persons and sentences replaced); returns its id */
async function writeDraftInTx(tx: Tx, sessionId: string, mediaItemId: string, d: DescriptionDraft): Promise<string> {
  const data = {
    focusContributionId: d.focus?.w ?? null, focusSiteId: d.focus?.siteId ?? null, exposure: d.exposure, details: d.details,
    exposureChecked: d.exposureChecked, publicId: d.publicId, sitsOff: d.sitsOff,
  };
  const row = await tx.photoDescription.upsert({ where: { mediaItemId }, create: { sessionId, mediaItemId, ...data }, update: data, select: { id: true } });
  await tx.descriptionPerson.deleteMany({ where: { descriptionId: row.id } });
  await tx.descriptionSentence.deleteMany({ where: { descriptionId: row.id } });
  await tx.descriptionPerson.createMany({
    data: d.persons.map((p) => ({ descriptionId: row.id, contributionId: "w" in p.ref ? p.ref.w : null, manPosition: "m" in p.ref ? p.ref.m : null, aroused: p.aroused, visibleSigns: p.visibleSigns, moodId: p.moodId, abuseStepId: p.abuseStepId })),
  });
  await tx.descriptionSentence.createMany({
    data: d.sentences.map((s, i) => ({
      descriptionId: row.id, sortOrder: i,
      fromContributionId: s.from && "w" in s.from ? s.from.w : null, fromManPosition: s.from && "m" in s.from ? s.from.m : null, fromSomeone: !!s.from && "someone" in s.from,
      fromSiteId: s.fromSiteId, objectId: s.objectId, size: s.size, fluid: s.fluid,
      toContributionId: "w" in s.to ? s.to.w : null, toManPosition: "m" in s.to ? s.to.m : null, toSiteId: s.toSiteId, actionId: s.actionId,
      leads: s.leads, depth: s.depth, manners: s.manners, result: s.result, gradeStepId: s.gradeStepId, extraOptionIds: s.extraOptionIds,
    })),
  });
  return row.id;
}

async function viewOf(tx: Tx | typeof prisma, sessionId: string, descriptionId: string, notes: string[]): Promise<DerivedView> {
  const acts = await tx.photoAct.findMany({
    where: { descriptionId }, orderBy: { strand: { sortOrder: "asc" } },
    select: { id: true, strand: { select: { name: true } }, step: { select: { code: true } }, men: { select: { position: true } }, participants: { select: { contributionId: true, role: true } } },
  });
  const values = new Map<string, { value: number; parts: string[] }>();
  for (const rows of (await getSphereValues([sessionId], tx)).values()) for (const r of rows) for (const a of r.acts) values.set(`${a.photoActId}|${r.contributionId}`, { value: a.value, parts: a.parts });
  return {
    acts: acts.map((a) => ({
      strand: a.strand.name, step: a.step?.code ?? null, men: a.men.map((m) => m.position),
      women: a.participants.map((p) => ({ w: p.contributionId, role: p.role, ...(values.get(`${a.id}|${p.contributionId}`) ?? { value: 0, parts: [] }) })),
    })),
    notes,
  };
}

class Rollback extends Error {
  constructor(readonly view: DerivedView) { super("rollback"); }
}

/** What a draft would derive — written, valued and rolled back */
export async function previewDescription(mediaItemId: string, draft: DescriptionDraft): Promise<DerivedView> {
  const media = await prisma.mediaItem.findUniqueOrThrow({ where: { id: mediaItemId }, select: { sessionId: true } });
  const sessionId = media.sessionId!;
  const cat = await loadSceneCatalogue();
  try {
    await prisma.$transaction(async (tx) => {
      const id = await writeDraftInTx(tx, sessionId, mediaItemId, draft);
      const { notes } = await writeDescriptionCacheInTx(tx, id, cat);
      throw new Rollback(await viewOf(tx, sessionId, id, notes));
    }, { timeout: 30_000 });
  } catch (e) {
    if (e instanceof Rollback) return e.view;
    throw e;
  }
  return { acts: [], notes: [] };
}

/** Saves a draft as the photo's description: its acts replace the photo's, the session's values are recomputed */
export async function saveDescription(mediaItemId: string, draft: DescriptionDraft): Promise<DerivedView> {
  const media = await prisma.mediaItem.findUniqueOrThrow({ where: { id: mediaItemId }, select: { sessionId: true } });
  const sessionId = media.sessionId!;
  const cat = await loadSceneCatalogue();
  const { id, notes } = await prisma.$transaction(async (tx) => {
    const id = await writeDraftInTx(tx, sessionId, mediaItemId, draft);
    const r = await writeDescriptionCacheInTx(tx, id, cat);
    return { id, notes: r.notes };
  }, { timeout: 30_000 });
  await recomputeSphereValues([sessionId]);
  return viewOf(prisma, sessionId, id, notes);
}
