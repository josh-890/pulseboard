"use server";

import { revalidatePath } from "next/cache";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import {
  assignPhotosToScene, deleteScene, ensureSceneOne, getSessionScenes, renameScene, setSceneFrame, type SceneFramePatch,
} from "@/lib/services/session-scene-service";

// The Szenen of a session (scene-description S4d, 2026-12-15). No types are exported from here ("use server").

async function attempt<T>(what: string, fn: () => Promise<T>): Promise<{ success: true; data: T } | { success: false; error: string }> {
  return withTenantFromHeaders(async () => {
    try {
      return { success: true as const, data: await fn() };
    } catch (e) {
      console.error(`[session-scenes] ${what}`, e);
      return { success: false as const, error: e instanceof Error ? e.message.split("\n").at(-1) ?? "Error" : "Unexpected error" };
    }
  });
}

export async function getSessionScenesAction(sessionId: string) {
  return attempt("load", () => getSessionScenes(sessionId));
}

export async function assignPhotosToSceneAction(sessionId: string, mediaItemIds: string[], sceneId: string, name?: string) {
  return attempt("assign", async () => { const r = await assignPhotosToScene(sessionId, mediaItemIds, sceneId, name); revalidatePath(`/sessions/${sessionId}`); return r; });
}

export async function renameSceneAction(sessionId: string, sceneId: string, name: string | null) {
  return attempt("rename", () => renameScene(sceneId, name));
}

export async function deleteSceneAction(sessionId: string, sceneId: string) {
  return attempt("delete", async () => { await deleteScene(sceneId); revalidatePath(`/sessions/${sessionId}`); });
}

export async function setSceneFrameAction(sessionId: string, sceneId: string, patch: SceneFramePatch) {
  return attempt("frame", () => setSceneFrame(sessionId, sceneId, patch));
}

/** Szene 1 made when it is first opened */
export async function ensureSceneOneAction(sessionId: string) {
  return attempt("Szene 1", () => ensureSceneOne(sessionId));
}
