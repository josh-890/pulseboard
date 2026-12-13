"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import { getSpheresCatalog, type SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { createPhotoAct, createPhotoActs, deletePhotoAct, deletePhotoActs, listPhotoActs, updatePhotoAct, updatePhotoActs, type PhotoActInput, type PhotoActRow } from "@/lib/services/photo-act-service";
import { getRatingContext, type RatingContext } from "@/lib/services/photo-act-value-service";
import { getPhotoFraming, setPhotoFraming } from "@/lib/services/photo-framing-service";
import type { FramingTag } from "@/lib/framing";

// The rating card (ADR-0036 round 6, S3): the catalogue, the acts of a session and what previews their values;
// saving and deleting a photo act.

/** `quiet` (the viewer's rating panel, 2026-12-10): nothing is revalidated — any revalidatePath in an action re-renders
 * the whole current page into its answer (Next.js), seconds per save; the panel reads the page again once it closes */
async function revalidateSession(sessionId: string, quiet = false) {
  if (quiet) return;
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

export async function savePhotoActAction(id: string | null, input: PhotoActInput, opts: { quiet?: boolean } = {}): Promise<{ success: true; act: PhotoActRow } | { success: false; error: string }> {
  return withTenantFromHeaders(async () => {
    try {
      const act = id ? await updatePhotoAct(id, input) : await createPhotoAct(input);
      await revalidateSession(input.sessionId, opts.quiet);
      return { success: true as const, act };
    } catch (err) {
      console.error("rating-card", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

export async function deletePhotoActAction(id: string, opts: { quiet?: boolean } = {}): Promise<{ success: boolean; error?: string }> {
  return withTenantFromHeaders(async () => {
    try {
      const act = await prisma.photoAct.findUnique({ where: { id }, select: { sessionId: true } });
      await deletePhotoAct(id);
      if (act) await revalidateSession(act.sessionId, opts.quiet);
      return { success: true };
    } catch (err) {
      console.error("rating-card", err);
      return { success: false, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

/** The same act on each of several photos (the gallery panel) */
export async function savePhotoActsAction(inputs: PhotoActInput[]): Promise<{ success: true; acts: PhotoActRow[] } | { success: false; error: string }> {
  return withTenantFromHeaders(async () => {
    try {
      const acts = await createPhotoActs(inputs);
      for (const sessionId of new Set(inputs.map((i) => i.sessionId))) await revalidateSession(sessionId);
      return { success: true as const, acts };
    } catch (err) {
      console.error("rating-card", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

/** The same act on several photos, changed together (2026-12-10) */
export async function updatePhotoActsAction(changes: { id: string; input: PhotoActInput }[]): Promise<{ success: true; acts: PhotoActRow[] } | { success: false; error: string }> {
  return withTenantFromHeaders(async () => {
    try {
      const acts = await updatePhotoActs(changes);
      for (const sessionId of new Set(changes.map((c) => c.input.sessionId))) await revalidateSession(sessionId);
      return { success: true as const, acts };
    } catch (err) {
      console.error("rating-card", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

export async function deletePhotoActsAction(ids: string[]): Promise<{ success: boolean; error?: string }> {
  return withTenantFromHeaders(async () => {
    try {
      const sessions = await prisma.photoAct.findMany({ where: { id: { in: ids } }, distinct: ["sessionId"], select: { sessionId: true } });
      await deletePhotoActs(ids);
      for (const { sessionId } of sessions) await revalidateSession(sessionId);
      return { success: true };
    } catch (err) {
      console.error("rating-card", err);
      return { success: false, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

/** The acts of a session with their cached values — the gallery panel's peaks and grouped list (S5b) */
export async function getSessionPhotoActsAction(sessionId: string): Promise<{ success: true; acts: PhotoActRow[] } | { success: false; error: string }> {
  return withTenantFromHeaders(async () => {
    try {
      return { success: true as const, acts: await listPhotoActs({ sessionId }) };
    } catch (err) {
      console.error("rating-card", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

/** The photo's framing tag and the Framing vocabulary — the card's Details ↔ Framing hints (2026-12-13) */
export async function getPhotoFramingAction(mediaItemId: string): Promise<{ tags: FramingTag[]; current: FramingTag | null }> {
  return withTenantFromHeaders(async () => {
    try {
      return await getPhotoFraming(mediaItemId);
    } catch (err) {
      console.error("photo-framing", err);
      return { tags: [], current: null };
    }
  });
}

/** Sets the photo's framing tag from the card — quiet: nothing is revalidated (the viewer's panel reads it again) */
export async function setPhotoFramingAction(mediaItemId: string, tagId: string): Promise<{ success: boolean; error?: string }> {
  return withTenantFromHeaders(async () => {
    try {
      await setPhotoFraming(mediaItemId, tagId);
      return { success: true };
    } catch (err) {
      console.error("photo-framing", err);
      return { success: false, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}
