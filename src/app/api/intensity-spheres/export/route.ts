import { NextResponse } from "next/server";
import { getCurrentTenantId, withTenantFromHeaders } from "@/lib/tenant-context";
import { exportSpheres, spheresFileName } from "@/lib/services/intensity-spheres-transfer-service";

/**
 * GET /api/intensity-spheres/export
 * The spheres catalogue as a JSON file by names (ADR-0036 round 6, S4d) — imported back, here or in the other tenant,
 * under Settings → Catalogs → Intensity.
 */
export async function GET() {
  return withTenantFromHeaders(async () => {
    const file = await exportSpheres();
    return new NextResponse(JSON.stringify(file, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${spheresFileName(getCurrentTenantId())}"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
