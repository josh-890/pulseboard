import { NextResponse } from "next/server";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import { getSuggestionFit } from "@/lib/services/scale-calibration-service";

/**
 * GET /api/scale-calibration/suggestion
 * The model behind the calibration card's suggested value (2026-12-27): `{ fit: SuggestionFit | null }`. A route, not a
 * server action — the fit takes 1–2 s and server actions run one after another, so it would hold up the card's writes.
 * Reads only; never saves a fit.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  return withTenantFromHeaders(async () => {
    try {
      return NextResponse.json({ fit: await getSuggestionFit() });
    } catch (err) {
      console.error("[scale-calibration] suggestion fit failed", err);
      return NextResponse.json({ error: err instanceof Error ? err.message : "Could not compute the suggestion" }, { status: 500 });
    }
  });
}
