"use server";

import { withTenantFromHeaders } from "@/lib/tenant-context";
import { revalidatePath } from "next/cache";
import {
  applyActToPhotos,
  applyActletToPhotos,
  applyIntensityPreset,
  copyContributionIntensity,
  copyIntensityLikeLastTime,
  getContributionActSessionId,
  getContributionActsSessionId,
  getContributionsSessionId,
  getMediaSessionIds,
  restoreContributionActs,
  setContributionsAct,
  setContributionsExtras,
  setContributionActExtras,
  setContributionActExtrasByAct,
  setContributionActNote,
  setActEvidence,
  setActsEvidence,
  setSetActExcluded,
  setContributionActActlet,
  undoApplyActToPhotos,
  undoApplyActletToPhotos,
  undoIntensityPreset,
  unlinkActFromPhotos,
  unmarkActletFromPhotos,
  removeEvidenceLinks,
  setEvidenceAnchor,
  restoreEvidenceLinks,
  getSessionIntensity,
  setSignOnPhotos,
  undoSetSignOnPhotos,
  setPersonStandingExtras,
  setStandingExtraOff,
  setSessionMenOnCamera,
  type EvidenceUndo,
  type PhotoSignUndo,
  type PhotoActUndo,
  type PhotoActletUndo,
  type PresetUndo,
} from "@/lib/services/intensity-service";
import {
  applyBulkIntensityPreset,
  getBulkPresetChoices,
  planBulkIntensityPreset,
  undoBulkIntensityPreset,
  type BulkEntity,
} from "@/lib/services/intensity-bulk-service";
import { prisma } from "@/lib/db";
import { getIntensityCatalog } from "@/lib/services/intensity-catalog-service";
import { sessionIntensityCatalog } from "@/components/sessions/intensity/catalog-view";
import { buildPhotoIntensity, type PhotoIntensityData } from "@/components/intensity/photo-intensity";
import type { SimpleActionResult } from "@/lib/types";

// Intensity on a session (ADR-0036, slice 2): extras per person, acts ticked,
// an act's own extras, photos as evidence (3b). Each action revalidates the session page.

