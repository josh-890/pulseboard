-- The Exposure × Details pair a photo act gets when it names none, per strand (2026-12-08): was fixed at Clear × M
ALTER TABLE "IntensityStrand" ADD COLUMN "defaultExposure" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "IntensityStrand" ADD COLUMN "defaultDetails" INTEGER NOT NULL DEFAULT 3;
