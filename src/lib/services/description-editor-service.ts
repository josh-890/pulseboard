import { prisma } from "@/lib/db";
import { getSessionMen } from "@/lib/services/session-men-service";
import { buildUrl } from "@/lib/media-url";
import type { PhotoVariants } from "@/lib/types";
import { clearReRate } from "@/lib/services/re-rate-tag-service";
import { addTagsToEntity } from "@/lib/services/entity-tag-service";
import { detailsOf, type SentenceDetail } from "@/lib/sentence-details";
import { POSE_TAG_GROUPS } from "@/lib/services/intensity-spheres-catalog-service";
import type { Prisma } from "@/generated/prisma/client";
import type { RuleKind } from "@/lib/scene-derive";
import { getIntensityMax } from "@/lib/services/intensity-catalog-service";
import { getSphereValues, recomputeSphereValues } from "@/lib/services/photo-act-value-service";
import { descriptionsTouchedBy, loadSceneCatalogue, writeDescriptionCacheInTx, writeDescriptionCaches } from "@/lib/services/scene-description-service";

// The description editor's server side (scene-description S4a, 2026-12-14): what the panel needs to describe a photo,
// a preview of what a draft derives (written and valued in a transaction that is rolled back) and the save (the
// description replaces the photo's acts, the values are recomputed).

type Tx = Prisma.TransactionClient;
/** A sentence's end: a woman, a man (M-position), someone unseen, or a group of nameless men of size n (2026-12-16) */
export type Ref = { w: string } | { m: number } | { someone: true } | { men: number };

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
  /** a Szene's sentence that sits — on each photo of the Szene (the Szene mode, 2026-12-15) */
  sits?: boolean;
  /** the block it belongs to, by the draft's block key (2026-12-16); absent = loose */
  block?: string | null;
};
export type PersonDraft = {
  ref: { w: string } | { m: number }; aroused: boolean; visibleSigns: boolean; moodId: string | null; abuseStepId: string | null;
  /** person marks set here, and the Szene's switched off here (2026-12-15) — absent = none */
  markIds?: string[]; marksOff?: string[];
};
export type DescriptionDraft = {
  persons: PersonDraft[];
  sentences: SentenceDraft[];
  focus: { w: string; siteId: string } | null;
  exposure: number | null;
  details: number | null;
  exposureChecked: boolean;
  publicId: string | null;
  sitsOff: string[];
  /** photo tags to set on save (a template's style, 2026-12-15) — not stored on the description */
  addTagIds?: string[];
  /** named groups of sentences (2026-12-16): key (the stored id, or a fresh one) and name, in order */
  blocks?: { key: string; name: string; /** the template it came from or was saved as (2026-12-16) */ templateId?: string | null }[];
};

export type EditorPerson = { ref: { w: string } | { m: number }; label: string; kind: "woman" | "man" };
export type EditorPort = {
  id: string; name: string; owner: "WOMAN" | "MAN" | "BOTH"; area: string; closeness: "NONE" | "INTIMATE" | "GENITAL";
  depthReach: string[]; fluids: string[];
  /** the points of each depth grade and what "maxed out" means here */
  depthPoints: number[]; depthAnchor: string | null;
  /** its side on the person's block in the node view (S6, 2026-12-16) */
  side: "LEFT" | "RIGHT" | "BOTTOM";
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
  extras: { id: string; name: string; hint: string | null; siteIds: string[]; stepIds: string[]; options: { id: string; name: string; points: number; hint: string | null }[] }[];
};
/** A sentence name (S4b): optional conditions on a canonical sentence */
export type EditorName = {
  id: string; name: string; aliases: string[]; actionId: string; fromSiteIds: string[]; sizes: string[]; object: "none" | "held" | "worn" | null;
  toSiteIds: string[]; leads: "SOURCE" | "TARGET" | "BOTH" | null; otherPerson: boolean | null; depth: string | null; gradeStepIds: string[];
};
/** A template's expected value: for a placeholder woman, in a strand */
export type TemplateTarget = { person: string; strand: string; value: number };
/** A description template (2026-12-15): its placeholder draft, how many women / men it asks for, the style tags it sets */
export type EditorTemplate = { id: string; name: string; aliases: string[]; description: string | null; draft: DescriptionDraft; women: string[]; men: number; tagIds: string[]; tagNames: string[];
  /** photos it is linked to — blocks from it or saved as it, and the presets' old links (2026-12-16) */
  uses: number;
  /** the photos marked as its good examples (at most three) */
  favorites: string[] };
