import { prisma } from "@/lib/db";
import { getTemplateIndex, getTemplatePreviews, photoThumbs } from "@/lib/services/description-template-service";
import { CALIBRATION_COLLECTION } from "@/lib/scale-coverage";
import { STRAIN_PORT, strainAllowed, valuedLevels } from "@/lib/scale-strain";
import { applyRules } from "@/lib/scale-rules";
import { adoptOnJoin, mergeAdopt, placementState, removalChecks, type RemovalCheck } from "@/lib/scale-categories";
import { anchorLabel, ANCHORS, anchorsAt, isAnchor, isOpening, MAX_EXAMPLES, type LevelExample } from "@/lib/scale-anchors";
import { buildSuggestionFit, type SuggestionFit } from "@/lib/scale-suggestion";
import { itemKey, type ScaleRatingView, type ScaleAttributeView, type ScaleJudgmentView, type ScaleProfileView } from "@/lib/scale-calibration";

// Scale calibration (2026-12-20): the current version with its attributes, profiles and judgments, and the writes of
// the stage. A version is frozen at its first judgment: its attributes, levels and profiles (the synthetic trade-off
// items of round 2 included — made by the version's data script) stay as they are; references may still be chosen.

export type CalibrationPhoto = { mediaItemId: string; url: string; viewUrl: string; zoomUrl: string };
export type CalibrationProfile = ScaleProfileView & {
  boundaryTitle: string | null;
  boundaryValue: number | null;
  referenceTemplateId: string | null;
  referenceName: string | null;
  photos: CalibrationPhoto[];
  /** a placed photo: its media item, the woman meant, and the women of its session to choose from */
  mediaItemId: string | null;
  contributionId: string | null;
  women: { id: string; label: string }[];
  /** a placed photo's session (to group similar photos, 2026-12-23) */
  sessionId: string | null;
  sessionName: string | null;
  /** the literature-based prior (0 … 10) and why — one reason per line */
  priorValue: number | null;
  priorRationale: string | null;
  /** a boundary profile's live boundary (to match a category's boundary) */
  boundaryId: string | null;
  /** a placed photo as an example: its category, a note, Details 0 XXS … 6 XXL (null = not set) */
  categoryId: string | null;
  note: string | null;
  details: number | null;
  /** the axes whose level a rule set, not the user (2026-12-28, src/lib/scale-rules.ts) */
  ruleKeys: string[];
};
/** a category of example photos — tenant-wide; optionally the boundary it exemplifies */
export type CalibrationCategory = { id: string; name: string; boundaryId: string | null; description: string | null };
export type CalibrationData = {
  version: { id: string; name: string; frozenAt: string | null } | null;
  attributes: ScaleAttributeView[];
  profiles: CalibrationProfile[];
  /** synthetic profile id → trade item key "S:2", "G:3+X:3" */
  itemOf: Record<string, string>;
  judgments: ScaleJudgmentView[];
  /** values set on the ruler for the placed profiles (round 4, v2) */
  ratings: ScaleRatingView[];
  /** the ruler's landmarks: each boundary at its value in the latest saved fit (else its present value) */
  landmarks: { label: string; value: number }[];
  /** the collection round 4 takes its photos from, and how many of its photos are not taken yet */
  collection: { name: string; exists: boolean; pending: number };
  /** contradictions marked intended: "CYCLE:<key>" … */
  accepted: string[];
  templates: { id: string; name: string; strand: string | null }[];
  categories: CalibrationCategory[];
  /** placed photos marked as examples of a VP / VA stage for an anatomy anchor (2026-12-22) */
  levelExamples: LevelExample[];
};

