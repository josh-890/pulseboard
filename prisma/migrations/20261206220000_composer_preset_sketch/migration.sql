-- Presets with a sketch (2026-12-06, ADR-0043 amendment): a preset — a saved combination of tags — may show a pose
-- sketch in the Composer's preset menu; the sketch outlives a deleted preset and vice versa
ALTER TABLE "composer_preset" ADD COLUMN "sketchId" TEXT;
CREATE INDEX "composer_preset_sketchId_idx" ON "composer_preset"("sketchId");
ALTER TABLE "composer_preset" ADD CONSTRAINT "composer_preset_sketchId_fkey" FOREIGN KEY ("sketchId") REFERENCES "pose_sketch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
