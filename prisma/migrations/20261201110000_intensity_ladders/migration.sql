-- Intensity ladders (2026-12-01): a family of acts rising over the levels, across
-- the columns (Display, Hand, Stimulation …) — a colour on the catalog board
CREATE TABLE "IntensityLadder" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "color" TEXT NOT NULL DEFAULT 'slate',
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "IntensityLadder_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IntensityLadder_name_key" ON "IntensityLadder"("name");
ALTER TABLE "IntensityAct" ADD COLUMN "ladderId" TEXT;
ALTER TABLE "IntensityAct" ADD CONSTRAINT "IntensityAct_ladderId_fkey" FOREIGN KEY ("ladderId") REFERENCES "IntensityLadder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "IntensityAct_ladderId_idx" ON "IntensityAct"("ladderId");
