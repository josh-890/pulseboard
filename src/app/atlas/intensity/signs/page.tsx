import { withTenantFromHeaders } from "@/lib/tenant-context";
import Link from "next/link";
import { ChevronLeft, Stamp } from "lucide-react";
import { getSignsToPlace } from "@/lib/services/intensity-catalog-service";
import { SignsToPlaceList } from "@/components/atlas/signs-to-place-list";

export const dynamic = "force-dynamic";

// Signs to place (2026-11-30): sessions still holding an extra that was
// retired into a sign — it counts until the sign is marked on the photos that
// show it, then it comes off the session by itself.
export default async function SignsToPlacePage() {
  return withTenantFromHeaders(async () => {
    const rows = await getSignsToPlace();
    return (
      <div className="space-y-6">
        <div>
          <Link href="/atlas" className="text-muted-foreground hover:text-foreground mb-2 inline-flex items-center gap-1.5 text-sm transition-colors">
            <ChevronLeft size={15} aria-hidden="true" /> Atlas
          </Link>
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15">
              <Stamp size={20} className="text-amber-500" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl leading-tight font-bold">Signs to place</h1>
              <p className="text-muted-foreground max-w-3xl text-sm">
                These sessions still carry an extra that is now a sign. It keeps counting for the whole session until you
                mark the sign on the photos that show it (the viewer&rsquo;s info panel) — then it comes off the session.
              </p>
            </div>
          </div>
        </div>
        <SignsToPlaceList rows={rows} />
      </div>
    );
  });
}
