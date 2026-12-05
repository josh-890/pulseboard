import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { poseTemplate, templateFigure, type Pt } from "@/lib/pose-figure";
import { diffVariant } from "@/lib/pose-variant";
import {
  createPoseSketch,
  deletePoseSketch,
  demoteBaseSketch,
  detachVariants,
  dismissPoseVariant,
  getTileFigures,
  listPoseDismissals,
  promoteToBaseSketch,
  setPoseSketchEmphasis,
  undismissPoseVariant,
  linkPoseSketch,
  listPoseSketches,
  setPrimaryPoseSketch,
  unlinkPoseSketch,
  updatePoseSketch,
} from "@/lib/services/pose-sketch-service";
import { mergeTagDefinitions } from "@/lib/services/tag-service";

// The pose sketch library (2026-12-05) against the DEV database; rows carry RUN.

const RUN = `psk${Date.now().toString(36)}`;
const tag = (k: string) => `${RUN}-${k}`;
let groupId = "";
let sessionId = "";
const sketches: string[] = [];

const primaryOf = async (tagId: string) =>
  (await prisma.poseSketchTag.findFirst({ where: { tagId, isPrimary: true }, select: { sketchId: true } }))?.sketchId ?? null;

async function sketch(tagIds: string[] = [], extra: { sourceMediaItemId?: string; name?: string } = {}) {
  const id = await createPoseSketch({ figure: templateFigure(0.75), tagIds, ...extra });
  sketches.push(id);
  return id;
}

beforeAll(async () => {
  const g = await prisma.tagGroup.create({ data: { name: `${RUN} group`, slug: RUN } });
  groupId = g.id;
  for (const k of ["a", "b", "c", "merge-src", "merge-dst", "sitting", "kneeling", "legs-apart", "arms-up"])
    await prisma.tagDefinition.create({ data: { id: tag(k), groupId, name: tag(k), slug: tag(k), nameNorm: tag(k) } });
  sessionId = (await prisma.session.create({ data: { name: `${RUN} session` } })).id;
});

afterAll(async () => {
  await prisma.poseSketch.deleteMany({ where: { parentId: { in: sketches } } });
  await prisma.poseSketch.deleteMany({ where: { id: { in: sketches } } });
  await prisma.poseSketchDismissal.deleteMany({ where: { tagId: { startsWith: RUN } } });
  await prisma.mediaItem.deleteMany({ where: { sessionId } });
  await prisma.session.delete({ where: { id: sessionId } });
  // A merge leaves the source's name as an alias on the target
  await prisma.tagAlias.deleteMany({ where: { tagDefinition: { groupId } } });
  await prisma.tagDefinition.deleteMany({ where: { groupId } });
  await prisma.tagGroup.delete({ where: { id: groupId } });
});

describe("links and the primary", () => {
  it("the first sketch of a tag is its primary; a second is linked behind it", async () => {
    const s1 = await sketch([tag("a"), tag("b")]);
    const s2 = await sketch([tag("a")]);
    expect(await primaryOf(tag("a"))).toBe(s1);
    expect(await primaryOf(tag("b"))).toBe(s1);
    expect((await listPoseSketches({ tagId: tag("a") })).map((s) => s.id).sort()).toEqual([s1, s2].sort());

    await setPrimaryPoseSketch(tag("a"), s2);
    expect(await primaryOf(tag("a"))).toBe(s2);
    expect((await getTileFigures([tag("a")]))[tag("a")]?.primary).toBeTruthy();

    // Unlinking the primary passes it on; deleting one too
    await unlinkPoseSketch(s2, tag("a"));
    expect(await primaryOf(tag("a"))).toBe(s1);
    await linkPoseSketch(s2, tag("a"));
    expect(await primaryOf(tag("a"))).toBe(s1);
    await setPrimaryPoseSketch(tag("a"), s2);
    await deletePoseSketch(s2);
    sketches.splice(sketches.indexOf(s2), 1);
    expect(await primaryOf(tag("a"))).toBe(s1);
  });

  it("links replaced as a whole on update; a sketch not linked cannot be made primary", async () => {
    const s = await sketch([tag("c")]);
    await updatePoseSketch(s, { tagIds: [tag("b")], name: "  Hand on knee  " });
    const row = (await listPoseSketches()).find((r) => r.id === s)!;
    expect(row.tags.map((t) => t.id)).toEqual([tag("b")]);
    expect(row.name).toBe("Hand on knee");
    expect(await primaryOf(tag("c"))).toBeNull();
    await expect(setPrimaryPoseSketch(tag("c"), s)).rejects.toThrow();
  });

  it("refuses what is not a figure; the figure keeps no photo of its own", async () => {
    await expect(createPoseSketch({ figure: { v: 1 } })).rejects.toThrow("Not a pose figure");
    const s = await createPoseSketch({ figure: { ...templateFigure(1), mediaItemId: "x" } });
    sketches.push(s);
    const stored = await prisma.poseSketch.findUniqueOrThrow({ where: { id: s } });
    expect((stored.figure as Record<string, unknown>).mediaItemId).toBeUndefined();
  });
});