/** The current version, ready for the stage (reads only) */
export async function getCalibration(): Promise<CalibrationData> {
  const version = await prisma.scaleVersion.findFirst({ where: { isCurrent: true }, select: { id: true, name: true, frozenAt: true } });
  const templates = await getTemplateIndex();
  const noCollection = { name: CALIBRATION_COLLECTION, exists: false, pending: 0 };
  const categories = await prisma.scaleCategory.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, boundaryId: true, description: true } });
  if (!version) return { version: null, attributes: [], profiles: [], itemOf: {}, judgments: [], ratings: [], landmarks: [], collection: noCollection, accepted: [], templates, categories, levelExamples: [] };

  const [attributes, profiles, judgments, accepted, ratings, lastFit, examples] = await Promise.all([
    prisma.scaleAttribute.findMany({ where: { versionId: version.id }, orderBy: { sortOrder: "asc" }, select: { id: true, key: true, name: true, nominal: true, levels: { orderBy: { ordinal: "asc" }, select: { id: true, ordinal: true, name: true, target: true } } } }),
    prisma.scaleProfile.findMany({
      where: { versionId: version.id }, orderBy: [{ kind: "asc" }, { sortOrder: "asc" }],
      select: { id: true, kind: true, label: true, vignette: true, sortOrder: true, referenceTemplateId: true, priorValue: true, priorRationale: true, referenceTemplate: { select: { name: true } }, mediaItemId: true, contributionId: true, boundaryId: true, categoryId: true, note: true, details: true,
        mediaItem: { select: { session: { select: { id: true, name: true, contributions: { select: { id: true, person: { select: { icgId: true, aliases: { where: { isCommon: true }, select: { name: true }, take: 1 } } } } } } } } },
        boundary: { select: { title: true, value: true } }, levels: { select: { byRule: true, attribute: { select: { key: true } }, level: { select: { ordinal: true } } } } },
    }),
    prisma.scaleJudgment.findMany({ where: { versionId: version.id }, orderBy: { createdAt: "asc" }, select: { id: true, round: true, leftProfileId: true, rightProfileId: true, choice: true, strength: true, repeatOfId: true } }),
    prisma.scaleIssueAccepted.findMany({ where: { versionId: version.id }, select: { kind: true, key: true } }),
    prisma.scaleRating.findMany({ where: { versionId: version.id }, orderBy: { createdAt: "asc" }, select: { id: true, profileId: true, value: true, repeatOfId: true, categoryId: true } }),
    prisma.scaleFit.findFirst({ orderBy: { createdAt: "desc" }, select: { result: true } }),
    prisma.scaleLevelExample.findMany({ where: { profile: { versionId: version.id } }, orderBy: { createdAt: "asc" }, select: { id: true, profileId: true, anchor: true, level: { select: { ordinal: true, attribute: { select: { key: true } } } } } }),
  ]);

  const withPhotos = new Map(await Promise.all([...new Set(profiles.map((p) => p.referenceTemplateId).filter((x): x is string => !!x))]
    .map(async (t) => [t, (await getTemplatePreviews(t, 2)).photos.map((p) => ({ mediaItemId: p.mediaItemId, url: p.url, viewUrl: p.viewUrl, zoomUrl: p.zoomUrl }))] as const)));
  const placedPhotos = await photoThumbs(profiles.flatMap((p) => (p.kind === "PLACED" && p.mediaItemId ? [p.mediaItemId] : [])));
  const itemOf: Record<string, string> = {};
  const out: CalibrationProfile[] = profiles.map((p) => {
    const levels = Object.fromEntries(p.levels.map((l) => [l.attribute.key, l.level.ordinal]));
    if (p.kind === "SYNTHETIC") { const k = itemKey(levels); if (k) itemOf[p.id] = k; }
    return {
      id: p.id, kind: p.kind, label: p.label, vignette: p.vignette, sortOrder: p.sortOrder, levels,
      boundaryTitle: p.boundary?.title ?? null, boundaryValue: p.boundary?.value ?? null,
      referenceTemplateId: p.referenceTemplateId, referenceName: p.referenceTemplate?.name ?? null,
      photos: p.referenceTemplateId ? withPhotos.get(p.referenceTemplateId) ?? []
        : p.mediaItemId && placedPhotos.has(p.mediaItemId) ? [{ mediaItemId: p.mediaItemId, ...placedPhotos.get(p.mediaItemId)! }] : [],
      priorValue: p.priorValue, priorRationale: p.priorRationale,
      mediaItemId: p.mediaItemId,
      contributionId: p.contributionId,
      boundaryId: p.boundaryId, categoryId: p.categoryId, note: p.note, details: p.details,
      ruleKeys: p.levels.filter((l) => l.byRule).map((l) => l.attribute.key),
      sessionId: p.mediaItem?.session.id ?? null, sessionName: p.mediaItem?.session.name ?? null,
      women: (p.mediaItem?.session.contributions ?? []).map((c) => ({ id: c.id, label: `${c.person.aliases[0]?.name ?? "?"} (${c.person.icgId ?? "?"})` })),
    };
  });
  // landmarks: the boundaries as the latest saved fit placed them (its rows carry label + profile value), else present
  const fitRows = ((lastFit?.result as { rows?: { label: string; profile: number | null }[] } | null)?.rows ?? []).filter((r) => typeof r.profile === "number" && Number.isFinite(r.profile));
  // a fit of an earlier version may carry a boundary's old label (v2.1 renamed "Hands at the region") — matched by the
  // live boundary's title when that title belongs to one profile only
  const bounds = out.filter((p) => p.kind === "BOUNDARY");
  const byTitle = new Map(bounds.filter((p) => p.boundaryTitle && bounds.filter((q) => q.boundaryTitle === p.boundaryTitle).length === 1).map((p) => [p.boundaryTitle!, p.label]));
  const landmarks = fitRows.length
    ? fitRows.map((r) => ({ label: bounds.some((p) => p.label === r.label) ? r.label : byTitle.get(r.label) ?? r.label, value: Math.round(r.profile! * 10) / 10 }))
    : out.flatMap((p) => (p.kind === "BOUNDARY" && p.boundaryValue != null ? [{ label: p.label, value: p.boundaryValue }] : []));
  const coll = await prisma.mediaCollection.findFirst({ where: { name: CALIBRATION_COLLECTION }, select: { items: { select: { mediaItemId: true } } } });
  const taken = new Set(profiles.flatMap((p) => (p.mediaItemId ? [p.mediaItemId] : [])));
  const collection = { name: CALIBRATION_COLLECTION, exists: !!coll, pending: coll ? coll.items.filter((i) => !taken.has(i.mediaItemId)).length : 0 };
  return { version: { ...version, frozenAt: version.frozenAt?.toISOString() ?? null }, attributes, profiles: out, itemOf, judgments, ratings, landmarks, collection, accepted: accepted.map((a) => `${a.kind}:${a.key}`), templates, categories,
    levelExamples: examples.map((e) => ({ id: e.id, profileId: e.profileId, anchor: e.anchor, attributeKey: e.level.attribute.key, ordinal: e.level.ordinal })) };
}

