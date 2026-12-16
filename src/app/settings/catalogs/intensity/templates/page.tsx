export const dynamic = "force-dynamic";

import Link from "next/link";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import { getTemplateGallery } from "@/lib/services/description-template-service";
import { TemplatesOverview } from "@/components/settings/intensity/templates-overview";

// The templates overview (2026-12-16): every template with its favourites and the photos it is linked to.
export default async function TemplatesPage() {
  const rows = await withTenantFromHeaders(() => getTemplateGallery());
  return (
    <div className="mx-auto max-w-5xl space-y-3 p-4">
      <p className="text-xs text-muted-foreground">
        <Link href="/settings/catalogs/intensity" className="hover:underline">Intensity catalogue</Link> › Templates
        <span className="mx-2">·</span>
        <Link href="/settings/catalogs/intensity?part=contacts&ctab=references" className="hover:underline">References (values and targets)</Link>
      </p>
      <h1 className="text-xl font-semibold">Templates</h1>
      <p className="max-w-2xl text-sm text-muted-foreground">
        Each template with its favourites — good examples, at most three, shown first when you hover a template in the search — and the photos it is
        linked to. Mark a favourite with the star here, or on the block while describing.
      </p>
      <TemplatesOverview rows={rows} />
    </div>
  );
}
