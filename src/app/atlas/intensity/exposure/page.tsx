import { withTenantFromHeaders } from "@/lib/tenant-context";
import Link from "next/link";
import { ChevronLeft, ScanEye } from "lucide-react";
import { getExposureToCheck } from "@/lib/services/intensity-service";
import { ExposureToCheckList } from "@/components/atlas/exposure-to-check-list";

export const dynamic = "force-dynamic";

// Exposure to check (2026-12-04, round 4): the photo acts whose Exposure grade
// was carried over from a Pose actlet — value-neutral, but a guess until looked at.
export default async function ExposureToCheckPage() {
  return withTenantFromHeaders(async () => {
    const rows = await getExposureToCheck();
    return (
      <div className="space-y-6">
        <div>
          <Link href="/atlas" className="text-muted-foreground hover:text-foreground mb-2 inline-flex items-center gap-1.5 text-sm transition-colors">
            <ChevronLeft size={15} aria-hidden="true" /> Atlas
          </Link>
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15">
              <ScanEye size={20} className="text-amber-500" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl leading-tight font-bold">Exposure to check</h1>
              <p className="text-muted-foreground max-w-3xl text-sm">
                These grades were carried over from the retired Pose actlets — chosen so the value stayed the same, not by
                looking. Open the photo and set Exposure (and Details) in the act&rsquo;s card, or confirm a grade that is
                right as it is. Either way it leaves this list.
              </p>
            </div>
          </div>
        </div>
        <ExposureToCheckList rows={rows} />
      </div>
    );
  });
}
