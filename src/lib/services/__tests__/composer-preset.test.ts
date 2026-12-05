import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { deleteComposerPreset, getComposerPresets, saveComposerPreset } from "@/lib/services/composer-preset-service";

// Composer presets (ADR-0042, S6) against the DEV database; names carry RUN.

const RUN = `cpr${Date.now().toString(36)}`;

afterAll(async () => {
  await prisma.composerPreset.deleteMany({ where: { name: { startsWith: RUN } } });
});

describe("composer presets", () => {
  it("saves, replaces by name, drops deleted tags on read, deletes", async () => {
    const [a, b] = await prisma.tagDefinition.findMany({ take: 2, select: { id: true }, orderBy: { id: "asc" } });
    await expect(saveComposerPreset(`${RUN} empty`, { adds: [], removes: [] })).rejects.toThrow(/empty/);
    await expect(saveComposerPreset("  ", { adds: [a.id], removes: [] })).rejects.toThrow(/name/);
    const p = await saveComposerPreset(`${RUN} base`, { adds: [a.id, a.id], removes: [a.id, b.id] });
    expect(p).toMatchObject({ adds: [a.id], removes: [b.id] }); // deduped; never add and remove the same tag
    await saveComposerPreset(`${RUN} base`, { adds: [b.id], removes: [] });
    await prisma.composerPreset.update({ where: { id: p.id }, data: { adds: [b.id, "gone-tag-id"] } });
    const mine = (await getComposerPresets()).filter((x) => x.name.startsWith(RUN));
    expect(mine).toEqual([{ id: p.id, name: `${RUN} base`, adds: [b.id], removes: [], sketchId: null, figure: null }]);
    await deleteComposerPreset(p.id);
    expect((await getComposerPresets()).some((x) => x.id === p.id)).toBe(false);
  });
});

describe("a preset's sketch (2026-12-06)", () => {
  it("shows a sketch's figure, outlives the sketch, keeps it when re-saved", async () => {
    const { createPoseSketch } = await import("@/lib/services/pose-sketch-service");
    const { setComposerPresetSketch } = await import("@/lib/services/composer-preset-service");
    const { templateFigure } = await import("@/lib/pose-figure");
    const tag = (await prisma.tagDefinition.findFirst({ select: { id: true } }))!.id;
    const p = await saveComposerPreset(`${RUN} sketched`, { adds: [tag], removes: [] });
    expect(p.figure).toBeNull();
    const sketchId = await createPoseSketch({ figure: templateFigure(1), name: `${RUN} sketch` });
    const withSketch = await setComposerPresetSketch(p.id, sketchId);
    expect(withSketch.sketchId).toBe(sketchId);
    expect(withSketch.figure?.v).toBe(2);
    // Saving the same name again keeps the sketch
    expect((await saveComposerPreset(`${RUN} sketched`, { adds: [tag], removes: [] })).sketchId).toBe(sketchId);
    await prisma.poseSketch.delete({ where: { id: sketchId } });
    const after = (await getComposerPresets()).find((x) => x.id === p.id);
    expect(after?.sketchId).toBeNull();
    expect(after?.figure).toBeNull();
    await deleteComposerPreset(p.id);
  });
});
