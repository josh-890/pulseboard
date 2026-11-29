import { withTenantFromHeaders } from "@/lib/tenant-context";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Gauge, Settings2 } from "lucide-react";
import { getIntensityAtlasAct } from "@/lib/services/intensity-atlas-service";
import { IntensityAtlasGrid } from "@/components/atlas/intensity-atlas-grid";
import { IntensityValue } from "@/components/intensity/intensity-value";

export const dynamic = "force-dynamic";

// One act across people and sets (2026-11-29): the Intensity Atlas
export default async function IntensityAtlasActPage({
  params,
}: {
  params: Promise<{ actId: string }>;
}) {
  return withTenantFromHeaders(async () => {
    const { actId } = await params;
    const data = await getIntensityAtlasAct(actId);
    if (!data) notFound();
    const photos = new Set(
      data.bands.flatMap((b) => b.tiles.map((t) => t.mediaItemId)),
    ).size;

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
              <Gauge size={20} className="text-rose-500" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="flex items-center gap-2 text-2xl leading-tight font-bold">
                <IntensityValue
                  value={data.act.level}
                  max={data.max}
                  className="text-base"
                />
                <span className="truncate">{data.act.name}</span>
              </h1>
              <p className="text-muted-foreground text-sm">
                {data.act.scenarioName} · {photos} photo
                {photos === 1 ? "" : "s"} · {data.people.length}{" "}
                {data.people.length === 1 ? "person" : "people"}
                {data.bands.length > 1 &&
                  ` · ${data.bands.length} combinations`}
              </p>
              {data.act.description && (
                <p className="text-muted-foreground mt-1 max-w-3xl text-sm whitespace-pre-line">
                  {data.act.description}
                </p>
              )}
            </div>
            <Link
              href="/settings/catalogs/intensity"
              className="text-muted-foreground hover:text-foreground hidden shrink-0 items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs transition-colors hover:bg-white/10 sm:inline-flex"
            >
              <Settings2 size={13} aria-hidden="true" /> Catalog
            </Link>
          </div>
        </div>

        <IntensityAtlasGrid data={data} />
      </div>
    );
  });
}
