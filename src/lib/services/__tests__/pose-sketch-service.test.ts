import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { templateFigure } from "@/lib/pose-figure";
import {
  createPoseSketch,
  deletePoseSketch,
  getPrimaryFigures,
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
  for (const k of ["a", "b", "c", "merge-src", "merge-dst"])
    await prisma.tagDefinition.create({ data: { id: tag(k), groupId, name: tag(k), slug: tag(k), nameNorm: tag(k) } });
  sessionId = (await prisma.session.create({ data: { name: `${RUN} session` } })).id;
});

afterAll(async () => {
  await prisma.poseSketch.deleteMany({ where: { id: { in: sketches } } });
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
    expect((await getPrimaryFigures([tag("a")]))[tag("a")]).toBeTruthy();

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
