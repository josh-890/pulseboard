-- The preset an act was set from (2026-12-10): kept while the act still matches it; null once it was changed and saved
ALTER TABLE "PhotoAct" ADD COLUMN "presetId" TEXT;
ALTER TABLE "PhotoAct" ADD CONSTRAINT "PhotoAct_presetId_fkey" FOREIGN KEY ("presetId") REFERENCES "IntensityPreset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "PhotoAct_presetId_idx" ON "PhotoAct"("presetId");