describe("provenance and merges", () => {
  it("the sketch outlives its source photo", async () => {
    const m = await prisma.mediaItem.create({
      data: { sessionId, mediaType: "PHOTO", filename: `${RUN}.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 600, originalHeight: 900 },
    });
    const s = await sketch([], { sourceMediaItemId: m.id });
    await prisma.mediaItem.delete({ where: { id: m.id } });
    const row = await prisma.poseSketch.findUniqueOrThrow({ where: { id: s } });
    expect(row.sourceMediaItemId).toBeNull();
  });

  it("a tag merge moves its sketches and its group to the target", async () => {
    const s = await sketch([tag("merge-src")]);
    await updatePoseSketch(s, { baseTagId: tag("merge-src") });
    await mergeTagDefinitions([tag("merge-src")], tag("merge-dst"));
    expect(await primaryOf(tag("merge-dst"))).toBe(s);
    expect((await prisma.poseSketch.findUniqueOrThrow({ where: { id: s } })).baseTagId).toBe(tag("merge-dst"));
  });
});

describe("sketch sets: base sketches and live variants", () => {
  it("one base sketch per posture × view; a variant draws its base with its overrides, and follows a corrected base", async () => {
    const base = poseTemplate("sitting-front", 1);
    const b = await createPoseSketch({ figure: base, kind: "base", baseTagId: tag("sitting"), view: "front" });
    sketches.push(b);
    await expect(createPoseSketch({ figure: base, kind: "base", baseTagId: tag("sitting"), view: "front" })).rejects.toThrow(/already/);

    const ankle = base.joints.lAnkle as Pt;
    const edited = { ...base, joints: { ...base.joints, lAnkle: [ankle[0] + 0.2, ankle[1]] as Pt } };
    const v = await createPoseSketch({ figure: diffVariant(base, edited), kind: "variant", parentId: b, tagIds: [tag("legs-apart")] });
    sketches.push(v);
    const row = (await listPoseSketches({ tagId: tag("legs-apart") }))[0];
    expect(row.kind).toBe("variant");
    expect(row.baseTagId).toBe(tag("sitting"));
    expect(row.view).toBe("front");
    expect(row.figure.joints.lAnkle?.[0]).toBeCloseTo(ankle[0] + 0.2, 4);

    // The base's right arm is corrected: the variant follows
    const wrist = base.joints.rWrist as Pt;
    await updatePoseSketch(b, { figure: { ...base, joints: { ...base.joints, rWrist: [wrist[0], wrist[1] + 0.05] } } });
    const after = (await listPoseSketches({ tagId: tag("legs-apart") }))[0];
    expect(after.figure.joints.rWrist?.[1]).toBeCloseTo(wrist[1] + 0.05, 4);

    // The tile follows the chosen base: byBase keyed by the variant's posture
    const tiles = (await getTileFigures([tag("legs-apart")]))[tag("legs-apart")];
    expect(tiles.byBase[tag("sitting")]).toBeTruthy();
    expect(tiles.primary).toBeTruthy();

    // A base with variants cannot go; detaching makes them free with their whole figure
    await expect(deletePoseSketch(b)).rejects.toThrow(/variant/);
    await expect(demoteBaseSketch(b)).rejects.toThrow(/variants/);
    expect(await detachVariants(b)).toBe(1);
    const freed = (await listPoseSketches({ tagId: tag("legs-apart") }))[0];
    expect(freed.kind).toBe("free");
    // Frozen as it was drawn last (the corrected base scaled it a little)
    expect(freed.figure.joints.lAnkle?.[0]).toBeCloseTo(after.figure.joints.lAnkle?.[0] ?? 0, 4);
    await demoteBaseSketch(b);
  });

  it("a free sketch in a group can be promoted to its base sketch", async () => {
    const f = await sketch([], {});
    await expect(promoteToBaseSketch(f, "side")).rejects.toThrow(/Base posture/);
    await updatePoseSketch(f, { baseTagId: tag("kneeling") });
    await promoteToBaseSketch(f, "side");
    const row = (await listPoseSketches()).find((s) => s.id === f);
    expect(row?.kind).toBe("base");
    expect(row?.view).toBe("side");
    await expect(updatePoseSketch(f, { baseTagId: tag("sitting") })).rejects.toThrow(/free sketch/);
  });

  it("emphasis: from the section unless set by hand", async () => {
    const s = await sketch([tag("arms-up")]);
    expect((await getTileFigures([tag("arms-up")]))[tag("arms-up")].primary?.emphasis).toEqual([]);
    await setPoseSketchEmphasis(s, tag("arms-up"), true, ["lArm", "bogus"]);
    expect((await getTileFigures([tag("arms-up")]))[tag("arms-up")].primary?.emphasis).toEqual(["lArm"]);
    await setPoseSketchEmphasis(s, tag("arms-up"), false, ["lArm"]);
    expect((await getTileFigures([tag("arms-up")]))[tag("arms-up")].primary?.emphasis).toEqual([]);
  });

  it("dismissals: doesn't fit, and back", async () => {
    await dismissPoseVariant(tag("sitting"), tag("arms-up"));
    await dismissPoseVariant(tag("sitting"), tag("arms-up"));
    expect((await listPoseDismissals())[tag("sitting")]).toEqual([tag("arms-up")]);
    await undismissPoseVariant(tag("sitting"), tag("arms-up"));
    expect((await listPoseDismissals())[tag("sitting")]).toBeUndefined();
  });
});
