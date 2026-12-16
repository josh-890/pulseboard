-- A port's side on the person's block in the node view (S6, 2026-12-16 — the user's sketch): receiving left, giving
-- right, dual at the bottom. Layout only, no value. The start: Hand and Feet give (right), Penis is dual (bottom).
CREATE TYPE "IntensityPortSide" AS ENUM ('LEFT', 'RIGHT', 'BOTTOM');
ALTER TABLE "IntensitySite" ADD COLUMN "side" "IntensityPortSide" NOT NULL DEFAULT 'LEFT';
UPDATE "IntensitySite" SET "side" = 'RIGHT' WHERE "name" IN ('Hand', 'Feet');
UPDATE "IntensitySite" SET "side" = 'BOTTOM' WHERE "name" = 'Penis';