/** Records one judgment; the first one freezes the version */
export async function recordJudgment(input: { round: number; leftProfileId: string; rightProfileId: string; choice: number; strength: number | null; ms: number | null; repeatOfId: string | null; recommendedChoice?: number | null; recommendedStrength?: number | null }): Promise<{ id: string }> {
  if (![1, 2, 3].includes(input.round)) throw new Error("Unknown round");
  if (![-1, 0, 1].includes(input.choice)) throw new Error("Unknown answer");
  if (input.choice === 0 ? input.strength !== null : ![0, 1, 2].includes(input.strength ?? -1)) throw new Error("Unknown strength");
  return prisma.$transaction(async (tx) => {
    const profiles = await tx.scaleProfile.findMany({ where: { id: { in: [input.leftProfileId, input.rightProfileId] } }, select: { id: true, versionId: true } });
    const versionId = profiles[0]?.versionId;
    if (profiles.length !== 2 || !versionId || profiles.some((p) => p.versionId !== versionId)) throw new Error("The two profiles are not of one version");
    await tx.scaleVersion.updateMany({ where: { id: versionId, frozenAt: null }, data: { frozenAt: new Date() } });
    const j = await tx.scaleJudgment.create({ data: { versionId, ...input }, select: { id: true } });
    return j;
  });
}

const REASONS = ["CYCLE", "REPEAT", "STRENGTH"] as const;

/** Changes an answer to resolve a contradiction; the answer before is kept as a revision */
export async function reviseJudgment(id: string, choice: number, strength: number | null, reason: string): Promise<void> {
  if (![-1, 0, 1].includes(choice)) throw new Error("Unknown answer");
  if (choice === 0 ? strength !== null : ![0, 1, 2].includes(strength ?? -1)) throw new Error("Unknown strength");
  if (!(REASONS as readonly string[]).includes(reason)) throw new Error("Unknown reason");
  await prisma.$transaction(async (tx) => {
    const j = await tx.scaleJudgment.findUniqueOrThrow({ where: { id }, select: { choice: true, strength: true } });
    if (j.choice === choice && j.strength === strength) return;
    await tx.scaleJudgmentRevision.create({ data: { judgmentId: id, oldChoice: j.choice, oldStrength: j.strength, newChoice: choice, newStrength: strength, reason } });
    await tx.scaleJudgment.update({ where: { id }, data: { choice, strength } });
  });
}

/** Marks a contradiction intended (true) or open again (false) */
export async function setIssueAccepted(versionId: string, kind: string, key: string, accepted: boolean): Promise<void> {
  if (!(REASONS as readonly string[]).includes(kind)) throw new Error("Unknown kind");
  if (accepted) await prisma.scaleIssueAccepted.upsert({ where: { versionId_kind_key: { versionId, kind, key } }, create: { versionId, kind, key }, update: {} });
  else await prisma.scaleIssueAccepted.deleteMany({ where: { versionId, kind, key } });
}

/** Takes back a judgment (the stage's undo) — the version stays frozen */
export async function deleteJudgment(id: string): Promise<void> {
  await prisma.scaleJudgment.delete({ where: { id } });
}

