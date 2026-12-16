"use server";

import { revalidatePath } from "next/cache";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import type { Sphere } from "@/lib/intensity-spheres";
import type { EditActionResult } from "@/lib/intensity-spheres-editor";
import {
  createBoundary,
  createFilling,
  createStep,
  createStrand,
  deleteBoundary,
  deleteFilling,
  deleteStep,
  deleteStrand,
  getFillingUsage,
  getStepUsage,
  moveFilling,
  moveStep,
  moveStrand,
  updateBoundary,
  updateFilling,
  updateStep,
  updateStrand,
  createModifier,
  updateModifier,
  moveModifier,
  getModifierUsage,
  deleteModifier,
  createOption,
  updateOption,
  moveOption,
  getOptionUsage,
  deleteOption,
  createPreset,
  updatePreset,
  movePreset,
  deletePreset,
  updateStrandMatrix,
  updateStrandMatrixDefault,
  updateStrandAnchors,
  type PresetInput,
  type ModifierKind,
  type ModifierPatch,
  type OptionPatch,
  type StepPatch,
  type StrandPatch,
} from "@/lib/services/intensity-spheres-editor-service";
import { applySpheresImport, previewSpheresImport } from "@/lib/services/intensity-spheres-transfer-service";
import {
  createObject, createObjectGroup, deleteObject, deleteObjectGroup, getObjectUsage, moveObjectGroup, moveObjectsToGroup, renameObjectGroup, setObjectGroupParent,
  updateObject, updateObjectScale, type ObjectInput, type ObjectPatch,
} from "@/lib/services/intensity-objects-service";
import type { ObjectScale } from "@/lib/intensity-objects";
import {
  createAction, createExtraGroup, createExtraOption, createSite, deleteAction, deleteExtraGroup, deleteExtraOption, deleteSite, moveAction, moveExtraGroup,
  moveExtraOption, moveSite, removeSiteAction, setSiteAction, updateAction, updateConnectionBonus, updateExtraGroup, updateExtraOption, updateSite,
  createFamily, deleteFamily, moveFamily, removeSiteMeans, setSiteMeans, updateFamily,
  createMood, deleteMood, moveMood, removeMoodPoints, setMoodPoints, updateMood,
  createPlayedRole, deletePlayedRole, movePlayedRole, updatePlayedRole, type PlayedRolePatch,
  createSentenceName, deleteSentenceName, moveSentenceName, updateSentenceName, type NamePatch,
  createPose, deletePose, movePose, updatePose, type PosePatch,
  addMarkRow, createMark, deleteMark, moveMark, removeMarkRow, updateMark, updateMarkRow, type MarkPatch, type MarkRowPatch,
  setSiteActionMatrix,
  type ActionPatch, type ExtraGroupPatch, type ExtraOptionPatch, type FamilyPatch, type MoodPatch, type SitePatch,
} from "@/lib/services/intensity-contacts-editor-service";
import type { ConnectionBonus, SiteActionMatrix } from "@/lib/contact-value";
import { previewRederive, rederive, type RederiveChange } from "@/lib/services/scene-description-service";

// The spheres catalogue editor (ADR-0036 round 6, S4). Each action revalidates the whole app: values move everywhere.

async function run(fn: () => Promise<Partial<EditActionResult> | void>): Promise<EditActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      const out = (await fn()) ?? {};
      revalidatePath("/", "layout");
      return { success: true, ...out };
    } catch (e) {
      console.error("[spheres-editor]", e);
      const msg = e instanceof Error ? e.message : "Could not save";
      return { success: false, error: /Unique constraint/i.test(msg) ? "That name is taken" : msg.split("\n").at(-1) };
    }
  });
}

export async function createStrandAction(input: { sphere: Sphere; name: string; kind: "STEPS" | "OPENINGS" | "PLACES" }) {
  return run(async () => ({ id: (await createStrand(input)).id }));
}
export async function updateStrandAction(id: string, patch: StrandPatch) {
  return run(() => updateStrand(id, patch));
}
export async function moveStrandAction(id: string, dir: -1 | 1) {
  return run(() => moveStrand(id, dir));
}
export async function deleteStrandAction(id: string) {
  return run(() => deleteStrand(id));
}

