export const dynamic = "force-dynamic";

import { withTenantFromHeaders } from "@/lib/tenant-context";
import { IntensityCatalogEditor, IntensityCatalogTransfer, IntensityModelSwitch } from "@/components/settings/intensity";
import { SpheresCatalogEditor } from "@/components/settings/intensity/spheres";
import { IntensityExtrasPanel } from "@/components/settings/intensity/intensity-extras-panel";
import { IntensitySignsPanel } from "@/components/settings/intensity/intensity-signs-panel";
import { IntensityRelationsPanel } from "@/components/settings/intensity/intensity-relations-panel";
import { IntensityMaxInput } from "@/components/settings/intensity/intensity-max-input";
import { getIntensityCatalog, getIntensityModel, type IntensityCatalog } from "@/lib/services/intensity-catalog-service";
import { getSpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { getStrandUsage } from "@/lib/services/intensity-spheres-editor-service";

/** The panels both models share, as parts of the spheres editor's list */
function sharedParts(catalog: IntensityCatalog) {
  return [
    {
      id: "extras",
      label: "Extras",
      node: (
        <IntensityExtrasPanel
          groups={catalog.groups}
          extras={catalog.extras}
          scaleMax={catalog.max}
          scenarios={catalog.scenarios.map((s) => ({ id: s.id, name: s.name }))}
          signs={catalog.signs}
        />
      ),
    },
    { id: "signs", label: "Signs", node: <IntensitySignsPanel signs={catalog.signs} groups={catalog.signGroups} /> },
    {
      id: "relations",
      label: "Relations",
      node: (
        <IntensityRelationsPanel
          roles={catalog.relationRoles}
          relations={catalog.extras.filter((e) => catalog.groups.find((g) => g.id === e.groupId)?.name === "Relation")}
        />
      ),
    },
    {
      id: "max",
      label: "Max",
      node: (
        <div className="space-y-2">
          <p className="max-w-2xl text-sm text-muted-foreground">The top of the scale: a session extra per person sets her value there.</p>
          <IntensityMaxInput max={catalog.max} />
        </div>
      ),
    },
  ];
}

export default async function IntensityCatalogPage({ searchParams }: { searchParams: Promise<{ part?: string }> }) {
  const { part } = await searchParams;
  return withTenantFromHeaders(async () => {
    const [catalog, model, spheres, usage] = await Promise.all([getIntensityCatalog(), getIntensityModel(), getSpheresCatalog(), getStrandUsage()]);
    const legacy = <IntensityCatalogEditor catalog={catalog} />;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-bold">Intensity</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {model !== "acts"
                ? "How great the burden on her is, on one scale for every sphere. A photo act is a step of a strand, with modifiers; signs, extras and relations add to it. Every change here writes the values again."
                : "How intense it is for a person, mentally, to do an act in a scenario. Acts are ticked on a session, per person; extras raise the level. A person's page shows their peak."}
            </p>
          </div>
          {model === "acts" && <IntensityCatalogTransfer />}
        </div>
        <IntensityModelSwitch model={model} />
        {model !== "acts" ? (
          <>
            <SpheresCatalogEditor catalog={spheres} usage={usage} max={catalog.max} shared={sharedParts(catalog)} describing={model === "description"} />
            <details className="glass rounded-xl px-4 py-3">
              <summary className="cursor-pointer text-sm font-semibold text-muted-foreground">Acts model (legacy, until S8)</summary>
              <div className="mt-4">{legacy}</div>
            </details>
          </>
        ) : (
          <>
            {legacy}
            {/* open while a part is chosen: choosing one re-renders the page */}
            <details className="glass rounded-xl px-4 py-3" open={!!part}>
              <summary className="cursor-pointer text-sm font-semibold text-muted-foreground">Spheres catalogue</summary>
              <div className="mt-4">
                <SpheresCatalogEditor catalog={spheres} usage={usage} max={catalog.max} shared={[]} />
              </div>
            </details>
          </>
        )}
      </div>
    );
  });
}
