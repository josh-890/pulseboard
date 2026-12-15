"use server";

import { withTenantFromHeaders } from "@/lib/tenant-context";
import {
  applyTransfer, getEditorData, previewDescription, previewTransfer, saveDescription, suggestDescription, type DescriptionDraft, type TransferParts,
} from "@/lib/services/description-editor-service";

// The description editor (scene-description S4a, 2026-12-14). No types are exported from here ("use server").

async function attempt<T>(what: string, fn: () => Promise<T>): Promise<{ success: true; data: T } | { success: false; error: string }> {
  return withTenantFromHeaders(async () => {
    try {
      return { success: true as const, data: await fn() };
    } catch (e) {
      console.error(`[description-editor] ${what}`, e);
      return { success: false as const, error: e instanceof Error ? e.message.split("\n").at(-1) ?? "Error" : "Unexpected error" };
    }
  });
}

export async function getDescriptionEditorAction(mediaItemId: string) {
  return attempt("load", () => getEditorData(mediaItemId));
}

export async function previewDescriptionAction(mediaItemId: string, draft: DescriptionDraft) {
  return attempt("preview", () => previewDescription(mediaItemId, draft));
}

/** Saves; the page behind is read again when the panel closes (as the rating card does) */
export async function saveDescriptionAction(mediaItemId: string, draft: DescriptionDraft) {
  return attempt("save", () => saveDescription(mediaItemId, draft));
}

// ── S4c (2026-12-15) ──
export async function suggestDescriptionAction(mediaItemId: string, earlier: string[]) {
  return attempt("suggest", () => suggestDescription(mediaItemId, earlier));
}

export async function previewTransferAction(source: string, draft: DescriptionDraft, targets: string[], parts: TransferParts) {
  return attempt("preview transfer", () => previewTransfer(source, draft, targets, parts));
}

export async function applyTransferAction(source: string, draft: DescriptionDraft, targets: string[], parts: TransferParts) {
  return attempt("transfer", () => applyTransfer(source, draft, targets, parts));
}
