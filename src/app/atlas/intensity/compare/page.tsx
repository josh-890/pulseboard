import { withTenantFromHeaders } from "@/lib/tenant-context";
import { getIntensityCompare } from "@/lib/services/intensity-atlas-service";
import { LevelCompareStage } from "@/components/atlas/level-compare-stage";
import { parseCompareKeys } from "@/lib/intensity-level-wall";

export const dynamic = "force-dynamic";

// The compare stage (2026-11-29): `?e=act:combo,…` — bands large, side by side
export default async function IntensityComparePage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string | string[] }>;
}) {
  return withTenantFromHeaders(async () => {
    const { e } = await searchParams;
    const data = await getIntensityCompare(parseCompareKeys(e));
    return <LevelCompareStage data={data} />;
  });
}
