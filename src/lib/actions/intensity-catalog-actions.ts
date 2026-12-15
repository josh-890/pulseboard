"use server";

import { withTenantFromHeaders } from "@/lib/tenant-context";
import { revalidatePath } from "next/cache";
import {
  updateIntensityScaleStep,
  createIntensityBoundary,
  updateIntensityBoundary,
  deleteIntensityBoundary,
  createIntensityScenario,
  renameIntensityScenario,
  deleteIntensityScenario,
  moveIntensityScenario,
  createIntensityAct,
  updateIntensityAct,
  deleteIntensityAct,
  getIntensityActUsage,
  setIntensityMax,
  setIntensityModel,
  setIntensityGroupScenariosOff,
  setIntensityExtraScenariosOff,
  moveIntensityActs,
  createIntensityExtraGroup,
  renameIntensityExtraGroup,
  deleteIntensityExtraGroup,
  createIntensityExtra,
  updateIntensityExtra,
  deleteIntensityExtra,
  createIntensitySign,
  updateIntensitySign,
  deleteIntensitySign,
  createIntensitySignGroup,
  renameIntensitySignGroup,
  deleteIntensitySignGroup,
  createIntensityActlet,
  updateIntensityActlet,
  moveIntensityActlet,
  setIntensityActletTags,
  getIntensityActletUsage,
  deleteIntensityActlet,
  createIntensityActletGroup,
  renameIntensityActletGroup,
  deleteIntensityActletGroup,
  previewActToActlet,
  convertActToActlet,
  previewActMerge,
  mergeIntensityActs,
  copyIntensityActToScenario,
  setIntensityActletGroupSide,
  setIntensityActletGroupPartner,
  createIntensityLadder,
  updateIntensityLadder,
  setIntensityActExposureAnchors,
  moveIntensityLadder,
  deleteIntensityLadder,
  setIntensityActsLadder,
  previewFoldPair,
  foldPairIntoSides,
  setRelationshipRoleIntensityExtra,
} from "@/lib/services/intensity-catalog-service";
import type { IntensityActPlace } from "@/lib/services/intensity-catalog-service";
import {
  applyCatalogImport,
  previewCatalogImport,
  type CatalogImportPreview,
} from "@/lib/services/intensity-catalog-transfer-service";
import type { SimpleActionResult } from "@/lib/types";

// The intensity catalog editor (ADR-0036). Every action revalidates the
// settings page; people and sessions read the catalog fresh on render.

async function run(fn: () => Promise<unknown>): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await fn();
      revalidatePath("/settings/catalogs/intensity");
      return { success: true };
    } catch (err) {
      console.error("intensity catalog", err);
      const message = err instanceof Error ? err.message : "Unexpected error";
      return { success: false, error: message.includes("Unique constraint") ? "That name is already taken." : message };
    }
  });
}

export async function updateIntensityScaleStepAction(value: number, data: { title?: string; description?: string }) {
  return run(() => updateIntensityScaleStep(value, data));
}

/** Boundaries between levels (2026-10-23) */
/** Returns the new boundary's id, so its panel can open right away */
export async function createIntensityBoundaryAction(
  value: number,
  title: string,
  description?: string | null,
): Promise<SimpleActionResult & { id?: string }> {
  let id: string | undefined;
  const result = await run(async () => {
    id = (await createIntensityBoundary(value, title, description)).id;
  });
  return { ...result, id };
}
export async function updateIntensityBoundaryAction(id: string, data: { title?: string; description?: string | null; value?: number }) {
  return run(() => updateIntensityBoundary(id, data));
}
export async function deleteIntensityBoundaryAction(id: string) {
  return run(() => deleteIntensityBoundary(id));
}

export async function createIntensityScenarioAction(name: string) {
  return run(() => createIntensityScenario(name));
}
export async function renameIntensityScenarioAction(id: string, name: string) {
  return run(() => renameIntensityScenario(id, name));
}
export async function deleteIntensityScenarioAction(id: string) {
  return run(() => deleteIntensityScenario(id));
}
export async function moveIntensityScenarioAction(id: string, direction: -1 | 1) {
  return run(() => moveIntensityScenario(id, direction));
}

export async function createIntensityActAction(scenarioId: string, name: string, level: number) {
  return run(() => createIntensityAct(scenarioId, name, level));
}
export async function updateIntensityActAction(
  id: string,
  data: { name?: string; description?: string | null; level?: number },
) {
  return run(() => updateIntensityAct(id, data));
}
/** Where an extra group's extras — or an extra without a group — do not count (2026-10-23) */
export async function setIntensityGroupScenariosOffAction(groupId: string, scenarioIds: string[]) {
  return run(() => setIntensityGroupScenariosOff(groupId, scenarioIds));
}
export async function setIntensityExtraScenariosOffAction(extraId: string, scenarioIds: string[]) {
  return run(() => setIntensityExtraScenariosOff(extraId, scenarioIds));
}

