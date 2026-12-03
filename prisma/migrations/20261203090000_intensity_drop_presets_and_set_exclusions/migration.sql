-- Rating from the photo (2026-12-03, grilling round 3 — U2c): presets are retired
-- (rating starts from the photo) and "in set" is derived from the photos — an act
-- counts in a set when linked to one of its photos, or to none. The report
-- (scripts/intensity-in-set-report.ts) found no row whose value would change.
ALTER TABLE "ContributionAct" DROP CONSTRAINT IF EXISTS "ContributionAct_presetId_fkey";
ALTER TABLE "ContributionAct" DROP COLUMN IF EXISTS "presetId";
DROP TABLE IF EXISTS "IntensityPresetAct";
DROP TABLE IF EXISTS "IntensityPresetExtra";
DROP TABLE IF EXISTS "IntensityPreset";
DROP TABLE IF EXISTS "SetActExclusion";
