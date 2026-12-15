-- Scene-description (2026-12-15): solo names need the sentence's grade (show D1–D9); pose names are read from the
-- photo's posture tags. Nothing reads them for values — no value moves.
ALTER TABLE "IntensitySentenceName" ADD COLUMN "gradeStepIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "IntensityPose" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tagIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntensityPose_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "IntensityPose_name_key" ON "IntensityPose"("name");