/** The top of the scale (2026-10-23); people and sessions re-rate on their next render */
export async function setIntensityMaxAction(max: number) {
  return run(() => setIntensityMax(max));
}
/** Which model the views read — to the spheres after the migration (ADR-0036 round 6, S5) */
export async function setIntensityModelAction(model: "acts" | "spheres" | "description"): Promise<SimpleActionResult & { values?: number }> {
  return withTenantFromHeaders(async () => {
    try {
      const { values } = await setIntensityModel(model);
      revalidatePath("/", "layout");
      return { success: true, values };
    } catch (err) {
      console.error("intensity model", err);
      return { success: false, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

/** Where an act is ticked — read when its panel opens */
export async function getIntensityActUsageAction(actId: string) {
  return withTenantFromHeaders(() => getIntensityActUsage(actId));
}
/** Drag on the board: acts into a cell (scenario × level), before an act or at the end */
export async function moveIntensityActsAction(ids: string[], to: IntensityActPlace) {
  return run(() => moveIntensityActs(ids, to));
}
export async function deleteIntensityActAction(id: string) {
  return run(() => deleteIntensityAct(id));
}

export async function createIntensityExtraGroupAction(name: string) {
  return run(() => createIntensityExtraGroup(name));
}
export async function renameIntensityExtraGroupAction(id: string, name: string) {
  return run(() => renameIntensityExtraGroup(id, name));
}
export async function deleteIntensityExtraGroupAction(id: string) {
  return run(() => deleteIntensityExtraGroup(id));
}

// Signs (2026-11-30)
export async function createIntensitySignAction(name: string, points: number, groupId: string | null) {
  return run(() => createIntensitySign(name, points, groupId));
}
export async function updateIntensitySignAction(
  id: string,
  data: { name?: string; points?: number; description?: string | null; groupId?: string | null },
) {
  return run(() => updateIntensitySign(id, data));
}
export async function deleteIntensitySignAction(id: string) {
  return run(() => deleteIntensitySign(id));
}
export async function createIntensitySignGroupAction(name: string) {
  return run(() => createIntensitySignGroup(name));
}
export async function renameIntensitySignGroupAction(id: string, name: string) {
  return run(() => renameIntensitySignGroup(id, name));
}
export async function deleteIntensitySignGroupAction(id: string) {
  return run(() => deleteIntensitySignGroup(id));
}

export async function createIntensityExtraAction(name: string, points: number, groupId: string | null) {
  return run(() => createIntensityExtra(name, points, groupId));
}
export async function updateIntensityExtraAction(
  id: string,
  data: { name?: string; points?: number; groupId?: string | null; placeAsSignId?: string | null },
) {
  return run(() => updateIntensityExtra(id, data));
}
export async function deleteIntensityExtraAction(id: string) {
  return run(() => deleteIntensityExtra(id));
}


// ─── Export / import (2026-10-26) ─────────────────────────────────────────────

const MAX_FILE_BYTES = 5 * 1024 * 1024;

async function fileBuffer(form: FormData): Promise<Buffer> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) throw new Error("Choose an Excel file (.xlsx).");
  if (file.size > MAX_FILE_BYTES) throw new Error("The file is larger than 5 MB — that is not a catalog.");
  return Buffer.from(await file.arrayBuffer());
}

/** What the file would change — nothing is written */
export async function previewIntensityCatalogImportAction(
  form: FormData,
): Promise<{ success: true; preview: CatalogImportPreview } | { success: false; error: string }> {
  return withTenantFromHeaders(async () => {
    try {
      return { success: true as const, preview: await previewCatalogImport(await fileBuffer(form)) };
    } catch (err) {
      console.error("intensity catalog import preview", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

/** Applies the file the preview showed, if the catalog is still as it was then */
export async function applyIntensityCatalogImportAction(form: FormData) {
  return run(async () => {
    const fingerprint = form.get("fingerprint");
    if (typeof fingerprint !== "string") throw new Error("Open the preview first.");
    await applyCatalogImport(await fileBuffer(form), fingerprint);
  });
}

// ─── Actlets (2026-11-29) ────────────────────────────────────────────────────

export async function createIntensityActletAction(actId: string, name: string, points: number, groupId: string | null = null) {
  return run(() => createIntensityActlet(actId, name, points, groupId));
}
export async function updateIntensityActletAction(
  id: string,
  data: { name?: string; description?: string | null; points?: number; groupId?: string | null; notWithMan?: boolean },
) {
  return run(() => updateIntensityActlet(id, data));
}
export async function moveIntensityActletAction(id: string, direction: -1 | 1) {
  return run(() => moveIntensityActlet(id, direction));
}
export async function setIntensityActletTagsAction(id: string, tagDefinitionIds: string[]) {
  return run(() => setIntensityActletTags(id, tagDefinitionIds));
}
/** What deleting an actlet would take with it — read before asking */
export async function getIntensityActletUsageAction(id: string) {
  return withTenantFromHeaders(() => getIntensityActletUsage(id));
}
export async function deleteIntensityActletAction(id: string) {
  return run(() => deleteIntensityActlet(id));
}
export async function createIntensityActletGroupAction(actId: string, name: string) {
  return run(() => createIntensityActletGroup(actId, name));
}
export async function renameIntensityActletGroupAction(id: string, name: string) {
  return run(() => renameIntensityActletGroup(id, name));
}
export async function deleteIntensityActletGroupAction(id: string) {
  return run(() => deleteIntensityActletGroup(id));
}

/** What making an act an actlet of another would move — read before asking */
export async function previewActToActletAction(fromActId: string, toActId: string) {
  return withTenantFromHeaders(async () => {
    try {
      return { success: true as const, preview: await previewActToActlet(fromActId, toActId) };
    } catch (err) {
      return { success: false as const, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}
/** Makes an act an actlet of another — its ticks and photos move along, the act goes */
export async function convertActToActletAction(fromActId: string, toActId: string, name: string, points: number) {
  return run(() => convertActToActlet(fromActId, toActId, name, points));
}

/** What merging an act into another would move (2026-11-30) */
export async function previewActMergeAction(fromActId: string, intoActId: string) {
  return withTenantFromHeaders(async () => {
    try {
      return { success: true as const, preview: await previewActMerge(fromActId, intoActId) };
    } catch (err) {
      return { success: false as const, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}
/** Merges an act into another — ticks, photos and anchors move along, the act goes */
/** Copies an act into another column (2026-12-05) — structure only, never ticks */
export async function copyIntensityActToScenarioAction(actId: string, scenarioId: string) {
  return run(() => copyIntensityActToScenario(actId, scenarioId));
}

export async function mergeIntensityActsAction(fromActId: string, intoActId: string) {
  return run(() => mergeIntensityActs(fromActId, intoActId));
}

export async function setIntensityActletGroupSideAction(id: string, isSide: boolean) {
  return run(() => setIntensityActletGroupSide(id, isSide));
}

export async function setIntensityActletGroupPartnerAction(id: string, isPartner: boolean) {
  return run(() => setIntensityActletGroupPartner(id, isPartner));
}
/** What folding a giving / receiving pair into one act with sides would move */
export async function previewFoldPairAction(actId: string) {
  return withTenantFromHeaders(async () => {
    try {
      return { success: true as const, preview: await previewFoldPair(actId) };
    } catch (err) {
      return { success: false as const, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}
export async function foldPairIntoSidesAction(actId: string) {
  return run(() => foldPairIntoSides(actId));
}

// ─── Ladders (2026-12-01) ────────────────────────────────────────────────────

export async function createIntensityLadderAction(name: string, color: string) {
  return run(() => createIntensityLadder(name, color));
}

export async function updateIntensityLadderAction(
  id: string,
  data: { name?: string; color?: string; presentation?: boolean; presentationMatrix?: number[][] | null; exposureAnchors?: string[] | null },
) {
  return run(() => updateIntensityLadder(id, data));
}

/** An act's own Exposure anchors (2026-12-04) — null: its ladder's */
export async function setIntensityActExposureAnchorsAction(id: string, anchors: string[] | null) {
  return run(() => setIntensityActExposureAnchors(id, anchors));
}

export async function moveIntensityLadderAction(id: string, direction: -1 | 1) {
  return run(() => moveIntensityLadder(id, direction));
}

export async function deleteIntensityLadderAction(id: string) {
  return run(() => deleteIntensityLadder(id));
}

export async function setIntensityActsLadderAction(actIds: string[], ladderId: string | null) {
  return run(() => setIntensityActsLadder(actIds, ladderId));
}

export async function setRelationshipRoleIntensityExtraAction(roleId: string, extraId: string | null) {
  return run(() => setRelationshipRoleIntensityExtra(roleId, extraId));
}
