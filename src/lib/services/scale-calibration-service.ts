import { prisma } from "@/lib/db";
import { getTemplateIndex, getTemplatePreviews } from "@/lib/services/description-template-service";
import { itemKey, type ScaleAttributeView, type ScaleJudgmentView, type ScaleProfileView } from "@/lib/scale-calibration";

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
};
export type CalibrationData = {
  version: { id: string; name: string; frozenAt: string | null } | null;
  attributes: ScaleAttributeView[];
  profiles: CalibrationProfile[];
  /** synthetic profile id → trade item key "S:2", "G:3+X:3" */
  itemOf: Record<string, string>;
  judgments: ScaleJudgmentView[];
  templates: { id: string; name: string; strand: string | null }[];
};

/** The current version, ready for the stage (reads only) */
export async function getCalibration(): Promise<CalibrationData> {
  const version = await prisma.scaleVersion.findFirst({ where: { isCurrent: true }, select: { id: true, name: true, frozenAt: true } });
  const templates = await getTemplateIndex();
  if (!version) return { version: null, attributes: [], profiles: [], itemOf: {}, judgments: [], templates };

  const [attributes, profiles, judgments] = await Promise.all([
    prisma.scaleAttribute.findMany({ where: { versionId: version.id }, orderBy: { sortOrder: "asc" }, select: { id: true, key: true, name: true, levels: { orderBy: { ordinal: "asc" }, select: { id: true, ordinal: true, name: true } } } }),
    prisma.scaleProfile.findMany({
      where: { versionId: version.id }, orderBy: [{ kind: "asc" }, { sortOrder: "asc" }],
      select: { id: true, kind: true, label: true, vignette: true, sortOrder: true, referenceTemplateId: true, referenceTemplate: { select: { name: true } },
        boundary: { select: { title: true, value: true } }, levels: { select: { attribute: { select: { key: true } }, level: { select: { ordinal: true } } } } },
    }),
    prisma.scaleJudgment.findMany({ where: { versionId: version.id }, orderBy: { createdAt: "asc" }, select: { id: true, round: true, leftProfileId: true, rightProfileId: true, choice: true, strength: true, repeatOfId: true } }),
  ]);

  const withPhotos = new Map(await Promise.all([...new Set(profiles.map((p) => p.referenceTemplateId).filter((x): x is string => !!x))]
    .map(async (t) => [t, (await getTemplatePreviews(t, 2)).photos.map((p) => ({ mediaItemId: p.mediaItemId, url: p.url, viewUrl: p.viewUrl }))] as const)));
  const itemOf: Record<string, string> = {};
  const out: CalibrationProfile[] = profiles.map((p) => {
    const levels = Object.fromEntries(p.levels.map((l) => [l.attribute.key, l.level.ordinal]));
    if (p.kind === "SYNTHETIC") { const k = itemKey(levels); if (k) itemOf[p.id] = k; }
    return {
      id: p.id, kind: p.kind, label: p.label, vignette: p.vignette, sortOrder: p.sortOrder, levels,
      boundaryTitle: p.boundary?.title ?? null, boundaryValue: p.boundary?.value ?? null,
      referenceTemplateId: p.referenceTemplateId, referenceName: p.referenceTemplate?.name ?? null,
      photos: p.referenceTemplateId ? withPhotos.get(p.referenceTemplateId) ?? [] : [],
    };
  });
  return { version: { ...version, frozenAt: version.frozenAt?.toISOString() ?? null }, attributes, profiles: out, itemOf, judgments, templates };
}

/** Records one judgment; the first one freezes the version */
export async function recordJudgment(input: { round: number; leftProfileId: string; rightProfileId: string; choice: number; strength: number | null; ms: number | null; repeatOfId: string | null }): Promise<{ id: string }> {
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

/** Takes back a judgment (the stage's undo) — the version stays frozen */
export async function deleteJudgment(id: string): Promise<void> {
  await prisma.scaleJudgment.delete({ where: { id } });
}

/** The reference shown with a profile in round 1 (null: none) */
export async function setProfileReference(profileId: string, templateId: string | null): Promise<void> {
  await prisma.scaleProfile.update({ where: { id: profileId }, data: { referenceTemplateId: templateId } });
}
