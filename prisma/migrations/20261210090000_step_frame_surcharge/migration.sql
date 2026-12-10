-- The abuse frame as a surcharge (2026-12-10): a frame step lifts the act to its level AND adds this on top of the act
ALTER TABLE "IntensityStep" ADD COLUMN "frameSurcharge" DOUBLE PRECISION NOT NULL DEFAULT 0;
