-- Sort by axis (2026-12-28): a level's target count ("Soll") and levels set by a rule
ALTER TABLE "ScaleLevel" ADD COLUMN "target" INTEGER;
ALTER TABLE "ScaleProfileLevel" ADD COLUMN "byRule" BOOLEAN NOT NULL DEFAULT false;
