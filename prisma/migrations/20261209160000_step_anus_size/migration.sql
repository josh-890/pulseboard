-- The anal premium per step and "the step already is the size" (scene calibration, 2026-12-09)
ALTER TABLE "IntensityStep" ADD COLUMN "anusPoints" DOUBLE PRECISION;
ALTER TABLE "IntensityStep" ADD COLUMN "includesSize" BOOLEAN NOT NULL DEFAULT false;