export async function createStepAction(strandId: string, input: { code: string; name: string }) {
  return run(async () => ({ id: (await createStep(strandId, input)).id }));
}
export async function updateStepAction(id: string, patch: StepPatch) {
  return run(() => updateStep(id, patch));
}
export async function moveStepAction(id: string, toIndex: number) {
  return run(() => moveStep(id, toIndex));
}
export async function getStepUsageAction(id: string) {
  return run(async () => ({ usage: await getStepUsage(id) }));
}
export async function deleteStepAction(id: string, moveToId: string | null) {
  return run(() => deleteStep(id, moveToId));
}

export async function createBoundaryAction(input: { sphere: Sphere; value: number; title: string }) {
  return run(() => createBoundary(input));
}
export async function updateBoundaryAction(id: string, patch: { value?: number; title?: string; description?: string | null }) {
  return run(() => updateBoundary(id, patch));
}
export async function deleteBoundaryAction(id: string) {
  return run(() => deleteBoundary(id));
}

export async function createFillingAction(input: { name: string; loadPoints: number }) {
  return run(() => createFilling(input));
}
export async function updateFillingAction(id: string, patch: { name?: string; loadPoints?: number }) {
  return run(() => updateFilling(id, patch));
}
export async function moveFillingAction(id: string, dir: -1 | 1) {
  return run(() => moveFilling(id, dir));
}
export async function getFillingUsageAction(id: string) {
  return run(async () => ({ usage: await getFillingUsage(id) }));
}
export async function deleteFillingAction(id: string, moveToId: string | null) {
  return run(() => deleteFilling(id, moveToId));
}

export async function createModifierAction(strandId: string, input: { name: string; kind: ModifierKind }) {
  return run(async () => ({ id: (await createModifier(strandId, input)).id }));
}
export async function updateModifierAction(id: string, patch: ModifierPatch) {
  return run(() => updateModifier(id, patch));
}
export async function moveModifierAction(id: string, dir: -1 | 1) {
  return run(() => moveModifier(id, dir));
}
export async function getModifierUsageAction(id: string) {
  return run(async () => ({ usage: await getModifierUsage(id) }));
}
export async function deleteModifierAction(id: string) {
  return run(() => deleteModifier(id));
}

export async function createOptionAction(modifierId: string, input: { name: string; points: number }) {
  return run(async () => ({ id: (await createOption(modifierId, input)).id }));
}
export async function updateOptionAction(id: string, patch: OptionPatch) {
  return run(() => updateOption(id, patch));
}
export async function moveOptionAction(id: string, dir: -1 | 1) {
  return run(() => moveOption(id, dir));
}
export async function getOptionUsageAction(id: string) {
  return run(async () => ({ usage: await getOptionUsage(id) }));
}
export async function deleteOptionAction(id: string, moveToId: string | null) {
  return run(() => deleteOption(id, moveToId));
}

export async function createPresetAction(input: PresetInput) {
  return run(async () => ({ id: (await createPreset(input)).id }));
}
export async function updatePresetAction(id: string, patch: Partial<PresetInput>) {
  return run(() => updatePreset(id, patch));
}
export async function movePresetAction(id: string, dir: -1 | 1) {
  return run(() => movePreset(id, dir));
}
export async function deletePresetAction(id: string) {
  return run(() => deletePreset(id));
}

export async function updateStrandMatrixAction(id: string, matrix: number[][] | null) {
  return run(() => updateStrandMatrix(id, matrix));
}
export async function updateStrandMatrixDefaultAction(id: string, exposure: number, details: number) {
  return run(() => updateStrandMatrixDefault(id, exposure, details));
}
export async function updateStrandAnchorsAction(id: string, anchors: string[]) {
  return run(() => updateStrandAnchors(id, anchors));
}

async function readJson(form: FormData): Promise<unknown> {
  const file = form.get("file");
  if (!(file instanceof File)) throw new Error("No file");
  try {
    return JSON.parse(await file.text());
  } catch {
    throw new Error("The file is not JSON");
  }
}
export async function previewSpheresImportAction(form: FormData) {
  return withTenantFromHeaders(async () => {
    try {
      return { success: true as const, preview: await previewSpheresImport(await readJson(form)) };
    } catch (e) {
      return { success: false as const, error: e instanceof Error ? e.message : "Could not read the file" };
    }
  });
}
export async function applySpheresImportAction(form: FormData) {
  return run(async () => applySpheresImport(await readJson(form), String(form.get("fingerprint") ?? "")));
}

