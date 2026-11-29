import { withTenantFromHeaders } from "@/lib/tenant-context";
import Link from "next/link";
import { ChevronLeft, Rows3, Settings2 } from "lucide-react";
import { getIntensityLevelWall } from "@/lib/services/intensity-atlas-service";
import { IntensityLevelWall } from "@/components/atlas/intensity-level-wall";

export const dynamic = "force-dynamic";

// The Level wall (2026-11-29): is the act → level relation plausible, within a
// scenario and across scenarios?
export default async function IntensityLevelWallPage() {
  return withTenantFromHeaders(async () => {
    const data = await getIntensityLevelWall();
    return (
      <div className="space-y-6">
        <div>
          <Link
            href="/atlas"
            className="text-muted-foreground hover:text-foreground mb-2 inline-flex items-center gap-1.5 text-sm transition-colors"
          >
            <ChevronLeft size={15} aria-hidden="true" /> Atlas
          </Link>
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15">
              <Rows3 size={20} className="text-rose-500" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl leading-tight font-bold">Level wall</h1>
              <p className="text-muted-foreground max-w-3xl text-sm">
                Every act and actlet combination you rated, at its level, with
                its anchors. Down a column: are the steps right within a
                scenario? Across a row: is the same level as intense elsewhere?
                Point at an entry to see its act&rsquo;s steps; click to move
                it.
              </p>
            </div>
            <Link
              href="/settings/catalogs/intensity"
              className="text-muted-foreground hover:text-foreground hidden shrink-0 items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs transition-colors hover:bg-white/10 sm:inline-flex"
            >
              <Settings2 size={13} aria-hidden="true" /> Catalog
            </Link>
          </div>
        </div>

        <IntensityLevelWall data={data} />
      </div>
    );
  });
}
