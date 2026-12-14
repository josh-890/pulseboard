-- Depth grades (2026-12-15, the user's idea): every opening port has barely inside · significant · maxed out, each with
-- points and an anchor for "maxed out"; a sentence row carries its depth. Empty until the starting stock and the switch.
ALTER TABLE "IntensitySite" ADD COLUMN "depthPoints" DOUBLE PRECISION[] DEFAULT ARRAY[]::DOUBLE PRECISION[];
ALTER TABLE "IntensitySite" ADD COLUMN "depthAnchor" TEXT;
ALTER TABLE "PhotoActContact" ADD COLUMN "depth" TEXT;
