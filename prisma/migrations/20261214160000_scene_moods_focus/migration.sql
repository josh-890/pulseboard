-- Scene-description model S2c (2026-12-14): moods (a frame per woman, points per strand), a focus value per port, and
-- a step scope on action extras. Nothing reads them yet — no value changes.
ALTER TABLE "IntensitySite" ADD COLUMN "focusPoints" DOUBLE PRECISION;
ALTER TABLE "IntensityActionExtraGroup" ADD COLUMN "stepIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "IntensityMood" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntensityMood_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IntensityMood_name_key" ON "IntensityMood"("name");

CREATE TABLE "IntensityMoodPoints" (
    "moodId" TEXT NOT NULL,
    "strandId" TEXT NOT NULL,
    "points" DOUBLE PRECISION,
    "stepIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    CONSTRAINT "IntensityMoodPoints_pkey" PRIMARY KEY ("moodId","strandId")
);
CREATE INDEX "IntensityMoodPoints_strandId_idx" ON "IntensityMoodPoints"("strandId");
ALTER TABLE "IntensityMoodPoints" ADD CONSTRAINT "IntensityMoodPoints_moodId_fkey" FOREIGN KEY ("moodId") REFERENCES "IntensityMood"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IntensityMoodPoints" ADD CONSTRAINT "IntensityMoodPoints_strandId_fkey" FOREIGN KEY ("strandId") REFERENCES "IntensityStrand"("id") ON DELETE CASCADE ON UPDATE CASCADE;
