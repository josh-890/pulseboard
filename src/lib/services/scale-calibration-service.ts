import { prisma } from "@/lib/db";
import { getTemplateIndex, getTemplatePreviews, photoThumbs } from "@/lib/services/description-template-service";
import { itemKey, type ScaleRatingView, type ScaleAttributeView, type ScaleJudgmentView, type ScaleProfileView } from "@/lib/scale-calibration";

// Scale calibration (2026-12-20): the current version with its attributes, profiles and judgments, and the writes of
// the stage. A version is frozen at its first judgment: its attributes, levels and profiles (the synthetic trade-off
// items of round 2 included — made by the version's data script) stay as they are; references may still be chosen.

export type CalibrationPhoto = { mediaItemId: string; url: string; viewUrl: string };
export type CalibrationProfile = ScaleProfileView & {
  boundaryTitle: string | null;
  boundaryValue: number | null;
  referenceTemplateId: string | null;
  referenceName: string | null;
  photos: CalibrationPhoto[];
  /** the literature-based prior (0 … 10) and why — one reason per line */
  priorValue: number | null;
  priorRationale: string | null;
};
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
  /** contradictions marked intended: "CYCLE:<key>" … */
  accepted: string[];
  templates: { id: string; name: string; strand: string | null }[];
};

/** The current version, ready for the stage (reads only) */
export async function getCalibration(): Promise<CalibrationData> {
  const version = await prisma.scaleVersion.findFirst({ where: { isCurrent: true }, select: { id: true, name: true, frozenAt: true } });
  const templates = await getTemplateIndex();
  if (!version) return { version: null, attributes: [], profiles: [], itemOf: {}, judgments: [], ratings: [], landmarks: [], accepted: [], templates };

  const [attributes, profiles, judgments, accepted, ratings, lastFit] = await Promise.all([
    prisma.scaleAttribute.findMany({ where: { versionId: version.id }, orderBy: { sortOrder: "asc" }, select: { id: true, key: true, name: true, nominal: true, levels: { orderBy: { ordinal: "asc" }, select: { id: true, ordinal: true, name: true } } } }),
    prisma.scaleProfile.findMany({
      where: { versionId: version.id }, orderBy: [{ kind: "asc" }, { sortOrder: "asc" }],
      select: { id: true, kind: true, label: true, vignette: true, sortOrder: true, referenceTemplateId: true, priorValue: true, priorRationale: true, referenceTemplate: { select: { name: true } }, mediaItemId: true,
        boundary: { select: { title: true, value: true } }, levels: { select: { attribute: { select: { key: true } }, level: { select: { ordinal: true } } } } },
    }),
    prisma.scaleJudgment.findMany({ where: { versionId: version.id }, orderBy: { createdAt: "asc" }, select: { id: true, round: true, leftProfileId: true, rightProfileId: true, choice: true, strength: true, repeatOfId: true } }),
    prisma.scaleIssueAccepted.findMany({ where: { versionId: version.id }, select: { kind: true, key: true } }),
    prisma.scaleRating.findMany({ where: { versionId: version.id }, orderBy: { createdAt: "asc" }, select: { id: true, profileId: true, value: true, repeatOfId: true } }),
    prisma.scaleFit.findFirst({ orderBy: { createdAt: "desc" }, select: { result: true } }),
  ]);

  const withPhotos = new Map(await Promise.all([...new Set(profiles.map((p) => p.referenceTemplateId).filter((x): x is string => !!x))]
    .map(async (t) => [t, (await getTemplatePreviews(t, 2)).photos.map((p) => ({ mediaItemId: p.mediaItemId, url: p.url, viewUrl: p.viewUrl }))] as const)));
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
    };
  });
  // landmarks: the boundaries as the latest saved fit placed them (its rows carry label + profile value), else present
  const fitRows = ((lastFit?.result as { rows?: { label: string; profile: number | null }[] } | null)?.rows ?? []).filter((r) => typeof r.profile === "number" && Number.isFinite(r.profile));
  const landmarks = fitRows.length
    ? fitRows.map((r) => ({ label: r.label, value: Math.round(r.profile! * 10) / 10 }))
    : out.flatMap((p) => (p.kind === "BOUNDARY" && p.boundaryValue != null ? [{ label: p.label, value: p.boundaryValue }] : []));
  return { version: { ...version, frozenAt: version.frozenAt?.toISOString() ?? null }, attributes, profiles: out, itemOf, judgments, ratings, landmarks, accepted: accepted.map((a) => `${a.kind}:${a.key}`), templates };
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

/** A value set on the ruler for a placed profile (round 4, v2) */
export async function recordRating(input: { profileId: string; value: number; ms: number | null; repeatOfId: string | null }): Promise<{ id: string }> {
  if (!Number.isFinite(input.value) || input.value < 0 || input.value > 10) throw new Error("The value must lie on 0 … 10");
  const p = await prisma.scaleProfile.findUniqueOrThrow({ where: { id: input.profileId }, select: { versionId: true, kind: true } });
  if (p.kind !== "PLACED") throw new Error("Only placed profiles take a value");
  return prisma.scaleRating.create({ data: { versionId: p.versionId, profileId: input.profileId, value: Math.round(input.value * 10) / 10, ms: input.ms, repeatOfId: input.repeatOfId }, select: { id: true } });
}

/** Takes a value back (the stage's undo) */
export async function deleteRating(id: string): Promise<void> {
  await prisma.scaleRating.delete({ where: { id } });
}

/** The levels of a placed profile, as the user corrects them (key → ordinal; 0 or a missing key = none) */
export async function setPlacedLevels(profileId: string, levels: Record<string, number>): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const p = await tx.scaleProfile.findUniqueOrThrow({ where: { id: profileId }, select: { versionId: true, kind: true } });
    if (p.kind !== "PLACED") throw new Error("Only a placed profile's levels can be corrected");
    const attributes = await tx.scaleAttribute.findMany({ where: { versionId: p.versionId }, select: { id: true, key: true, levels: { select: { id: true, ordinal: true } } } });
    const rows = Object.entries(levels).flatMap(([k, o]) => {
      const a = attributes.find((x) => x.key === k);
      const l = a?.levels.find((x) => x.ordinal === o);
      if (!a || !l) throw new Error(`No level ${k}${o} in this version`);
      return o > 0 ? [{ profileId, attributeId: a.id, levelId: l.id }] : [];
    });
    await tx.scaleProfileLevel.deleteMany({ where: { profileId } });
    if (rows.length) await tx.scaleProfileLevel.createMany({ data: rows });
  });
}