/** A pose name (2026-12-15): the tags it asks for */
export type EditorPose = { id: string; name: string; aliases: string[]; tags: { id: string; group: string }[] };
/** A posture tag on this photo: its group, and the women it is marked on (null = the photo, everyone) */
export type EditorPhotoTag = { id: string; name: string; group: string; women: string[] | null };
export type EditorData = {
  sessionId: string;
  names: EditorName[];
  /** the description templates (2026-12-15) — "same as a name" ones are found as the name */
  templates: EditorTemplate[];
  /** The template mode (2026-12-15): the template described — people are its placeholders W1 … / M1 … */
  template?: { id: string; name: string; aliases: string[]; description: string | null; targets: TemplateTarget[] };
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
  /** when the stored description was last saved (ISO) — the editor's "saved" state shows it (2026-12-16) */
  savedAt?: string | null;
  /** the stored description's own template link (moved from a preset) — beside its blocks' links (2026-12-16) */
  descriptionTemplateId?: string | null;
  /** the session's Szenen and the photo's (2026-12-16 — move the photo from the panel); Szene 1 may not exist yet */
  scenes?: { id: string; number: number; name: string | null }[];
  sceneId?: string | null;
  /** what the Szene / session lay down: its number, the public frame, her moods, what sits */
  inherited: {
    sceneNumber: number; publicName: string | null; publicFrom: "Szene" | "Session" | null; moods: Record<string, string>; sits: { id: string; text: string }[];
    /** her marks on the Szene (mark ids) */
    marks: Record<string, string[]>;
  };
  /** the person marks (2026-12-15) */
  marks: { id: string; name: string; description: string | null }[];
  /** What an unset Exposure / Details counts as, per strand with a matrix (its default pair) */
  presentationDefaults: { strand: string; exposure: number; details: number }[];
};

/** What a draft derives: per act its women with their values and the parts of each */
export type DerivedView = {
  acts: { strand: string; step: string | null; women: { w: string; role: string; value: number; parts: string[] }[]; men: number[] }[];
  notes: string[];
};

const GRADE_STRANDS: [string, RuleKind][] = [["Showing herself", "SHOW"], ["Openings", "INSERT"], ["On the body", "MANIPULATE"]];

type StoredDescription = Prisma.PhotoDescriptionGetPayload<{ include: { persons: true; sentences: true; blocks: true } }>;
const refOf = (w: string | null, m: number | null): { w: string } | { m: number } | null => (w ? { w } : m != null ? { m } : null);

/** A stored description as the editor's draft */
function draftOf(description: StoredDescription): DescriptionDraft {
  return {
    persons: description.persons.flatMap((p) => { const r = refOf(p.contributionId, p.manPosition); return r ? [{ ref: r, aroused: p.aroused, visibleSigns: p.visibleSigns, moodId: p.moodId, abuseStepId: p.abuseStepId, markIds: p.markIds, marksOff: p.marksOff }] : []; }),
    sentences: [...description.sentences].sort((a, b) => a.sortOrder - b.sortOrder).map((s) => ({
      from: s.fromMenCount != null ? { men: s.fromMenCount } : s.fromSomeone ? { someone: true as const } : refOf(s.fromContributionId, s.fromManPosition), fromSiteId: s.fromSiteId, objectId: s.objectId, size: s.size, fluid: s.fluid,
      to: s.toMenCount != null ? { men: s.toMenCount } : refOf(s.toContributionId, s.toManPosition) ?? { someone: true as const }, toSiteId: s.toSiteId, actionId: s.actionId, leads: s.leads, depth: s.depth, manners: s.manners,
      result: s.result, gradeStepId: s.gradeStepId, extraOptionIds: s.extraOptionIds, ...(s.sits && { sits: true }), ...(s.blockId && { block: s.blockId }),
    })),
    blocks: [...description.blocks].sort((a, b) => a.sortOrder - b.sortOrder).map((b) => ({ key: b.id, name: b.name, templateId: b.templateId })),
    focus: description.focusContributionId && description.focusSiteId ? { w: description.focusContributionId, siteId: description.focusSiteId } : null,
    exposure: description.exposure, details: description.details, exposureChecked: description.exposureChecked, publicId: description.publicId, sitsOff: description.sitsOff,
  };
}

export async function getEditorData(mediaItemId: string): Promise<EditorData> {
  return buildEditorData(mediaItemId);
}

/** The editor's data — of a photo, or (null) the catalogue alone for the template mode (2026-12-15); `forSession`: the
 *  session's people without a photo (the Szene mode) */
