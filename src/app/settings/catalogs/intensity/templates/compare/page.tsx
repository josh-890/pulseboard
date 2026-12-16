export const dynamic = "force-dynamic";

import { withTenantFromHeaders } from "@/lib/tenant-context";
import { getTemplateDetail, getTemplateIndex } from "@/lib/services/description-template-service";
import { getIntensityMax } from "@/lib/services/intensity-catalog-service";
import { TemplateCompare } from "@/components/settings/intensity/templates/template-compare";

// Two templates side by side (2026-12-16): definitions on top, the photos large below.
export default async function TemplateComparePage({ searchParams }: { searchParams: Promise<{ a?: string; b?: string }> }) {
  const { a, b } = await searchParams;
  const [ra, rb, index, max] = await withTenantFromHeaders(() => Promise.all([
    a ? getTemplateDetail(a) : Promise.resolve(null), b ? getTemplateDetail(b) : Promise.resolve(null), getTemplateIndex(), getIntensityMax(),
  ]));
  return (
    <div className="mx-auto max-w-[1800px] p-4">
      <TemplateCompare a={ra} b={rb} index={index} max={max} />
    </div>
  );
}
