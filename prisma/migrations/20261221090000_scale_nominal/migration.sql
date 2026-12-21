-- Scale calibration v2 (2026-12-21): an attribute whose levels are categories without an order (H attitude) — each
-- level is its own weight, none dominates another. New column with a default; no data changes.

-- AlterTable
ALTER TABLE "ScaleAttribute" ADD COLUMN     "nominal" BOOLEAN NOT NULL DEFAULT false;