// ── Objects (2026-12-07) ──────────────────────────────────────────────────────
export async function createObjectAction(input: ObjectInput) {
  return run(async () => ({ id: (await createObject(input)).id }));
}
export async function updateObjectAction(id: string, patch: ObjectPatch) {
  return run(async () => (await updateObject(id, patch)) ?? {});
}
export async function getObjectUsageAction(id: string) {
  return run(async () => ({ usage: await getObjectUsage(id) }));
}
export async function deleteObjectAction(id: string, moveToId: string | null) {
  return run(() => deleteObject(id, moveToId));
}
export async function createObjectGroupAction(name: string, parentId: string | null = null) {
  return run(async () => ({ id: (await createObjectGroup(name, parentId)).id }));
}
export async function renameObjectGroupAction(id: string, name: string) {
  return run(() => renameObjectGroup(id, name));
}
export async function moveObjectGroupAction(id: string, dir: -1 | 1) {
  return run(() => moveObjectGroup(id, dir));
}
export async function setObjectGroupParentAction(id: string, parentId: string | null) {
  return run(() => setObjectGroupParent(id, parentId));
}
export async function moveObjectsToGroupAction(objectIds: string[], groupId: string | null) {
  return run(async () => { await moveObjectsToGroup(objectIds, groupId); });
}
export async function deleteObjectGroupAction(id: string) {
  return run(() => deleteObjectGroup(id));
}
export async function updateObjectScaleAction(scale: ObjectScale) {
  return run(() => updateObjectScale(scale));
}

// ── The contact model's catalogue (slice 4, 2026-12-09) ───────────────────────
export async function createSiteAction(input: { name: string; owner: "WOMAN" | "MAN" | "BOTH" }) {
  return run(async () => ({ id: (await createSite(input)).id }));
}
export async function updateSiteAction(id: string, patch: SitePatch) {
  return run(() => updateSite(id, patch));
}
export async function deleteSiteAction(id: string) {
  return run(() => deleteSite(id));
}
export async function moveSiteAction(id: string, dir: -1 | 1) {
  return run(() => moveSite(id, dir));
}
export async function createContactActionAction(name: string) {
  return run(async () => ({ id: (await createAction(name)).id }));
}
export async function updateContactActionAction(id: string, patch: ActionPatch) {
  return run(() => updateAction(id, patch));
}
export async function deleteContactActionAction(id: string) {
  return run(() => deleteAction(id));
}
export async function moveContactActionAction(id: string, dir: -1 | 1) {
  return run(() => moveAction(id, dir));
}
export async function setSiteActionAction(actionId: string, siteId: string, values: { points: number; pointsGiver: number | null }) {
  return run(() => setSiteAction(actionId, siteId, values));
}

