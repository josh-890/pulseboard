-- Scale calibration (2026-12-20): a literature-based prior per profile (value 0 … 10 and why) — the recommendation on
-- the bar — and the recommendation shown with each judgment. New nullable columns only; no data changes.

-- AlterTable
ALTER TABLE "ScaleJudgment" ADD COLUMN     "recommendedChoice" INTEGER,
ADD COLUMN     "recommendedStrength" INTEGER;

-- AlterTable
ALTER TABLE "ScaleProfile" ADD COLUMN     "priorRationale" TEXT,
ADD COLUMN     "priorValue" DOUBLE PRECISION;