/** The reference shown with a profile in round 1 (null: none) */
export async function setProfileReference(profileId: string, templateId: string | null): Promise<void> {
  await prisma.scaleProfile.update({ where: { id: profileId }, data: { referenceTemplateId: templateId } });
}

/** A value set on the ruler for a placed profile (round 4, v2). Since 2026-12-21 it values the photo's category (the
 * photo becomes its reference photo); a photo without one is valued alone; a repeat values nothing (test-retest) */
export async function recordRating(input: { profileId: string; value: number; ms: number | null; repeatOfId: string | null }): Promise<{ id: string; categoryId: string | null }> {
  if (!Number.isFinite(input.value) || input.value < 0 || input.value > 10) throw new Error("The value must lie on 0 … 10");
  const p = await prisma.scaleProfile.findUniqueOrThrow({ where: { id: input.profileId }, select: { versionId: true, kind: true, categoryId: true } });
  if (p.kind !== "PLACED") throw new Error("Only placed profiles take a value");
  const categoryId = input.repeatOfId ? null : p.categoryId;
  return prisma.scaleRating.create({ data: { versionId: p.versionId, profileId: input.profileId, categoryId, value: Math.round(input.value * 10) / 10, ms: input.ms, repeatOfId: input.repeatOfId }, select: { id: true, categoryId: true } });
}

/** Several placements at once, all or none (the compare view: swapping two categories, a nudge, a new reference photo);
 * each values the profile's category, like a first placement */
export async function recordRatings(inputs: { profileId: string; value: number }[]): Promise<ScaleRatingView[]> {
  if (!inputs.length) return [];
  for (const i of inputs) if (!Number.isFinite(i.value) || i.value < 0 || i.value > 10) throw new Error("The value must lie on 0 … 10");
  return prisma.$transaction(async (tx) => {
    const out: ScaleRatingView[] = [];
    for (const i of inputs) {
      const p = await tx.scaleProfile.findUniqueOrThrow({ where: { id: i.profileId }, select: { versionId: true, kind: true, categoryId: true } });
      if (p.kind !== "PLACED") throw new Error("Only placed profiles take a value");
      const r = await tx.scaleRating.create({ data: { versionId: p.versionId, profileId: i.profileId, categoryId: p.categoryId, value: Math.round(i.value * 10) / 10, ms: null, repeatOfId: null }, select: { id: true, profileId: true, value: true, repeatOfId: true, categoryId: true } });
      out.push(r);
    }
    return out;
  });
}

/** Takes a value back (the stage's undo) */
export async function deleteRating(id: string): Promise<void> {
  await prisma.scaleRating.delete({ where: { id } });
}

/** The levels of a placed profile, as the user corrects them (key → ordinal; 0 or a missing key = none); a strain at an
 * opening needs the opening in view. Its examples of a stage it no longer has are dropped (their ids returned) */
/** Sets a placed photo's levels from the user's own (2026-12-28: a 0 is stored — set on purpose, it differs from "not
 * set"); the rules (src/lib/scale-rules.ts) fill what follows from them, stored as "by rule". Returns the anchor examples
 * dropped because the photo left their stage, and the levels as stored with the axes a rule set */
export async function setPlacedLevels(profileId: string, user: Record<string, number>): Promise<{ dropped: string[]; levels: Record<string, number>; rule: string[] }> {
  return prisma.$transaction(async (tx) => {
    const p = await tx.scaleProfile.findUniqueOrThrow({ where: { id: profileId }, select: { versionId: true, kind: true } });
    if (p.kind !== "PLACED") throw new Error("Only a placed profile's levels can be corrected");
    const attributes = await tx.scaleAttribute.findMany({ where: { versionId: p.versionId }, select: { id: true, key: true, levels: { select: { id: true, ordinal: true } } } });
    for (const [k, o] of Object.entries(user)) if (o > 0 && !strainAllowed(k, user)) throw new Error(`${k} needs ${STRAIN_PORT[k]} in view`);
    const { levels, rule } = applyRules(user, new Set(attributes.map((a) => a.key)));
    const rows = Object.entries(levels).map(([k, o]) => {
      const a = attributes.find((x) => x.key === k);
      const l = a?.levels.find((x) => x.ordinal === o);
      if (!a || !l) throw new Error(`No level ${k}${o} in this version`);
      return { profileId, attributeId: a.id, levelId: l.id, byRule: rule.includes(k) };
    });
    await tx.scaleProfileLevel.deleteMany({ where: { profileId } });
    if (rows.length) await tx.scaleProfileLevel.createMany({ data: rows });
    const keep = rows.map((r) => r.levelId);
    const gone = await tx.scaleLevelExample.findMany({ where: { profileId, levelId: { notIn: keep } }, select: { id: true } });
    if (gone.length) await tx.scaleLevelExample.deleteMany({ where: { id: { in: gone.map((g) => g.id) } } });
    return { dropped: gone.map((g) => g.id), levels, rule };
  });
}

