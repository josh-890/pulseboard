"use server";

import { revalidatePath } from "next/cache";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import { createCategory, deleteCategory, mergeCategory, setPlacedExample, updateCategory, deleteJudgment, deleteRating, importCalibrationCollection, recordJudgment, removeCalibrationPhotos, restoreCalibrationPhotos, type RemovedPhoto, recordRating, recordRatings, reviseJudgment, setIssueAccepted, setLevelExample, setLevelTarget, setPlacedLevels, setPlacedWoman, setProfileReference } from "@/lib/services/scale-calibration-service";

// Scale calibration (2026-12-20): the stage's writes. No type exports from a "use server" file.

const PATH = "/atlas/intensity/calibration";

export async function recordJudgmentAction(input: { round: number; leftProfileId: string; rightProfileId: string; choice: number; strength: number | null; ms: number | null; repeatOfId: string | null; recommendedChoice: number | null; recommendedStrength: number | null }) {
  return withTenantFromHeaders(async () => {
    try {
      const { id } = await recordJudgment(input);
      return { success: true as const, id };
    } catch (err) {
      console.error("[scale-calibration] record failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not save the judgment" };
    }
  });
}

export async function deleteJudgmentAction(id: string) {
  return withTenantFromHeaders(async () => {
    try {
      await deleteJudgment(id);
      return { success: true as const };
    } catch (err) {
      console.error("[scale-calibration] undo failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not take the judgment back" };
    }
  });
}

export async function setProfileReferenceAction(profileId: string, templateId: string | null) {
  return withTenantFromHeaders(async () => {
    try {
      await setProfileReference(profileId, templateId);
      revalidatePath(PATH);
      return { success: true as const };
    } catch (err) {
      console.error("[scale-calibration] reference failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not set the reference" };
    }
  });
}

export async function reviseJudgmentAction(id: string, choice: number, strength: number | null, reason: string) {
  return withTenantFromHeaders(async () => {
    try {
      await reviseJudgment(id, choice, strength, reason);
      return { success: true as const };
    } catch (err) {
      console.error("[scale-calibration] revise failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not change the answer" };
    }
  });
}

export async function setIssueAcceptedAction(versionId: string, kind: string, key: string, accepted: boolean) {
  return withTenantFromHeaders(async () => {
    try {
      await setIssueAccepted(versionId, kind, key, accepted);
      return { success: true as const };
    } catch (err) {
      console.error("[scale-calibration] accept failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not mark the contradiction" };
    }
  });
}

export async function recordRatingAction(input: { profileId: string; value: number; ms: number | null; repeatOfId: string | null }) {
  return withTenantFromHeaders(async () => {
    try {
      const { id, categoryId } = await recordRating(input);
      return { success: true as const, id, categoryId };
    } catch (err) {
      console.error("[scale-calibration] rating failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not save the value" };
    }
  });
}

export async function recordRatingsAction(inputs: { profileId: string; value: number }[]) {
  return withTenantFromHeaders(async () => {
    try {
      const ratings = await recordRatings(inputs);
      return { success: true as const, ratings };
    } catch (err) {
      console.error("[scale-calibration] ratings failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not save the values" };
    }
  });
}

export async function deleteRatingAction(id: string) {
  return withTenantFromHeaders(async () => {
    try {
      await deleteRating(id);
      return { success: true as const };
    } catch (err) {
      console.error("[scale-calibration] rating undo failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not take the value back" };
    }
  });
}

export async function setPlacedLevelsAction(profileId: string, levels: Record<string, number>) {
  return withTenantFromHeaders(async () => {
    try {
      const r = await setPlacedLevels(profileId, levels);
      return { success: true as const, dropped: r.dropped, levels: r.levels, rule: r.rule };
    } catch (err) {
      console.error("[scale-calibration] levels failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not correct the levels" };
    }
  });
}

export async function setLevelTargetAction(levelId: string, target: number | null) {
  return withTenantFromHeaders(async () => {
    try {
      await setLevelTarget(levelId, target);
      return { success: true as const };
    } catch (err) {
      console.error("[scale-calibration] level target failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not set the target" };
    }
  });
}

export async function setLevelExampleAction(profileId: string, attributeKey: string, anchor: string | null) {
  return withTenantFromHeaders(async () => {
    try {
      const example = await setLevelExample(profileId, attributeKey, anchor);
      return { success: true as const, example };
    } catch (err) {
      console.error("[scale-calibration] level example failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not mark the example" };
    }
  });
}

export async function importCalibrationCollectionAction() {
  return withTenantFromHeaders(async () => {
    try {
      const { added } = await importCalibrationCollection();
      revalidatePath(PATH);
      return { success: true as const, added };
    } catch (err) {
      console.error("[scale-calibration] import failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not take the photos" };
    }
  });
}

export async function removeCalibrationPhotosAction(profileIds: string[], confirmWorked: boolean) {
  return withTenantFromHeaders(async () => {
    try {
      const r = await removeCalibrationPhotos(profileIds, confirmWorked);
      revalidatePath(PATH);
      return { success: true as const, ...r };
    } catch (err) {
      console.error("[scale-calibration] remove photos failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not remove the photos" };
    }
  });
}

export async function restoreCalibrationPhotosAction(items: RemovedPhoto[]) {
  return withTenantFromHeaders(async () => {
    try {
      const r = await restoreCalibrationPhotos(items);
      revalidatePath(PATH);
      return { success: true as const, ...r };
    } catch (err) {
      console.error("[scale-calibration] restore photos failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not take the photos back" };
    }
  });
}

export async function setPlacedWomanAction(profileId: string, contributionId: string | null) {
  return withTenantFromHeaders(async () => {
    try {
      await setPlacedWoman(profileId, contributionId);
      return { success: true as const };
    } catch (err) {
      console.error("[scale-calibration] woman failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not set the woman" };
    }
  });
}

export async function createCategoryAction(name: string, boundaryId: string | null) {
  return withTenantFromHeaders(async () => {
    try {
      const category = await createCategory(name, boundaryId);
      return { success: true as const, category };
    } catch (err) {
      console.error("[scale-calibration] category failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not create the category" };
    }
  });
}

export async function updateCategoryAction(id: string, input: { name?: string; boundaryId?: string | null; description?: string | null }) {
  return withTenantFromHeaders(async () => {
    try {
      await updateCategory(id, input);
      return { success: true as const };
    } catch (err) {
      console.error("[scale-calibration] category update failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not change the category" };
    }
  });
}

export async function setPlacedExampleAction(profileId: string, input: { categoryId?: string | null; note?: string | null; details?: number | null }) {
  return withTenantFromHeaders(async () => {
    try {
      const adopted = await setPlacedExample(profileId, input);
      return { success: true as const, adopted };
    } catch (err) {
      console.error("[scale-calibration] example failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not save" };
    }
  });
}

export async function deleteCategoryAction(id: string) {
  return withTenantFromHeaders(async () => {
    try {
      await deleteCategory(id);
      return { success: true as const };
    } catch (err) {
      console.error("[scale-calibration] category delete failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not delete the category" };
    }
  });
}

export async function mergeCategoryAction(from: string, to: string) {
  return withTenantFromHeaders(async () => {
    try {
      const adopted = await mergeCategory(from, to);
      return { success: true as const, adopted };
    } catch (err) {
      console.error("[scale-calibration] category merge failed", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Could not merge the categories" };
    }
  });
}
