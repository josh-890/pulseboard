import Link from "next/link";
import { ChevronLeft, Scale } from "lucide-react";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import { getCalibration } from "@/lib/services/scale-calibration-service";
import { CalibrationStage } from "@/components/atlas/calibration-stage";
import { CalibrationProfiles } from "@/components/atlas/calibration-profiles";

export const dynamic = "force-dynamic";

// The scale calibration (2026-12-20): the boundaries of the intensity scale placed by perceived load — paired
// judgments in three rounds; the fit is a separate script.
export default async function ScaleCalibrationPage() {
  return withTenantFromHeaders(async () => {
    const data = await getCalibration();
    return (
      <div className="space-y-6">
        <div>
          <Link href="/atlas" className="text-muted-foreground hover:text-foreground mb-2 inline-flex items-center gap-1.5 text-sm transition-colors">
            <ChevronLeft size={15} aria-hidden="true" /> Atlas
          </Link>
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15">
              <Scale size={20} className="text-rose-500" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl leading-tight font-bold">Scale calibration</h1>
              <p className="text-muted-foreground max-w-3xl text-sm">
                Place the boundaries of the intensity scale by how heavily they weigh for a model. Judge two at a time
                — every answer is saved at once, leave whenever you like.
                {data.version && (
                  <span className="ml-1">
                    Version <span className="font-medium">{data.version.name}</span>
                    {data.version.frozenAt ? " · frozen" : " · open until the first answer"}.
                  </span>
                )}
              </p>
            </div>
          </div>
        </div>
        <CalibrationStage data={data} />
        {data.version && <CalibrationProfiles profiles={data.profiles} attributes={data.attributes} templates={data.templates} />}
      </div>
    );
  });
}