/** A level's target count in the sort by axis ("Soll", 2026-12-28); null = the default */
export async function setLevelTarget(levelId: string, target: number | null): Promise<void> {
  if (target != null && (!Number.isInteger(target) || target < 0 || target > 99)) throw new Error("The target is a whole number from 0 to 99");
  await prisma.scaleLevel.update({ where: { id: levelId }, data: { target } });
}

/** Marks a placed photo as an example of its present VP / VA stage for an anatomy anchor, or unmarks it (anchor null)
 * (2026-12-22). Only stages 1–3 have anchors; at most MAX_EXAMPLES photos per stage and anchor. Returns the example */
export async function setLevelExample(profileId: string, attributeKey: string, anchor: string | null): Promise<LevelExample | null> {
  return prisma.$transaction(async (tx) => {
    const p = await tx.scaleProfile.findUniqueOrThrow({ where: { id: profileId }, select: { kind: true, levels: { select: { levelId: true, level: { select: { ordinal: true, attribute: { select: { key: true } } } } } } } });
    if (p.kind !== "PLACED") throw new Error("Only a placed photo is an example");
    const at = p.levels.find((l) => l.level.attribute.key === attributeKey);
    // one anchor per photo and axis: unmarking or re-marking clears the others first
    await tx.scaleLevelExample.deleteMany({ where: { profileId, level: { attribute: { key: attributeKey } } } });
    if (anchor == null) return null;
    if (!isAnchor(attributeKey, anchor)) throw new Error(`No anchor ${anchor} for ${attributeKey}`);
    if (!at || !anchorsAt(attributeKey, at.level.ordinal).length) throw new Error(`${attributeKey} needs a stage 1–3 on this photo to be an example`);
    const n = await tx.scaleLevelExample.count({ where: { levelId: at.levelId, anchor } });
    if (n >= MAX_EXAMPLES) throw new Error(`${attributeKey} ${at.level.ordinal} · ${anchor} has ${MAX_EXAMPLES} examples already — unmark one first`);
    const e = await tx.scaleLevelExample.create({ data: { levelId: at.levelId, profileId, anchor }, select: { id: true } });
    return { id: e.id, profileId, anchor, attributeKey, ordinal: at.level.ordinal };
  });
}

/** Takes the photos of the collection "Kalibrierung" not yet in the current version as placed profiles (round 4): no
 * levels yet — the user sets them on the page; the woman is set when the photo's session has exactly one */
export async function importCalibrationCollection(): Promise<{ added: number }> {
  return prisma.$transaction(async (tx) => {
    const version = await tx.scaleVersion.findFirst({ where: { isCurrent: true }, select: { id: true } });
    if (!version) throw new Error("No calibration version");
    const coll = await tx.mediaCollection.findFirst({ where: { name: CALIBRATION_COLLECTION }, select: { items: { orderBy: { sortOrder: "asc" }, select: { mediaItemId: true, mediaItem: { select: { session: { select: { contributions: { select: { id: true } } } } } } } } } });
    if (!coll) throw new Error(`No collection "${CALIBRATION_COLLECTION}" yet`);
    const have = new Set((await tx.scaleProfile.findMany({ where: { versionId: version.id, mediaItemId: { not: null } }, select: { mediaItemId: true } })).map((p) => p.mediaItemId));
    const top = (await tx.scaleProfile.aggregate({ where: { versionId: version.id, kind: "PLACED" }, _max: { sortOrder: true } }))._max.sortOrder ?? 3000;
    const fresh = coll.items.filter((i) => !have.has(i.mediaItemId));
    for (const [n, i] of fresh.entries()) {
      const women = i.mediaItem.session.contributions;
      await tx.scaleProfile.create({ data: { versionId: version.id, kind: "PLACED", label: "Photo", sortOrder: top + 1 + n, mediaItemId: i.mediaItemId, contributionId: women.length === 1 ? women[0]!.id : null } });
    }
    return { added: fresh.length };
  });
}

export type RemovedPhoto = { mediaItemId: string; contributionId: string | null; sortOrder: number };

/** Removes placed photos from the calibration (2026-12-23): each leaves the collection "Kalibrierung" and its profile is
 * deleted (its levels, placements and anchor examples with it); the photo stays in the library. Refused for the reference
 * photo of a placed category, for a photo in pair judgments and for a vignette; worked photos only with `confirmWorked`.
 * Returns the removed photos (to take them back while nothing hung on them) */