async function run(sessionOf: () => Promise<string>, fn: () => Promise<unknown>): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      const sessionId = await sessionOf();
      await fn();
      revalidatePath(`/sessions/${sessionId}`);
      // Its sets show the same intensity (2026-10-24)
      for (const { setId } of await prisma.setSession.findMany({ where: { sessionId }, select: { setId: true } })) {
        revalidatePath(`/sets/${setId}`);
      }
      return { success: true };
    } catch (err) {
      console.error("intensity", err);
      return { success: false, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

/** Revalidates several sessions and their sets, each once — for photos from more than one session */
async function revalidateSessions(sessionIds: string[]) {
  const sessions = [...new Set(sessionIds)];
  for (const id of sessions) revalidatePath(`/sessions/${id}`);
  const sets = await prisma.setSession.findMany({ where: { sessionId: { in: sessions } }, distinct: ["setId"], select: { setId: true } });
  for (const { setId } of sets) revalidatePath(`/sets/${setId}`);
}

/**
 * An act seen on photos (2026-11-28): ticks it for the chosen people where it
 * is missing and links the photos — one step; returns what to take back
 */
export async function applyActToPhotosAction(
  personIds: string[],
  actId: string,
  mediaItemIds: string[],
): Promise<SimpleActionResult & { undo?: PhotoActUndo; skipped?: number }> {
  return withTenantFromHeaders(async () => {
    try {
      const r = await applyActToPhotos(personIds, actId, mediaItemIds);
      await revalidateSessions(r.sessionIds);
      return { success: true, undo: r.undo, skipped: r.skipped };
    } catch (err) {
      console.error("intensity", err);
      return { success: false, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

/** Takes photos back as evidence for an act — the tick stays */
export async function unlinkActFromPhotosAction(personIds: string[], actId: string, mediaItemIds: string[]): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      const sessions = await getMediaSessionIds(mediaItemIds);
      await unlinkActFromPhotos(personIds, actId, mediaItemIds);
      await revalidateSessions(sessions);
      return { success: true };
    } catch (err) {
      console.error("intensity", err);
      return { success: false, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

export async function undoApplyActToPhotosAction(undo: PhotoActUndo): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      const sessions = await getMediaSessionIds(undo.links.map((l) => l.mediaItemId));
      await undoApplyActToPhotos(undo);
      await revalidateSessions(sessions);
      return { success: true };
    } catch (err) {
      console.error("intensity", err);
      return { success: false, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

export async function setContributionActExtrasAction(contributionActId: string, extraIds: string[]) {
  return run(
    () => getContributionActSessionId(contributionActId),
    () => setContributionActExtras(contributionActId, extraIds),
  );
}

/** An act's own extras from the viewer (2026-11-28) — by contribution and act */
export async function setContributionActExtrasByActAction(contributionId: string, actId: string, extraIds: string[]) {
  return run(
    () => getContributionsSessionId([contributionId]),
    () => setContributionActExtrasByAct(contributionId, actId, extraIds),
  );
}

export async function setContributionActNoteAction(contributionActId: string, note: string) {
  return run(
    () => getContributionActSessionId(contributionActId),
    () => setContributionActNote(contributionActId, note),
  );
}

export async function setContributionsExtrasAction(entries: { contributionId: string; extraIds: string[] }[]) {
  return run(
    () => getContributionsSessionId(entries.map((e) => e.contributionId)),
    () => setContributionsExtras(entries),
  );
}

export async function setContributionsActAction(contributionIds: string[], actId: string, ticked: boolean) {
  return run(
    () => getContributionsSessionId(contributionIds),
    () => setContributionsAct(contributionIds, actId, ticked),
  );
}

export async function restoreContributionActsAction(
  items: {
    contributionId: string;
    actId: string;
    notes: string | null;
    overrides: { extraId: string; mode: "ADD" | "DROP" }[];
    mediaIds?: string[];
  }[],
) {
  return run(
    () => getContributionsSessionId([...new Set(items.map((i) => i.contributionId))]),
    () => restoreContributionActs(items),
  );
}

export async function copyContributionIntensityAction(fromId: string, toId: string) {
  return run(
    () => getContributionsSessionId([fromId, toId]),
    () => copyContributionIntensity(fromId, toId),
  );
}

export async function setActsEvidenceAction(contributionActIds: string[], mediaItemIds: string[], linked: boolean) {
  return run(
    () => getContributionActsSessionId(contributionActIds),
    () => setActsEvidence(contributionActIds, mediaItemIds, linked),
  );
}

export async function setActEvidenceAction(contributionActId: string, mediaItemIds: string[]) {
  return run(
    () => getContributionActSessionId(contributionActId),
    () => setActEvidence(contributionActId, mediaItemIds),
  );
}

/** Leave a ticked act out of a set, or take it back in (2026-10-24) */
export async function setSetActExcludedAction(setId: string, contributionActId: string, excluded: boolean) {
  return run(
    () => getContributionActSessionId(contributionActId),
    () => setSetActExcluded(setId, contributionActId, excluded),
  );
}

/** Applies a preset to models of one session; returns what to take back for Undo (2026-10-24) */
export async function applyIntensityPresetAction(
  contributionIds: string[],
  presetId: string,
): Promise<SimpleActionResult & { undo?: PresetUndo }> {
  let undo: PresetUndo | undefined;
  const result = await run(
    () => getContributionsSessionId(contributionIds),
    async () => {
      undo = await applyIntensityPreset(contributionIds, presetId);
    },
  );
  return { ...result, undo };
}

export async function undoIntensityPresetAction(undo: PresetUndo) {
  return run(
    () => getContributionsSessionId(undo.people.map((p) => p.contributionId)),
    () => undoIntensityPreset(undo),
  );
}

/** "Like last time" (2026-10-27): each model's own earlier session with acts copied in; returns what to take back */
export async function copyIntensityLikeLastTimeAction(
  pairs: { fromId: string; toId: string }[],
): Promise<SimpleActionResult & { undo?: PresetUndo }> {
  let undo: PresetUndo | undefined;
  const result = await run(
    () => getContributionsSessionId(pairs.map((p) => p.toId)),
    async () => {
      undo = await copyIntensityLikeLastTime(pairs);
    },
  );
  return { ...result, undo };
}

// ─── A preset in bulk from /sessions and /sets (2026-10-27) ──────────────────

async function runBulk<T>(fn: () => Promise<T>): Promise<{ success: true; data: T } | { success: false; error: string }> {
  return withTenantFromHeaders(async () => {
    try {
      return { success: true as const, data: await fn() };
    } catch (err) {
      console.error("intensity bulk", err);
      return { success: false as const, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

function revalidateRated() {
  for (const path of ["/sessions", "/sets"]) revalidatePath(path);
  revalidatePath("/sessions/[id]", "page");
  revalidatePath("/sets/[id]", "page");
}

export async function getBulkPresetChoicesAction() {
  return runBulk(() => getBulkPresetChoices());
}

/** Whom the preset would reach — nothing is written */
export async function planBulkIntensityPresetAction(entity: BulkEntity, ids: string[], presetId: string) {
  return runBulk(async () => {
    const { contributionIds, ...plan } = await planBulkIntensityPreset(entity, ids, presetId);
    return { ...plan, models: contributionIds.length };
  });
}

export async function applyBulkIntensityPresetAction(entity: BulkEntity, ids: string[], presetId: string, expected: number) {
  return runBulk(async () => {
    const { undo } = await applyBulkIntensityPreset(entity, ids, presetId, expected);
    revalidateRated();
    return undo;
  });
}

export async function undoBulkIntensityPresetAction(undo: PresetUndo) {
  return runBulk(async () => {
    await undoBulkIntensityPreset(undo);
    revalidateRated();
  });
}

// ─── Actlets (2026-11-29) ────────────────────────────────────────────────────

async function guarded(fn: () => Promise<string[]>): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await revalidateSessions(await fn());
      return { success: true };
    } catch (err) {
      console.error("intensity", err);
      return { success: false, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

/** An actlet seen on photos: its act ticked and linked where missing, the actlet ticked and marked — returns what to take back */
export async function applyActletToPhotosAction(
  personIds: string[],
  actletId: string,
  mediaItemIds: string[],
): Promise<SimpleActionResult & { undo?: PhotoActletUndo; skipped?: number }> {
  return withTenantFromHeaders(async () => {
    try {
      const r = await applyActletToPhotos(personIds, actletId, mediaItemIds);
      await revalidateSessions(r.sessionIds);
      return { success: true, undo: r.undo, skipped: r.skipped };
    } catch (err) {
      console.error("intensity", err);
      return { success: false, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

/** A sign seen on photos (2026-11-30) — marked for the people where they have an act there, or taken off */
export async function setSignOnPhotosAction(
  personIds: string[],
  signId: string,
  mediaItemIds: string[],
  on: boolean,
): Promise<SimpleActionResult & { undo?: PhotoSignUndo }> {
  return withTenantFromHeaders(async () => {
    try {
      const undo = await setSignOnPhotos(personIds, signId, mediaItemIds, on);
      await revalidateSessions(await getMediaSessionIds(mediaItemIds));
      return { success: true, undo };
    } catch (err) {
      console.error("intensity", err);
      return { success: false, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

export async function undoSetSignOnPhotosAction(undo: PhotoSignUndo) {
  return guarded(async () => {
    await undoSetSignOnPhotos(undo);
    return getMediaSessionIds([...new Set([...undo.added, ...undo.removed].map((x) => x.mediaItemId))]);
  });
}

/** The extras that stand for a person in every session (2026-11-30) — a cultural taboo */
export async function setPersonStandingExtrasAction(personId: string, extraIds: string[]): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await setPersonStandingExtras(personId, extraIds);
      revalidatePath(`/people/${personId}`);
      return { success: true };
    } catch (err) {
      console.error("intensity", err);
      return { success: false, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

/** A standing extra of the person switched off for one session, or back on */
export async function setStandingExtraOffAction(contributionId: string, extraId: string, off: boolean) {
  return run(
    () => getContributionsSessionId([contributionId]),
    () => setStandingExtraOff(contributionId, extraId, off),
  );
}

/** How many men are on camera in a session (2026-12-01) — null: not said */
export async function setSessionMenOnCameraAction(sessionId: string, men: number | null) {
  return run(
    async () => sessionId,
    () => setSessionMenOnCamera(sessionId, men),
  );
}

/** Takes an actlet's mark off photos — they stay evidence for the act */
export async function unmarkActletFromPhotosAction(personIds: string[], actletId: string, mediaItemIds: string[]) {
  return guarded(async () => {
    await unmarkActletFromPhotos(personIds, actletId, mediaItemIds);
    return getMediaSessionIds(mediaItemIds);
  });
}

export async function undoApplyActletToPhotosAction(undo: PhotoActletUndo) {
  return guarded(async () => {
    const sessions = await getMediaSessionIds([...undo.marks, ...undo.act.links].map((l) => l.mediaItemId));
    await undoApplyActletToPhotos(undo);
    return sessions;
  });
}

/** Ticks or unticks an actlet on a ticked act (the session panel) */
export async function setContributionActActletAction(contributionActId: string, actletId: string, ticked: boolean) {
  return guarded(async () => {
    const session = await getContributionActSessionId(contributionActId);
    await setContributionActActlet(contributionActId, actletId, ticked);
    return [session];
  });
}

// The Intensity Atlas (2026-11-29): an act's photos across people and sets —
// a photo that does not belong is taken off (with Undo), and the viewer rates
// as in a set, which needs the intensity of every session shown.

/** Takes exact evidence links off — the ticks stay; returns what to put back */
export async function removeEvidenceLinksAction(
  links: { contributionActId: string; mediaItemId: string }[],
): Promise<SimpleActionResult & { undo?: EvidenceUndo }> {
  return withTenantFromHeaders(async () => {
    try {
      const r = await removeEvidenceLinks(links);
      await revalidateSessions(r.sessionIds);
      revalidatePath("/atlas", "layout");
      return { success: true, undo: r.undo };
    } catch (err) {
      console.error("intensity", err);
      return { success: false, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

export async function restoreEvidenceLinksAction(undo: EvidenceUndo): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      const r = await restoreEvidenceLinks(undo);
      await revalidateSessions(r.sessionIds);
      revalidatePath("/atlas", "layout");
      return { success: true };
    } catch (err) {
      console.error("intensity", err);
      return { success: false, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}

/** The photo intensity of these sessions — what the viewer and "Act…" rate with, across sessions */
export async function getPhotoIntensityForSessionsAction(sessionIds: string[]): Promise<PhotoIntensityData | null> {
  return withTenantFromHeaders(async () => {
    const catalog = sessionIntensityCatalog(await getIntensityCatalog());
    if (!catalog) return null;
    const ids = [...new Set(sessionIds)];
    const sessions: { id: string; contributions: Awaited<ReturnType<typeof getSessionIntensity>> }[] = [];
    // A few at a time — an act can be on photos of many sessions
    for (let i = 0; i < ids.length; i += 8) {
      const chunk = ids.slice(i, i + 8);
      const loaded = await Promise.all(chunk.map(async (id) => ({ id, contributions: await getSessionIntensity(id) })));
      sessions.push(...loaded);
    }
    return buildPhotoIntensity(catalog, sessions);
  });
}

/** Makes photos references of their band, or no longer — at most three per band */
export async function setEvidenceAnchorAction(links: { contributionActId: string; mediaItemId: string }[], on: boolean): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      const r = await setEvidenceAnchor(links, on);
      await revalidateSessions(r.sessionIds);
      revalidatePath("/atlas", "layout");
      return { success: true };
    } catch (err) {
      console.error("intensity", err);
      return { success: false, error: err instanceof Error ? err.message : "Unexpected error" };
    }
  });
}