async function buildEditorData(mediaItemId: string | null, forSession?: string): Promise<EditorData> {
  const media = mediaItemId ? await prisma.mediaItem.findUniqueOrThrow({ where: { id: mediaItemId }, select: { sessionId: true } }) : null;
  if (media && !media.sessionId) throw new Error("The photo belongs to no session");
  const sessionId = media?.sessionId ?? forSession ?? "";
  const photo = !!sessionId;
  const [contributions, men, sites, actions, objects, strands, moods, publicGroup, description, assignment, sceneOne, session, max] = await Promise.all([
    !photo ? [] : prisma.sessionContribution.findMany({
      where: { sessionId, person: { sexAtBirth: { not: "male" } } },
      select: { id: true, personId: true, person: { select: { icgId: true, aliases: { where: { isCommon: true }, select: { name: true }, take: 1 } } } },
      orderBy: { createdAt: "asc" },
    }),
    !photo ? [] : getSessionMen(sessionId),
    prisma.intensitySite.findMany({ orderBy: { sortOrder: "asc" }, include: { actions: { select: { actionId: true } }, means: { select: { actionId: true, sizes: true } } } }),
    prisma.intensityAction.findMany({
      orderBy: { sortOrder: "asc" },
      include: { family: { select: { name: true, rule: true, details: true } }, extraGroups: { orderBy: { sortOrder: "asc" }, include: { options: { orderBy: { sortOrder: "asc" }, select: { id: true, name: true, points: true, hint: true } } } } },
    }),
    prisma.intensityObject.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, kind: true } }),
    prisma.intensityStrand.findMany({ orderBy: { sortOrder: "asc" }, select: { name: true, sphere: true, matrix: true, defaultExposure: true, defaultDetails: true, steps: { orderBy: { sortOrder: "asc" }, select: { id: true, code: true, name: true } } } }),
    prisma.intensityMood.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    prisma.intensityExtraGroup.findUnique({ where: { name: "Public" }, select: { extras: { orderBy: { sortOrder: "asc" }, select: { id: true, name: true, points: true } } } }),
    !mediaItemId ? null : prisma.photoDescription.findUnique({ where: { mediaItemId }, include: { persons: true, sentences: { orderBy: { sortOrder: "asc" } }, blocks: true } }),
    !mediaItemId ? null : prisma.sceneAssignment.findUnique({ where: { mediaItemId }, select: { scene: { select: { id: true } } } }),
    !photo ? null : prisma.sessionScene.findUnique({ where: { sessionId_number: { sessionId, number: 1 } }, select: { id: true } }),
    !photo ? { scenePublic: null } : prisma.session.findUniqueOrThrow({ where: { id: sessionId }, select: { scenePublic: { select: { name: true } } } }),
    getIntensityMax(),
  ]);
  const [names, poses, tagRows, poseTagGroups] = await Promise.all([
    prisma.intensitySentenceName.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.intensityPose.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, aliases: true, tagIds: true } }),
    !mediaItemId ? [] : prisma.mediaItemTag.findMany({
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
        include: { absent: true, public: { select: { name: true } }, moods: { include: { mood: { select: { name: true } } } }, marks: true, description: { include: { sentences: { where: { sits: true }, include: { toSite: { select: { name: true } }, action: { select: { name: true } } } } } } },
      })
    : null;
  const sceneList = photo && mediaItemId ? await prisma.sessionScene.findMany({ where: { sessionId }, orderBy: { number: "asc" }, select: { id: true, number: true, name: true } }) : [];
  const labelOf = (c: (typeof contributions)[number]) => `${c.person.aliases[0]?.name ?? "?"} (${c.person.icgId})`;
  // the photo's Szene leaves out who is absent there (2026-12-16) — unless the description names them anyway
  const named = description ? draftOf(description) : null;
  const inDraft = (r: { w: string } | { m: number }) => !!named && [...named.persons.map((p) => p.ref), ...named.sentences.flatMap((x) => [x.from, x.to])].some((x) => !!x && ("w" in r ? "w" in x && x.w === r.w : "m" in x && x.m === r.m));
  const absentWoman = new Set((scene?.absent ?? []).flatMap((a) => (a.contributionId && !inDraft({ w: a.contributionId }) ? [a.contributionId] : [])));
  const absentMan = new Set((scene?.absent ?? []).flatMap((a) => (a.manPosition != null && !inDraft({ m: a.manPosition }) ? [a.manPosition] : [])));
  return {
    sessionId,
    names: names.map((n) => ({
      id: n.id, name: n.name, aliases: n.aliases, actionId: n.actionId, fromSiteIds: n.fromSiteIds, sizes: n.sizes,
      object: n.object === "none" || n.object === "held" || n.object === "worn" ? n.object : null, toSiteIds: n.toSiteIds, leads: n.leads, otherPerson: n.otherPerson, depth: n.depth,
      gradeStepIds: n.gradeStepIds,
    })),
    templates: await (async () => {
      const [rows, uses] = await Promise.all([
        prisma.descriptionTemplate.findMany({ where: { sameAsNameId: null }, orderBy: { sortOrder: "asc" }, include: { favorites: { orderBy: { sortOrder: "asc" }, select: { mediaItemId: true } } } }),
        (await import("@/lib/services/description-template-service")).getTemplateUses(),
      ]);
      const tagIds = [...new Set(rows.flatMap((r) => r.tagIds))];
      const tagName = new Map((tagIds.length ? await prisma.tagDefinition.findMany({ where: { id: { in: tagIds } }, select: { id: true, name: true } }) : []).map((t) => [t.id, t.name]));
      return rows.flatMap((r) => {
        const draft = r.draft as unknown as DescriptionDraft;
        if (!draft?.sentences?.length && !r.tagIds.length) return [];
        const { women, men } = peopleOfDraft(draft);
        return [{ id: r.id, name: r.name, aliases: r.aliases, description: r.description, draft, women, men, tagIds: r.tagIds, tagNames: r.tagIds.map((t) => tagName.get(t) ?? "?"), uses: uses.get(r.id) ?? 0, favorites: r.favorites.map((f) => f.mediaItemId) }];
      });
    })(),
    poses: poses.map((p) => ({ id: p.id, name: p.name, aliases: p.aliases, tags: p.tagIds.flatMap((id) => { const g = groupOfTag.get(id); return g ? [{ id, group: g }] : []; }) })),
    photoTags: tagRows.map(({ tagDefinition: t }) => ({
      id: t.id, name: t.name, group: t.group.name,
      women: t.personAttributions.length ? t.personAttributions.flatMap((a) => { const c = contributionOf.get(a.personId); return c ? [c] : []; }) : null,
    })),
    max,
    mediaItemId: mediaItemId ?? "",
    people: [
      ...contributions.filter((c) => !absentWoman.has(c.id)).map((c): EditorPerson => ({ ref: { w: c.id }, label: labelOf(c), kind: "woman" })),
      ...men.filter((m) => !absentMan.has(m.position)).map((m): EditorPerson => ({ ref: { m: m.position }, label: `M${m.position}${m.note ? ` ${m.note}` : ""}`, kind: "man" })),
    ],
    ports: sites.map((s) => ({
      id: s.id, name: s.name, owner: s.owner, area: s.area, closeness: s.closeness, depthReach: s.depthReach, fluids: s.fluids, depthPoints: s.depthPoints, depthAnchor: s.depthAnchor, side: s.side,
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
    marks: await prisma.intensityMark.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, description: true } }),
    presentationDefaults: strands.filter((s) => s.matrix != null).map((s) => ({ strand: s.name, exposure: s.defaultExposure, details: s.defaultDetails })),
    abuseSteps: strands.filter((s) => s.sphere === "ABUSE").flatMap((s) => s.steps.map((t) => ({ ...t, strand: s.name }))),
    publicGrades: publicGroup?.extras ?? [],
    draft: description ? draftOf(description) : null,
    savedAt: description?.updatedAt.toISOString() ?? null,
    descriptionTemplateId: description?.templateId ?? null,
    scenes: sceneList, sceneId,
    inherited: {
      sceneNumber: (scene && "number" in scene ? scene.number : 1) as number,
      publicName: scene?.public?.name ?? session.scenePublic?.name ?? null,
      publicFrom: scene?.public ? "Szene" : session.scenePublic ? "Session" : null,
      moods: Object.fromEntries((scene?.moods ?? []).map((m) => [m.contributionId, m.mood.name])),
      marks: (scene?.marks ?? []).reduce<Record<string, string[]>>((o, m) => ({ ...o, [m.contributionId]: [...(o[m.contributionId] ?? []), m.markId] }), {}),
      sits: (scene?.description?.sentences ?? []).map((s) => ({ id: s.id, text: `${s.action.name} · ${s.toSite.name}` })),
    },
  };
}

