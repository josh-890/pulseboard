/**
 * The switch day's last step (scene-description S4e, 2026-12-15): the references valued, the tenant's model set to
 * "description" (the description editor, the Szenen; the old cards only show). Dry run by default.
 *
 *     npx tsx scripts/scene-switch-finish-2026-12.ts <tenant|default> [--apply]
 */
import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) { console.error("usage: npx tsx scripts/scene-switch-finish-2026-12.ts <tenant|default> [--apply]"); process.exit(1); }
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

async function main() {
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getIntensityModel, setIntensityModel } = await import("../src/lib/services/intensity-catalog-service");
  const { recomputeTemplateValues } = await import("../src/lib/services/description-template-service");
  const run = async () => {
    const model = await getIntensityModel();
    console.log(`# Switch day — finish — ${TENANT} — ${apply ? "APPLIED" : "dry run"}\n\nmodel now: ${model}`);
    if (!apply) { console.log("would: recompute the template references, set the model to description"); return; }
    const r = await recomputeTemplateValues();
    console.log(`references: ${r.count} templates valued`);
    const v = await setIntensityModel("description");
    console.log(`model → description (${v.values} values written)`);
  };
  if (TENANT === "default") await run(); else await runWithTenant(TENANT, run);
  process.exit(0);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
