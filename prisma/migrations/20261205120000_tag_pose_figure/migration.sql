-- Pose figures (2026-12-05, ADR-0043 amendment): a Composer value's joints traced on
-- a photo, rendered as a standard pictogram figure on its tile
ALTER TABLE "tag_definition" ADD COLUMN "poseFigure" JSONB;
