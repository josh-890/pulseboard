export const dynamic = "force-dynamic";

import Link from "next/link";
import { notFound } from "next/navigation";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import { getTemplateName } from "@/lib/services/description-template-service";
import { TemplateEditorPanel } from "@/components/intensity/description-editor/template-editor-panel";

// A description template in the editor's template mode (scene-description, 2026-12-15): the scene designer — the same
// editor as on a photo, with placeholders W1 … / M1 …, its value derived live in a sandbox, the targets beside it.
export default async function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await withTenantFromHeaders(() => getTemplateName(id));
  if (!t) notFound();
  return (
    <div className="mx-auto max-w-3xl space-y-3 p-4">
      <p className="text-xs text-muted-foreground">
        <Link href="/settings/catalogs/intensity" className="hover:underline">Intensity catalogue</Link> › Templates › {t.name}
      </p>
      <TemplateEditorPanel templateId={t.id} />
    </div>
  );
}
