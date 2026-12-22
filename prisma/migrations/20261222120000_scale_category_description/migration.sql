-- Scale calibration (2026-12-22): a category's description — its defining features, like a rubric's exemplar text.
-- Nullable column, no data changes.

-- AlterTable
ALTER TABLE "ScaleCategory" ADD COLUMN     "description" TEXT;