/** Writes a draft as the photo's description (persons and sentences replaced); returns its id */
export async function writeDraftInTx(tx: Tx, sessionId: string, target: string | { sceneId: string }, d: DescriptionDraft): Promise<string> {
  const where = typeof target === "string" ? { mediaItemId: target } : { sceneId: target.sceneId };
  const data = {
    focusContributionId: d.focus?.w ?? null, focusSiteId: d.focus?.siteId ?? null, exposure: d.exposure, details: d.details,
    exposureChecked: d.exposureChecked, publicId: d.publicId, sitsOff: d.sitsOff,
  };
  const row = await tx.photoDescription.upsert({ where, create: { sessionId, ...where, ...data }, update: data, select: { id: true } });
  await tx.descriptionPerson.deleteMany({ where: { descriptionId: row.id } });
  await tx.descriptionSentence.deleteMany({ where: { descriptionId: row.id } });
  await tx.descriptionBlock.deleteMany({ where: { descriptionId: row.id } });
  // blocks (2026-12-16): only those that hold a sentence; the draft's keys become fresh ids
  const blockId = new Map<string, string>();
  for (const [i, b] of (d.blocks ?? []).entries()) {
    if (!d.sentences.some((s) => s.block === b.key)) continue;
    const templateId = b.templateId && (await tx.descriptionTemplate.findUnique({ where: { id: b.templateId }, select: { id: true } })) ? b.templateId : null;
    blockId.set(b.key, (await tx.descriptionBlock.create({ data: { descriptionId: row.id, name: b.name.trim() || "Block", sortOrder: i, templateId }, select: { id: true } })).id);
  }
  await tx.descriptionPerson.createMany({
    data: d.persons.map((p) => ({ descriptionId: row.id, contributionId: "w" in p.ref ? p.ref.w : null, manPosition: "m" in p.ref ? p.ref.m : null, aroused: p.aroused, visibleSigns: p.visibleSigns, moodId: p.moodId, abuseStepId: p.abuseStepId, markIds: p.markIds ?? [], marksOff: p.marksOff ?? [] })),
  });
  await tx.descriptionSentence.createMany({
    data: d.sentences.map((s, i) => ({
      descriptionId: row.id, sortOrder: i,
      fromContributionId: s.from && "w" in s.from ? s.from.w : null, fromManPosition: s.from && "m" in s.from ? s.from.m : null, fromSomeone: !!s.from && "someone" in s.from,
      fromMenCount: s.from && "men" in s.from ? s.from.men : null, toMenCount: "men" in s.to ? s.to.men : null,
      fromSiteId: s.fromSiteId, objectId: s.objectId, size: s.size, fluid: s.fluid,
      toContributionId: "w" in s.to ? s.to.w : null, toManPosition: "m" in s.to ? s.to.m : null, toSiteId: s.toSiteId, actionId: s.actionId,
      leads: s.leads, depth: s.depth, manners: s.manners, result: s.result, gradeStepId: s.gradeStepId, extraOptionIds: s.extraOptionIds, sits: !!s.sits,
      blockId: s.block ? (blockId.get(s.block) ?? null) : null,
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
  // a template's style tags go onto the photo (2026-12-15)
  if (draft.addTagIds?.length) await addTagsToEntity("MEDIA_ITEM", mediaItemId, draft.addTagIds);
  // described again: "to-re-rate" comes off (S4e)
  await clearReRate(mediaItemId);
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

// ── S4c (2026-12-15): the suggestion and the transfer ─────────────────────────────────────────────────────────────

/** The Szene a photo is in (none assigned = Szene 1) */
async function sceneIdOf(sessionId: string, mediaItemId: string): Promise<string | null> {
  const a = await prisma.sceneAssignment.findUnique({ where: { mediaItemId }, select: { sceneId: true } });
  if (a) return a.sceneId;
  return (await prisma.sessionScene.findUnique({ where: { sessionId_number: { sessionId, number: 1 } }, select: { id: true } }))?.id ?? null;
}

/** The highest value per woman on a photo's acts now (a described photo: its derived acts) */
async function peaksOf(sessionId: string, mediaItemId: string, db: Tx | typeof prisma = prisma): Promise<Record<string, number>> {
  const acts = new Set((await db.photoAct.findMany({ where: { mediaItemId }, select: { id: true } })).map((a) => a.id));
  const out: Record<string, number> = {};
  for (const rows of (await getSphereValues([sessionId], db)).values())
    for (const r of rows) for (const a of r.acts) if (acts.has(a.photoActId)) out[r.contributionId] = Math.max(out[r.contributionId] ?? 0, a.value);
  return out;
}

const peaksOfView = (v: DerivedView): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const a of v.acts) for (const w of a.women) out[w.w] = Math.max(out[w.w] ?? 0, w.value);
  return out;
};

export type DescriptionSuggestion = {
  fromMediaItemId: string;
  fileName: string;
  draft: DescriptionDraft;
  /** The source photo's derived values: per act strand and woman (for the ▲/▼ marks) */
  values: { strand: string; w: string; value: number }[];
};

/** The suggestion for a photo: the description of the nearest earlier described photo of the same Szene — `earlier`
 *  are the photos before it in the gallery's order, nearest first */
export async function suggestDescription(mediaItemId: string, earlier: string[]): Promise<DescriptionSuggestion | null> {
  const media = await prisma.mediaItem.findUniqueOrThrow({ where: { id: mediaItemId }, select: { sessionId: true } });
  if (!media.sessionId || !earlier.length) return null;
  const sessionId = media.sessionId;
  const scene = await sceneIdOf(sessionId, mediaItemId);
  const rows = await prisma.photoDescription.findMany({
    where: { mediaItemId: { in: earlier.slice(0, 500) }, mediaItem: { sessionId } },
    include: { persons: true, sentences: true, blocks: true, mediaItem: { select: { filename: true } } },
  });
  const byId = new Map(rows.map((r) => [r.mediaItemId!, r]));
  for (const id of earlier) {
    const r = byId.get(id);
    if (!r) continue;
    if ((await sceneIdOf(sessionId, id)) !== scene) continue;
    const view = await viewOf(prisma, sessionId, r.id, []);
    return {
      fromMediaItemId: id, fileName: r.mediaItem?.filename ?? id, draft: draftOf(r),
      values: view.acts.flatMap((a) => a.women.map((w) => ({ strand: a.strand, w: w.w, value: w.value }))),
    };
  }
  return null;
}

/** One description used in the Szene (2026-12-16 — Lightroom's keyword suggestions): photos with the same sentences
 * folded together, the nearest one's draft */
export type SceneSuggestionEntry = {
  key: string; fromMediaItemId: string; fileName: string; fileNames: string[]; count: number; distance: number; draft: DescriptionDraft;
  /** the nearest photo with it: thumbnail and medium size (the row's picture and its hover, 2026-12-16) */
  thumbUrl: string | null; viewUrl: string | null;
  /** that photo's highest value */
  value: number | null;
};

const contentKey = (d: DescriptionDraft) => JSON.stringify([
  d.sentences.map((s) => JSON.stringify([s.from, s.fromSiteId, s.objectId, s.size, s.fluid, s.to, s.toSiteId, s.actionId, s.leads, s.depth, [...s.manners].sort(), s.result, s.gradeStepId, [...s.extraOptionIds].sort()])).sort(),
  (d.blocks ?? []).map((b) => b.name).sort(),
]);

/** Every description of the photo's Szene, folded by content, nearest first (before or after it in the viewer's
 * order), then the most used; and the automatic suggestion — the nearest — for an undescribed photo */
export async function getSceneSuggestions(mediaItemId: string, order: string[]): Promise<{ auto: DescriptionSuggestion | null; entries: SceneSuggestionEntry[] }> {
  const media = await prisma.mediaItem.findUniqueOrThrow({ where: { id: mediaItemId }, select: { sessionId: true } });
  if (!media.sessionId) return { auto: null, entries: [] };
  const sessionId = media.sessionId;
  const [rows, assignments, one] = await Promise.all([
    prisma.photoDescription.findMany({ where: { sessionId, mediaItemId: { not: null } }, include: { persons: true, sentences: true, blocks: true, mediaItem: { select: { filename: true } } } }),
    prisma.sceneAssignment.findMany({ where: { mediaItem: { sessionId } }, select: { mediaItemId: true, sceneId: true } }),
    prisma.sessionScene.findUnique({ where: { sessionId_number: { sessionId, number: 1 } }, select: { id: true } }),
  ]);
  const sceneOf = new Map(assignments.map((a) => [a.mediaItemId, a.sceneId]));
  const scene = sceneOf.get(mediaItemId) ?? one?.id ?? null;
  const pos = new Map(order.map((id, i) => [id, i]));
  const here = pos.get(mediaItemId) ?? 0;
  const groups = new Map<string, { id: string; fileName: string; distance: number; at: number }[]>();
  for (const r of rows) {
    const id = r.mediaItemId!;
    if (id === mediaItemId || (sceneOf.get(id) ?? one?.id ?? null) !== scene || !r.sentences.length) continue;
    const k = contentKey(draftOf(r));
    const at = pos.get(id) ?? Number.MAX_SAFE_INTEGER;
    const m = { id, fileName: r.mediaItem?.filename ?? id, distance: Math.abs(at - here), at };
    groups.set(k, [...(groups.get(k) ?? []), m]);
  }
  const nearest = [...groups.values()].map((members) => [...members].sort((a, b) => a.distance - b.distance)[0]!);
  const [nearMedia, values] = await Promise.all([
    prisma.mediaItem.findMany({ where: { id: { in: nearest.map((n) => n.id) } }, select: { id: true, fileRef: true, variants: true } }),
    nearest.length ? getSphereValues([sessionId]) : Promise.resolve(new Map()),
  ]);
  const pics = new Map(nearMedia.map((m) => {
    const v = m.variants as PhotoVariants | null;
    const thumb = v?.gallery_512 ?? m.fileRef;
    const view = v?.view_1200 ?? v?.full_2400 ?? thumb;
    return [m.id, { thumbUrl: thumb ? buildUrl(thumb) : null, viewUrl: view ? buildUrl(view) : null }];
  }));
  const peak = new Map<string, number>();
  for (const list of values.values()) for (const row of list) for (const a of row.acts) if (a.mediaItemId) peak.set(a.mediaItemId, Math.max(peak.get(a.mediaItemId) ?? 0, a.value));
  const entries: SceneSuggestionEntry[] = [...groups.entries()].map(([key, members]) => {
    const near = [...members].sort((a, b) => a.distance - b.distance)[0]!;
    const nearRow = rows.find((r) => r.mediaItemId === near.id)!;
    return {
      key, fromMediaItemId: near.id, fileName: near.fileName, fileNames: [...members].sort((a, b) => a.at - b.at).map((x) => x.fileName), count: members.length, distance: near.distance, draft: draftOf(nearRow),
      thumbUrl: pics.get(near.id)?.thumbUrl ?? null, viewUrl: pics.get(near.id)?.viewUrl ?? null, value: peak.get(near.id) ?? null,
    };
  }).sort((a, b) => a.distance - b.distance || b.count - a.count);
  const first = entries[0];
  let auto: DescriptionSuggestion | null = null;
  if (first) {
    const r = rows.find((x) => x.mediaItemId === first.fromMediaItemId)!;
    const view = await viewOf(prisma, sessionId, r.id, []);
    auto = { fromMediaItemId: first.fromMediaItemId, fileName: r.mediaItem?.filename ?? first.fromMediaItemId, draft: first.draft, values: view.acts.flatMap((a) => a.women.map((w) => ({ strand: a.strand, w: w.w, value: w.value }))) };
  }
  return { auto, entries };
}

export type TransferParts = { sentences: boolean; people: boolean; photo: boolean };

/** A target's draft with the chosen parts of the source in place of its own */
function withParts(target: DescriptionDraft, source: DescriptionDraft, parts: TransferParts): DescriptionDraft {
  return {
    ...target,
    ...(parts.sentences && { sentences: source.sentences, blocks: source.blocks ?? [] }),
    ...(parts.people && { persons: source.persons }),
    ...(parts.photo && { focus: source.focus, exposure: source.exposure, details: source.details, exposureChecked: source.exposureChecked, publicId: source.publicId }),
  };
}

export type TransferRow = { mediaItemId: string; fileName: string; described: boolean; before: Record<string, number>; after: Record<string, number> };

async function transferTargets(source: string, targets: string[]) {
  const src = await prisma.mediaItem.findUniqueOrThrow({ where: { id: source }, select: { sessionId: true } });
  const rows = await prisma.mediaItem.findMany({
    where: { id: { in: targets.filter((t) => t !== source) }, sessionId: src.sessionId },
    select: { id: true, filename: true, sessionId: true, description: { include: { persons: true, sentences: true, blocks: true } } },
  });
  const order = new Map(targets.map((t, i) => [t, i]));
  return { sessionId: src.sessionId!, rows: rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)) };
}

/** What the transfer would do to each marked photo of the same session: values before → after (nothing written) */
export async function previewTransfer(source: string, draft: DescriptionDraft, targets: string[], parts: TransferParts): Promise<TransferRow[]> {
  const { sessionId, rows } = await transferTargets(source, targets);
  const out: TransferRow[] = [];
  for (const r of rows) {
    const own = r.description ? draftOf(r.description) : emptyDraftOf();
    const view = await previewDescription(r.id, withParts(own, draft, parts));
    out.push({ mediaItemId: r.id, fileName: r.filename, described: !!r.description, before: await peaksOf(sessionId, r.id), after: peaksOfView(view) });
  }
  return out;
}

/** Writes the transfer: each chosen photo's description takes the chosen parts; one recompute at the end */
export async function applyTransfer(source: string, draft: DescriptionDraft, targets: string[], parts: TransferParts): Promise<number> {
  const { sessionId, rows } = await transferTargets(source, targets);
  const cat = await loadSceneCatalogue();
  await prisma.$transaction(async (tx) => {
    for (const r of rows) {
      const own = r.description ? draftOf(r.description) : emptyDraftOf();
      const id = await writeDraftInTx(tx, sessionId, r.id, withParts(own, draft, parts));
      await writeDescriptionCacheInTx(tx, id, cat);
      await clearReRate(r.id, tx);
    }
  }, { timeout: 120_000 });
  await recomputeSphereValues([sessionId]);
  return rows.length;
}

function emptyDraftOf(): DescriptionDraft {
  return { persons: [], sentences: [], focus: null, exposure: null, details: null, exposureChecked: false, publicId: null, sitsOff: [] };
}

/** The placeholder women (W1 …) and the highest man position of a template draft */
function peopleOfDraft(d: DescriptionDraft): { women: string[]; men: number } {
  const women = new Set<string>(), men = new Set<number>();
  const see = (r: Ref | null) => { if (!r) return; if ("w" in r) women.add(r.w); if ("m" in r) men.add(r.m); };
  for (const p of d.persons ?? []) see(p.ref);
  for (const s of d.sentences ?? []) { see(s.from); see(s.to); }
  return { women: [...women].sort(), men: Math.max(0, ...men) };
}

// ── the template mode (2026-12-15) ───────────────────────────────────────────────────────────────────────────────

/** Placeholder people: W1 … and M1 …, at least as many as the draft uses */
export function placeholderPeople(women: number, men: number): EditorPerson[] {
  return [
    ...Array.from({ length: Math.max(1, women) }, (_, i): EditorPerson => ({ ref: { w: `W${i + 1}` }, label: `W${i + 1}`, kind: "woman" })),
    ...Array.from({ length: men }, (_, i): EditorPerson => ({ ref: { m: i + 1 }, label: `M${i + 1}`, kind: "man" })),
  ];
}

/** The editor's data for a template: the catalogue, its placeholders, its draft and targets */
export async function getTemplateEditorData(templateId: string): Promise<EditorData> {
  const [base, t] = await Promise.all([buildEditorData(null), prisma.descriptionTemplate.findUniqueOrThrow({ where: { id: templateId } })]);
  const draft = t.draft as unknown as DescriptionDraft;
  const { women, men } = peopleOfDraft(draft);
  const wn = Math.max(0, ...women.map((w) => Number(w.slice(1)) || 0));
  return {
    ...base, people: placeholderPeople(wn, men), draft: draft.sentences ? draft : null,
    template: { id: t.id, name: t.name, aliases: t.aliases, description: t.description, targets: (t.targets as unknown as TemplateTarget[]) ?? [] },
  };
}

// ── the Szene mode (S4d, 2026-12-15): a Szene's own description — sentences without a photo, some of them "sits" ──

/** The editor's data for a Szene's description: the session's people, the Szene's draft */
export async function getSceneEditorData(sessionId: string, sceneId: string): Promise<EditorData> {
  const [base, d, scene] = await Promise.all([
    buildEditorData(null, sessionId),
    prisma.photoDescription.findUnique({ where: { sceneId }, include: { persons: true, sentences: { orderBy: { sortOrder: "asc" } }, blocks: true } }),
    prisma.sessionScene.findUniqueOrThrow({ where: { id: sceneId }, select: { number: true, sessionId: true } }),
  ]);
  if (scene.sessionId !== sessionId) throw new Error("The Szene belongs to another session");
  return { ...base, draft: d ? draftOf(d) : null, savedAt: d?.updatedAt.toISOString() ?? null, inherited: { ...base.inherited, sceneNumber: scene.number, sits: [] } };
}

/** What a Szene's draft derives — written and rolled back */
export async function previewSceneDescription(sessionId: string, sceneId: string, draft: DescriptionDraft): Promise<DerivedView> {
  const cat = await loadSceneCatalogue();
  try {
    await prisma.$transaction(async (tx) => {
      const id = await writeDraftInTx(tx, sessionId, { sceneId }, draft);
      const { notes } = await writeDescriptionCacheInTx(tx, id, cat);
      throw new Rollback(await viewOf(tx, sessionId, id, notes));
    }, { timeout: 30_000 });
  } catch (e) {
    if (e instanceof Rollback) return e.view;
    throw e;
  }
  return { acts: [], notes: [] };
}

/** Saves a Szene's description; its photos re-derive (what sits changed) */
export async function saveSceneDescription(sessionId: string, sceneId: string, draft: DescriptionDraft): Promise<DerivedView> {
  const cat = await loadSceneCatalogue();
  const { id, notes } = await prisma.$transaction(async (tx) => {
    const id = await writeDraftInTx(tx, sessionId, { sceneId }, draft);
    const r = await writeDescriptionCacheInTx(tx, id, cat);
    return { id, notes: r.notes };
  }, { timeout: 30_000 });
  const touched = (await descriptionsTouchedBy({ sceneId })).filter((x) => x !== id);
  if (touched.length) await writeDescriptionCaches(touched);
  await recomputeSphereValues([sessionId]);
  return viewOf(prisma, sessionId, id, notes);
}