export async function removeCalibrationPhotos(profileIds: string[], confirmWorked: boolean): Promise<{ removed: RemovedPhoto[]; checks: RemovalCheck[] }> {
  if (!profileIds.length) return { removed: [], checks: [] };
  return prisma.$transaction(async (tx) => {
    const version = await tx.scaleVersion.findFirst({ where: { isCurrent: true }, select: { id: true } });
    if (!version) throw new Error("No calibration version");
    const placed = await tx.scaleProfile.findMany({ where: { versionId: version.id, kind: "PLACED" }, select: { id: true, mediaItemId: true, contributionId: true, sortOrder: true, categoryId: true, details: true, note: true, levels: { select: { attribute: { select: { key: true } }, level: { select: { ordinal: true } } } } } });
    const by = new Map(placed.map((p) => [p.id, p]));
    const missing = profileIds.filter((id) => !by.get(id)?.mediaItemId);
    if (missing.length) throw new Error("Only photos of the current calibration can be removed");
    const inJudgments = await tx.scaleJudgment.count({ where: { OR: [{ leftProfileId: { in: profileIds } }, { rightProfileId: { in: profileIds } }] } });
    if (inJudgments) throw new Error("A photo is part of pair judgments — it cannot be removed");
    const [ratings, examples, categories] = await Promise.all([
      tx.scaleRating.findMany({ where: { versionId: version.id }, orderBy: { createdAt: "asc" }, select: { id: true, profileId: true, value: true, repeatOfId: true, categoryId: true } }),
      tx.scaleLevelExample.findMany({ where: { profile: { versionId: version.id } }, select: { profileId: true, anchor: true, level: { select: { ordinal: true, attribute: { select: { key: true } } } } } }),
      tx.scaleCategory.findMany({ select: { id: true, name: true } }),
    ]);
    const checks = removalChecks(
      placed.map((p) => ({ profileId: p.id, categoryId: p.categoryId, details: p.details, note: p.note, levels: Object.fromEntries(p.levels.map((l) => [l.attribute.key, l.level.ordinal])) })),
      ratings, examples.map((e) => ({ profileId: e.profileId, anchor: e.anchor, attributeKey: e.level.attribute.key, ordinal: e.level.ordinal })), profileIds,
      { category: (id) => categories.find((c) => c.id === id)?.name ?? "?", anchor: (k, a) => { const d = isOpening(k) ? ANCHORS[k].find((x) => x.key === a) : undefined; return d ? anchorLabel(d) : a; } },
    );
    const blocked = checks.find((c) => c.kind === "protected");
    if (blocked) throw new Error(`Not removed: ${blocked.reason}`);
    if (!confirmWorked && checks.some((c) => c.kind === "worked")) throw new Error("Worked photos need a confirmation");
    const mediaIds = profileIds.map((id) => by.get(id)!.mediaItemId!);
    const coll = await tx.mediaCollection.findFirst({ where: { name: CALIBRATION_COLLECTION }, select: { id: true } });
    if (coll) await tx.mediaCollectionItem.deleteMany({ where: { collectionId: coll.id, mediaItemId: { in: mediaIds } } });
    await tx.scaleProfile.deleteMany({ where: { id: { in: profileIds } } });
    return { removed: profileIds.map((id) => { const p = by.get(id)!; return { mediaItemId: p.mediaItemId!, contributionId: p.contributionId, sortOrder: p.sortOrder }; }), checks };
  });
}

/** Takes removed photos back (the undo of a removal of untouched photos): into the collection again and as placed
 * profiles with their woman and place in the strip */
export async function restoreCalibrationPhotos(items: RemovedPhoto[]): Promise<{ restored: number }> {
  return prisma.$transaction(async (tx) => {
    const version = await tx.scaleVersion.findFirst({ where: { isCurrent: true }, select: { id: true } });
    if (!version) throw new Error("No calibration version");
    const coll = await tx.mediaCollection.findFirst({ where: { name: CALIBRATION_COLLECTION }, select: { id: true } });
    if (!coll) throw new Error(`No collection "${CALIBRATION_COLLECTION}"`);
    const have = new Set((await tx.scaleProfile.findMany({ where: { versionId: version.id, mediaItemId: { in: items.map((i) => i.mediaItemId) } }, select: { mediaItemId: true } })).map((p) => p.mediaItemId));
    const top = (await tx.mediaCollectionItem.aggregate({ where: { collectionId: coll.id }, _max: { sortOrder: true } }))._max.sortOrder ?? 0;
    let n = 0;
    for (const [k, i] of items.entries()) {
      await tx.mediaCollectionItem.upsert({ where: { collectionId_mediaItemId: { collectionId: coll.id, mediaItemId: i.mediaItemId } }, create: { collectionId: coll.id, mediaItemId: i.mediaItemId, sortOrder: top + 1 + k }, update: {} });
      if (have.has(i.mediaItemId)) continue;
      await tx.scaleProfile.create({ data: { versionId: version.id, kind: "PLACED", label: "Photo", sortOrder: i.sortOrder, mediaItemId: i.mediaItemId, contributionId: i.contributionId } });
      n++;
    }
    return { restored: n };
  });
}

