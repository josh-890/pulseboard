export const dynamic = "force-dynamic";

import Link from "next/link";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import { getTemplateGallery, getTemplateStrands } from "@/lib/services/description-template-service";
import { getIntensityMax } from "@/lib/services/intensity-catalog-service";
import { TemplatesOverview } from "@/components/settings/intensity/templates-overview";

// The templates overview (2026-12-16): every template as a card, grouped by strand, by value — a card opens its page.
export default async function TemplatesPage() {
  const [rows, strands, max] = await withTenantFromHeaders(() => Promise.all([getTemplateGallery(), getTemplateStrands(), getIntensityMax()]));
  return (
    <div className="mx-auto max-w-[1600px] space-y-2 p-4">
      <p className="text-xs text-muted-foreground">
        <Link href="/settings/catalogs/intensity" className="hover:underline">Intensity catalogue</Link> › Templates
        <span className="mx-2">·</span>
        <Link href="/settings/catalogs/intensity?part=contacts&ctab=references" className="hover:underline">References (values and targets)</Link>
      </p>
      <h1 className="text-xl font-semibold">Templates</h1>
      <TemplatesOverview rows={rows} max={max} strands={strands} />
    </div>
  );
}
