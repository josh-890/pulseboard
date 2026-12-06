"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import { getSpheresCatalog, type SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { createPhotoAct, deletePhotoAct, listPhotoActs, updatePhotoAct, type PhotoActInput, type PhotoActRow } from "@/lib/services/photo-act-service";
import { getRatingContext, type RatingContext } from "@/lib/services/photo-act-value-service";

// The rating card (ADR-0036 round 6, S3): the catalogue, the acts of a session and what previews their values;
// saving and deleting a photo act.

async function revalidateSession(sessionId: string) {
  revalidatePath(`/sessions/${sessionId}`);
  const sets = await prisma.setSession.findMany({ where: { sessionId }, select: { setId: true } });
  for (const { setId } of sets) revalidatePath(`/sets/${setId}`);
}

export async function getRatingCardDataAction(sessionId: string): Promise<
  { success: true; catalog: SpheresCatalog; acts: PhotoActRow[]; context: RatingContext } | { success: false; error: string }
> {
  return withTenantFromHeaders(async () => {
    try {
      const [catalog, acts, context] = await Promise.all([getSpheresCatalog(), listPhotoActs({ sessionId }), getRatingContext(sessionId)]);
      return { success: true as const, catalog, acts, context };
    } catch (err) {
      console.error("rating-card", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

export async function savePhotoActAction(id: string | null, input: PhotoActInput): Promise<{ success: true; act: PhotoActRow } | { success: false; error: string }> {
  return withTenantFromHeaders(async () => {
    try {
      const act = id ? await updatePhotoAct(id, input) : await createPhotoAct(input);
      await revalidateSession(input.sessionId);
      return { success: true as const, act };
    } catch (err) {
      console.error("rating-card", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

export async function deletePhotoActAction(id: string): Promise<{ success: boolean; error?: string }> {
  return withTenantFromHeaders(async () => {
    try {
      const act = await prisma.photoAct.findUnique({ where: { id }, select: { sessionId: true } });
      await deletePhotoAct(id);
      if (act) await revalidateSession(act.sessionId);
      return { success: true };
    } catch (err) {
      console.error("rating-card", err);
      return { success: false, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}