export async function setSiteActionMatrixAction(actionId: string, siteId: string, matrix: SiteActionMatrix | null) {
  return run(() => setSiteActionMatrix(actionId, siteId, matrix));
}
export async function removeSiteActionAction(actionId: string, siteId: string) {
  return run(() => removeSiteAction(actionId, siteId));
}
export async function setSiteMeansAction(actionId: string, siteId: string, sizes: string[]) {
  return run(() => setSiteMeans(actionId, siteId, sizes));
}
export async function removeSiteMeansAction(actionId: string, siteId: string) {
  return run(() => removeSiteMeans(actionId, siteId));
}
// ── Action families (scene-description S1, 2026-12-14) ────────────────────────
export async function createFamilyAction(name: string) {
  return run(async () => ({ id: (await createFamily(name)).id }));
}
export async function updateFamilyAction(id: string, patch: FamilyPatch) {
  return run(() => updateFamily(id, patch));
}
export async function deleteFamilyAction(id: string) {
  return run(() => deleteFamily(id));
}
export async function moveFamilyAction(id: string, dir: -1 | 1) {
  return run(() => moveFamily(id, dir));
}
// ── Moods (scene-description S2c, 2026-12-14) ─────────────────────────────────
export async function createMoodAction(name: string) {
  return run(async () => ({ id: (await createMood(name)).id }));
}
export async function updateMoodAction(id: string, patch: MoodPatch) {
  return run(() => updateMood(id, patch));
}
export async function deleteMoodAction(id: string) {
  return run(() => deleteMood(id));
}
export async function moveMoodAction(id: string, dir: -1 | 1) {
  return run(() => moveMood(id, dir));
}
export async function setMoodPointsAction(moodId: string, strandId: string, values: { points: number | null; stepIds: string[] }) {
  return run(() => setMoodPoints(moodId, strandId, values));
}
export async function removeMoodPointsAction(moodId: string, strandId: string) {
  return run(() => removeMoodPoints(moodId, strandId));
}
// ── Stale descriptions (scene-description S2b, 2026-12-14) ────────────────────
export async function previewRederiveAction(): Promise<{ success: boolean; changes?: RederiveChange[]; error?: string }> {
  return withTenantFromHeaders(async () => {
    try {
      return { success: true, changes: await previewRederive() };
    } catch (e) {
      console.error("[spheres-editor] previewRederive", e);
      return { success: false, error: e instanceof Error ? e.message : "Could not compare" };
    }
  });
}
export async function rederiveAction() {
  return run(async () => { await rederive(); });
}
// ── Sentence names (scene-description S4b, 2026-12-15) ─────────────────────────
export async function createSentenceNameAction(name: string, actionId: string) {
  return run(async () => ({ id: (await createSentenceName(name, actionId)).id }));
}
export async function updateSentenceNameAction(id: string, patch: NamePatch) {
  return run(() => updateSentenceName(id, patch));
}
export async function deleteSentenceNameAction(id: string) {
  return run(() => deleteSentenceName(id));
}
export async function moveSentenceNameAction(id: string, dir: -1 | 1) {
  return run(() => moveSentenceName(id, dir));
}
// ── Pose names (2026-12-15) ──────────────────────────────────────────────────────
export async function createPoseAction(name: string) {
  return run(async () => ({ id: (await createPose(name)).id }));
}
export async function updatePoseAction(id: string, patch: PosePatch) {
  return run(() => updatePose(id, patch));
}
export async function deletePoseAction(id: string) {
  return run(() => deletePose(id));
}
export async function movePoseAction(id: string, dir: -1 | 1) {
  return run(() => movePose(id, dir));
}
// ── Played role pairs (scene-description S2a, 2026-12-14) ─────────────────────
export async function createPlayedRoleAction(sideA: string, sideB: string) {
  return run(async () => ({ id: (await createPlayedRole(sideA, sideB)).id }));
}
export async function updatePlayedRoleAction(id: string, patch: PlayedRolePatch) {
  return run(() => updatePlayedRole(id, patch));
}
export async function deletePlayedRoleAction(id: string) {
  return run(() => deletePlayedRole(id));
}
export async function movePlayedRoleAction(id: string, dir: -1 | 1) {
  return run(() => movePlayedRole(id, dir));
}
export async function createExtraGroupAction(actionId: string, name: string) {
  return run(async () => ({ id: (await createExtraGroup(actionId, name)).id }));
}
export async function updateExtraGroupAction(id: string, patch: ExtraGroupPatch) {
  return run(() => updateExtraGroup(id, patch));
}
export async function deleteExtraGroupAction(id: string) {
  return run(() => deleteExtraGroup(id));
}
export async function moveExtraGroupAction(id: string, dir: -1 | 1) {
  return run(() => moveExtraGroup(id, dir));
}
export async function createExtraOptionAction(groupId: string, name: string) {
  return run(async () => ({ id: (await createExtraOption(groupId, name)).id }));
}
export async function updateExtraOptionAction(id: string, patch: ExtraOptionPatch) {
  return run(() => updateExtraOption(id, patch));
}
export async function deleteExtraOptionAction(id: string) {
  return run(() => deleteExtraOption(id));
}
export async function moveExtraOptionAction(id: string, dir: -1 | 1) {
  return run(() => moveExtraOption(id, dir));
}
export async function updateConnectionBonusAction(b: ConnectionBonus) {
  return run(() => updateConnectionBonus(b));
}
// ── Person marks (2026-12-15) ──────────────────────────────────────────────────
export async function createMarkAction(name: string) {
  return run(async () => ({ id: (await createMark(name)).id }));
}
export async function updateMarkAction(id: string, patch: MarkPatch) {
  return run(() => updateMark(id, patch));
}
export async function deleteMarkAction(id: string) {
  return run(() => deleteMark(id));
}
export async function moveMarkAction(id: string, dir: -1 | 1) {
  return run(() => moveMark(id, dir));
}
export async function addMarkRowAction(markId: string, target: { strandId: string } | { siteId: string }) {
  return run(async () => ({ id: (await addMarkRow(markId, target)).id }));
}
export async function updateMarkRowAction(id: string, patch: MarkRowPatch) {
  return run(() => updateMarkRow(id, patch));
}
export async function removeMarkRowAction(id: string) {
  return run(() => removeMarkRow(id));
}

