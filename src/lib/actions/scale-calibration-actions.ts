"use server";

import { revalidatePath } from "next/cache";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import { deleteJudgment, recordJudgment, setProfileReference } from "@/lib/services/scale-calibration-service";

// Scale calibration (2026-12-20): the stage's writes. No type exports from a "use server" file.

const PATH = "/atlas/intensity/calibration";

export async function recordJudgmentAction(input: { round: number; leftProfileId: string; rightProfileId: string; choice: number; strength: number | null; ms: number | null; repeatOfId: string | null }) {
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
