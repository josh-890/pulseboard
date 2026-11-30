-- Intensity (2026-12-01): how many men are on camera in a session — men are not
-- recorded as people; null = not said. Suggests the column and Woman / Man.
ALTER TABLE "Session" ADD COLUMN "menOnCamera" INTEGER;
