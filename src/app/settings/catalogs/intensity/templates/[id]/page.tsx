export const dynamic = "force-dynamic";

import { notFound } from "next/navigation";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import { getTemplateDetail } from "@/lib/services/description-template-service";
import { getIntensityMax } from "@/lib/services/intensity-catalog-service";
import { TemplateDetail } from "@/components/settings/intensity/templates/template-detail";

// A template's page (2026-12-16): its name, description, values and photos on top, the template mode beside them —
// the scene designer: the same editor as on a photo, placeholders W1 … / M1 …, its value derived live in a sandbox.
export default async function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [row, max] = await withTenantFromHeaders(() => Promise.all([getTemplateDetail(id), getIntensityMax()]));
  if (!row) notFound();
  return (
    <div className="mx-auto max-w-[1600px] p-4">
      <TemplateDetail key={row.id} row={row} max={max} />
    </div>
  );
}