/** The woman a placed photo is about (null: not chosen) */
export async function setPlacedWoman(profileId: string, contributionId: string | null): Promise<void> {
  const p = await prisma.scaleProfile.findUniqueOrThrow({ where: { id: profileId }, select: { kind: true } });
  if (p.kind !== "PLACED") throw new Error("Only a placed photo has a woman");
  await prisma.scaleProfile.update({ where: { id: profileId }, data: { contributionId } });
}

const placedOnly = async (profileId: string) => {
  const p = await prisma.scaleProfile.findUniqueOrThrow({ where: { id: profileId }, select: { kind: true } });
  if (p.kind !== "PLACED") throw new Error("Only a placed photo is an example");
};

/** A new category of example photos (2026-12-21) — the name is unique (case-insensitive); optionally its boundary */
export async function createCategory(name: string, boundaryId: string | null): Promise<CalibrationCategory> {
  const n = name.trim().replace(/\s+/g, " ");
  if (!n) throw new Error("A category needs a name");
  if (n.length > 80) throw new Error("The name is too long (80 characters)");
  const same = await prisma.scaleCategory.findFirst({ where: { name: { equals: n, mode: "insensitive" } }, select: { id: true } });
  if (same) throw new Error(`"${n}" exists already`);
  return prisma.scaleCategory.create({ data: { name: n, boundaryId }, select: { id: true, name: true, boundaryId: true, description: true } });
}

/** Renames a category, changes its boundary or its description (empty clears) */
export async function updateCategory(id: string, input: { name?: string; boundaryId?: string | null; description?: string | null }): Promise<void> {
  const data: { name?: string; boundaryId?: string | null; description?: string | null } = {};
  if (input.description !== undefined) data.description = input.description?.trim() ? input.description.trim().slice(0, 1000) : null;
  if (input.name !== undefined) {
    const n = input.name.trim().replace(/\s+/g, " ");
    if (!n) throw new Error("A category needs a name");
    const same = await prisma.scaleCategory.findFirst({ where: { name: { equals: n, mode: "insensitive" }, id: { not: id } }, select: { id: true } });
    if (same) throw new Error(`"${n}" exists already`);
    data.name = n;
  }
  if (input.boundaryId !== undefined) data.boundaryId = input.boundaryId;
  await prisma.scaleCategory.update({ where: { id }, data });
}

/** Deletes a category — only an empty one (no photo in any version); its placements stay as the photos' own history */
export async function deleteCategory(id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const n = await tx.scaleProfile.count({ where: { categoryId: id } });
    if (n > 0) throw new Error(`The category still has ${n} photo${n === 1 ? "" : "s"} — move them or merge it first`);
    await tx.scaleCategory.delete({ where: { id } });
  });
}

/** Merges category `from` into `to` (2026-12-22): every photo of `from` joins `to`, then `from` is deleted. The target
 * keeps its value, reference photo and boundary; an unplaced target takes the source's value through the source's
 * reference photo (the placement returned); a target without boundary takes the source's. The source's placements stay
 * as the photos' own history */
export async function mergeCategory(from: string, to: string): Promise<ScaleRatingView | null> {
  if (from === to) throw new Error("A category cannot be merged into itself");
  return prisma.$transaction(async (tx) => {
    const [source, target, version] = await Promise.all([
      tx.scaleCategory.findUniqueOrThrow({ where: { id: from }, select: { boundaryId: true } }),
      tx.scaleCategory.findUniqueOrThrow({ where: { id: to }, select: { boundaryId: true } }),
      tx.scaleVersion.findFirst({ where: { isCurrent: true }, select: { id: true } }),
    ]);
    let adopt: { profileId: string; value: number } | null = null;
    if (version) {
      const [photos, ratings] = await Promise.all([
        tx.scaleProfile.findMany({ where: { versionId: version.id, kind: "PLACED" }, select: { id: true, categoryId: true, details: true } }),
        tx.scaleRating.findMany({ where: { versionId: version.id }, orderBy: { createdAt: "asc" }, select: { id: true, profileId: true, value: true, repeatOfId: true, categoryId: true } }),
      ]);
      adopt = mergeAdopt(placementState(photos.map((x) => ({ profileId: x.id, categoryId: x.categoryId, details: x.details })), ratings), from, to);
    }
    await tx.scaleProfile.updateMany({ where: { categoryId: from }, data: { categoryId: to } });
    if (!target.boundaryId && source.boundaryId) await tx.scaleCategory.update({ where: { id: to }, data: { boundaryId: source.boundaryId } });
    await tx.scaleCategory.delete({ where: { id: from } });
    if (!adopt || !version) return null;
    return tx.scaleRating.create({ data: { versionId: version.id, profileId: adopt.profileId, categoryId: to, value: adopt.value, ms: null }, select: { id: true, profileId: true, value: true, repeatOfId: true, categoryId: true } });
  });
}

