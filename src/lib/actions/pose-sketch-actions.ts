"use server";

import { revalidatePath } from "next/cache";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import { getComposerCatalog } from "@/lib/services/composer-service";
import {
  createPoseSketch,
  deletePoseSketch,
  demoteBaseSketch,
  getBaseSketch,
  detachVariants,
  dismissPoseVariant,
  listPoseDismissals,
  promoteToBaseSketch,
  setPoseSketchEmphasis,
  undismissPoseVariant,
  getPoseSketch,
  linkPoseSketch,
  listPoseSketches,
  setPrimaryPoseSketch,
  unlinkPoseSketch,
  updatePoseSketch,
  type PoseSketchInput,
} from "@/lib/services/pose-sketch-service";
import { basePostureIds, composerTagIds } from "@/lib/composer";
import type { SimpleActionResult } from "@/lib/types";

// The pose sketch library (2026-12-05). No type exports from a "use server" file.

function revalidateSketches() {
  revalidatePath("/settings/catalogs/composer");
  revalidatePath("/sets", "layout");
  revalidatePath("/sessions", "layout");
}

async function run(label: string, fn: () => Promise<unknown>): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await fn();
      revalidateSketches();
      return { success: true };
    } catch (err) {
      console.error(`[pose-sketch] ${label}`, err);
      return { success: false, error: err instanceof Error ? err.message : `Could not ${label}` };
    }
  });
}

export async function listPoseSketchesAction(tagId?: string) {
  return withTenantFromHeaders(() => listPoseSketches({ tagId }));
}

export async function getBaseSketchAction(baseTagId: string, view: "front" | "side") {
  return withTenantFromHeaders(() => getBaseSketch(baseTagId, view));
}

export async function getPoseSketchAction(id: string) {
  return withTenantFromHeaders(() => getPoseSketch(id));
}

/** What the save panel offers: the Composer's tags (to link) and its Base posture values (the groups) */
export async function getPoseSketchVocabularyAction(): Promise<{
  tags: { id: string; name: string; group: string }[];
  base: { id: string; name: string }[];
  parents: Record<string, string[]>;
}> {
  return withTenantFromHeaders(async () => {
    const catalog = await getComposerCatalog();
    const ids = [...composerTagIds(catalog)];
    return {
      tags: ids
        .map((id) => catalog.tags[id])
        .filter((t) => !!t)
        .map((t) => ({ id: t.id, name: t.name, group: catalog.groups[t.groupId]?.name ?? "" }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      base: basePostureIds(catalog).flatMap((id) => (catalog.tags[id] ? [{ id, name: catalog.tags[id].name }] : [])),
      parents: Object.fromEntries(ids.map((id) => [id, catalog.tags[id]?.parentIds ?? []])),
    };
  });
}

export async function createPoseSketchAction(input: PoseSketchInput): Promise<SimpleActionResult & { id?: string }> {
  let id: string | undefined;
  const r = await run("save the sketch", async () => {
    id = await createPoseSketch(input);
  });
  return { ...r, id };
}

export async function updatePoseSketchAction(id: string, input: Partial<PoseSketchInput>): Promise<SimpleActionResult> {
  return run("save the sketch", () => updatePoseSketch(id, input));
}

export async function deletePoseSketchAction(id: string): Promise<SimpleActionResult> {
  return run("delete the sketch", () => deletePoseSketch(id));
}

export async function linkPoseSketchAction(sketchId: string, tagId: string): Promise<SimpleActionResult> {
  return run("link the sketch", () => linkPoseSketch(sketchId, tagId));
}

export async function unlinkPoseSketchAction(sketchId: string, tagId: string): Promise<SimpleActionResult> {
  return run("unlink the sketch", () => unlinkPoseSketch(sketchId, tagId));
}

export async function promoteToBaseSketchAction(id: string, view: "front" | "side"): Promise<SimpleActionResult> {
  return run("make it the base sketch", () => promoteToBaseSketch(id, view));
}

export async function demoteBaseSketchAction(id: string): Promise<SimpleActionResult> {
  return run("make it a free sketch", () => demoteBaseSketch(id));
}

export async function detachVariantsAction(baseId: string): Promise<SimpleActionResult> {
  return run("detach the variants", () => detachVariants(baseId));
}

export async function setPoseSketchEmphasisAction(sketchId: string, tagId: string, manual: boolean, parts: string[]): Promise<SimpleActionResult> {
  return run("save the emphasis", () => setPoseSketchEmphasis(sketchId, tagId, manual, parts));
}

export async function dismissPoseVariantAction(baseTagId: string, tagId: string): Promise<SimpleActionResult> {
  return run("hide the placeholder", () => dismissPoseVariant(baseTagId, tagId));
}

export async function undismissPoseVariantAction(baseTagId: string, tagId: string): Promise<SimpleActionResult> {
  return run("show the placeholder", () => undismissPoseVariant(baseTagId, tagId));
}

export async function listPoseDismissalsAction(): Promise<Record<string, string[]>> {
  return withTenantFromHeaders(() => listPoseDismissals());
}

export async function setPrimaryPoseSketchAction(tagId: string, sketchId: string): Promise<SimpleActionResult> {
  return run("make it the tile's sketch", () => setPrimaryPoseSketch(tagId, sketchId));
}
