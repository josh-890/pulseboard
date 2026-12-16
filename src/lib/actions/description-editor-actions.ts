"use server";

import { withTenantFromHeaders } from "@/lib/tenant-context";
import {
  applyTransfer, getEditorData, getSceneEditorData, getTemplateEditorData, previewDescription, previewSceneDescription, previewTransfer,
  saveDescription, saveSceneDescription, suggestDescription, getSceneSuggestions,
  type DescriptionDraft, type TemplateTarget, type TransferParts,
} from "@/lib/services/description-editor-service";
import {
  createTemplateFromPhoto, createTemplate, deleteTemplate, duplicateTemplate, getTemplateDetail, getTemplateIndex, getTemplatePreviews, setTemplateCover, templateUseCount, updateTemplateMeta, getTemplateReferences, toggleTemplateFavorite, previewTemplate, recomputeTemplateValues, saveTemplate, setTargetsToNow, setTemplateTarget,
} from "@/lib/services/description-template-service";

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

/** The Szene's descriptions as suggestions, nearest first, and the automatic one (2026-12-16) */
export async function getSceneSuggestionsAction(mediaItemId: string, order: string[]) {
  return attempt("suggest", () => getSceneSuggestions(mediaItemId, order));
}

export async function previewTransferAction(source: string, draft: DescriptionDraft, targets: string[], parts: TransferParts) {
  return attempt("preview transfer", () => previewTransfer(source, draft, targets, parts));
}

export async function applyTransferAction(source: string, draft: DescriptionDraft, targets: string[], parts: TransferParts) {
  return attempt("transfer", () => applyTransfer(source, draft, targets, parts));
}

// ── the template mode (2026-12-15) ──
export async function getTemplateEditorAction(templateId: string) {
  return attempt("load template", () => getTemplateEditorData(templateId));
}

export async function previewTemplateAction(draft: DescriptionDraft) {
  return attempt("preview template", () => previewTemplate(draft));
}

export async function saveTemplateAction(id: string, patch: { draft: DescriptionDraft; targets?: TemplateTarget[]; name?: string; aliases?: string[]; description?: string | null }) {
  return attempt("save template", () => saveTemplate(id, patch));
}

export async function createTemplateFromPhotoAction(mediaItemId: string, draft: DescriptionDraft, name: string, blockKey?: string) {
  return attempt("save as template", () => createTemplateFromPhoto(mediaItemId, draft, name, blockKey));
}

/** A photo marked or unmarked as a good example of a template (2026-12-16) */
export async function toggleTemplateFavoriteAction(templateId: string, mediaItemId: string) {
  return attempt("mark the favourite", () => toggleTemplateFavorite(templateId, mediaItemId));
}

/** Up to three photos a template is linked to (the search's hover, 2026-12-16) */
export async function getTemplatePreviewsAction(templateId: string) {
  return attempt("load the template's photos", () => getTemplatePreviews(templateId));
}

// ── References (2026-12-15) ──
export async function recomputeTemplateValuesAction() {
  return attempt("recompute template values", () => recomputeTemplateValues());
}

export async function setTemplateTargetAction(id: string, person: string, value: number | null, strand: string) {
  return attempt("set target", () => setTemplateTarget(id, person, value, strand));
}

export async function setTargetsToNowAction(ids: string[]) {
  return attempt("targets = now", () => setTargetsToNow(ids));
}

export async function getTemplateReferencesAction() {
  return attempt("references", () => getTemplateReferences());
}

// ── the Szene mode (S4d, 2026-12-15) ──
export async function getSceneEditorAction(sessionId: string, sceneId: string) {
  return attempt("load Szene", () => getSceneEditorData(sessionId, sceneId));
}

export async function previewSceneDescriptionAction(sessionId: string, sceneId: string, draft: DescriptionDraft) {
  return attempt("preview Szene", () => previewSceneDescription(sessionId, sceneId, draft));
}

export async function saveSceneDescriptionAction(sessionId: string, sceneId: string, draft: DescriptionDraft) {
  return attempt("save Szene", () => saveSceneDescription(sessionId, sceneId, draft));
}

// ── the templates overview, detail and comparison (2026-12-16) ──
export async function getTemplateDetailAction(id: string) {
  return attempt("load the template", () => getTemplateDetail(id));
}

export async function getTemplateIndexAction() {
  return attempt("list the templates", () => getTemplateIndex());
}

export async function updateTemplateMetaAction(id: string, patch: { name?: string; description?: string | null }) {
  return attempt("rename the template", () => updateTemplateMeta(id, patch));
}

export async function templateUseCountAction(id: string) {
  return attempt("count the template's photos", () => templateUseCount(id));
}

export async function deleteTemplateAction(id: string) {
  return attempt("delete the template", () => deleteTemplate(id));
}

export async function duplicateTemplateAction(id: string) {
  return attempt("duplicate the template", () => duplicateTemplate(id));
}

export async function createTemplateAction(name: string, strandId: string | null) {
  return attempt("create a template", () => createTemplate(name, strandId));
}

export async function setTemplateCoverAction(templateId: string, mediaItemId: string) {
  return attempt("make it the cover", () => setTemplateCover(templateId, mediaItemId));
}