/** A placed photo as an example: its category (one), a note, its Details 0 XXS … 6 XXL — each optional, null clears.
 * Joining a category that has no valid value brings the photo's own placement along as the category's first (returned) */
export async function setPlacedExample(profileId: string, input: { categoryId?: string | null; note?: string | null; details?: number | null }): Promise<ScaleRatingView | null> {
  await placedOnly(profileId);
  const data: { categoryId?: string | null; note?: string | null; details?: number | null } = {};
  if (input.categoryId !== undefined) data.categoryId = input.categoryId;
  if (input.note !== undefined) data.note = input.note?.trim() ? input.note.trim().slice(0, 500) : null;
  if (input.details !== undefined) {
    if (input.details !== null && !(Number.isInteger(input.details) && input.details >= 0 && input.details <= 6)) throw new Error("Details is XXS … XXL (0–6)");
    data.details = input.details;
  }
  return prisma.$transaction(async (tx) => {
    const p = await tx.scaleProfile.update({ where: { id: profileId }, data, select: { versionId: true } });
    if (!input.categoryId) return null;
    const [photos, ratings] = await Promise.all([
      tx.scaleProfile.findMany({ where: { versionId: p.versionId, kind: "PLACED" }, select: { id: true, categoryId: true, details: true } }),
      tx.scaleRating.findMany({ where: { versionId: p.versionId }, orderBy: { createdAt: "asc" }, select: { id: true, profileId: true, value: true, repeatOfId: true, categoryId: true } }),
    ]);
    // the photo is already in the category here: ask as if it were joining
    const value = adoptOnJoin(photos.map((x) => ({ profileId: x.id, categoryId: x.id === profileId ? null : x.categoryId, details: x.details })), ratings, profileId, input.categoryId);
    if (value == null) return null;
    return tx.scaleRating.create({ data: { versionId: p.versionId, profileId, categoryId: input.categoryId, value, ms: null }, select: { id: true, profileId: true, value: true, repeatOfId: true, categoryId: true } });
  });
}

/** The model behind the card's suggested value (2026-12-27): the saturating fit of the current version over its
 * judgments and the placed categories' values — computed on request, never saved (the fit script saves fits) */
export async function getSuggestionFit(): Promise<SuggestionFit | null> {
  const version = await prisma.scaleVersion.findFirst({ where: { isCurrent: true }, select: { id: true } });
  if (!version) return null;
  const [attributes, raw, judgments, ratings] = await Promise.all([
    prisma.scaleAttribute.findMany({ where: { versionId: version.id }, select: { key: true, nominal: true, levels: { select: { ordinal: true } } } }),
    prisma.scaleProfile.findMany({ where: { versionId: version.id }, select: { id: true, kind: true, label: true, vignette: true, sortOrder: true, categoryId: true, details: true, levels: { select: { attribute: { select: { key: true } }, level: { select: { ordinal: true } } } } } }),
    prisma.scaleJudgment.findMany({ where: { versionId: version.id }, orderBy: { createdAt: "asc" }, select: { id: true, round: true, leftProfileId: true, rightProfileId: true, choice: true, strength: true, repeatOfId: true } }),
    prisma.scaleRating.findMany({ where: { versionId: version.id }, orderBy: { createdAt: "asc" }, select: { id: true, profileId: true, value: true, repeatOfId: true, categoryId: true } }),
  ]);
  // the fit sees only the axes within their range (2027-01-01: Z beyond strain 2 stays stored, not counted)
  const profiles: ScaleProfileView[] = raw.map((p) => ({ id: p.id, kind: p.kind, label: p.label, vignette: p.vignette, sortOrder: p.sortOrder, levels: valuedLevels(Object.fromEntries(p.levels.map((l) => [l.attribute.key, l.level.ordinal]))) }));
  const units = raw.filter((p) => p.kind === "PLACED").map((p) => ({ profileId: p.id, categoryId: p.categoryId, details: p.details }));
  return buildSuggestionFit({ attributes, profiles, judgments, units, ratings });
}
