import { withTenantFromHeaders } from "@/lib/tenant-context";
import Link from "next/link";
import { ChevronLeft, Map as MapIcon, Settings2 } from "lucide-react";
import { getSpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { getIntensityMax } from "@/lib/services/intensity-catalog-service";
import { SpheresMap } from "@/components/atlas/spheres-map";
import { getTemplateReferences } from "@/lib/services/description-template-service";

export const dynamic = "force-dynamic";

// The spheres map (2026-12-08): the whole spheres catalogue on the common scale — every strand a lane, its steps
// as points, how far the modifiers carry them, the boundaries and the presets.
export default async function SpheresMapPage() {
  return withTenantFromHeaders(async () => {
    const [catalog, max, refs] = await Promise.all([getSpheresCatalog(), getIntensityMax(), getTemplateReferences()]);
    // the templates as references (2026-12-15): W1's value now (from the last recompute) and her target
    const templates = refs.rows.flatMap((r) => {
      const now = r.now.find((x) => x.person === "W1") ?? r.now[0];
      if (!now) return [];
      const target = r.targets.find((x) => x.person === now.person)?.value ?? null;
      return [{ id: r.id, name: r.name, strand: now.strand, value: now.value, target, used: r.used }];
    });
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
              <MapIcon size={20} className="text-rose-500" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl leading-tight font-bold">Spheres map</h1>
              <p className="text-muted-foreground max-w-3xl text-sm">
                Every strand on the one scale: its steps as points, the line after each as far as its modifiers
                carry it, the sphere&rsquo;s boundaries dashed, the presets named underneath. Switch the role to see
                the map for her alone, receiving or giving; click a point to see how its value is built.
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

        <SpheresMap catalog={catalog} max={max} templates={templates} />
      </div>
    );
  });
}
