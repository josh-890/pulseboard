"use client";

import { DescriptionEditor } from "./description-editor";

export type TemplateEditorPanelProps = { templateId: string };

// The template mode's frame (2026-12-15): the description editor on its dark panel, as beside the photo.
export function TemplateEditorPanel({ templateId }: TemplateEditorPanelProps) {
  return (
    <div className="dark h-[80vh] overflow-hidden rounded-xl border border-white/10 bg-black/80 text-white md:w-[440px]" data-testid="template-editor">
      <DescriptionEditor mediaItemId="" templateId={templateId} />
    </div>
  );
}
