-- Scene-description (2026-12-15): person marks — markers on a woman beside her mood (ass to mouth, orgasm …), on the
-- Szene or the photo, adding points on her acts by strand or port and role. Empty: no value moves.
ALTER TABLE "DescriptionPerson" ADD COLUMN "markIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "marksOff" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "PhotoActParticipant" ADD COLUMN "markIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "IntensityMark" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntensityMark_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IntensityMark_name_key" ON "IntensityMark"("name");

CREATE TABLE "IntensityMarkPoints" (
    "id" TEXT NOT NULL,
    "markId" TEXT NOT NULL,
    "strandId" TEXT,
    "siteId" TEXT,
    "pointsSelf" DOUBLE PRECISION,
    "pointsReceives" DOUBLE PRECISION,
    "pointsGives" DOUBLE PRECISION,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "IntensityMarkPoints_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "IntensityMarkPoints_markId_idx" ON "IntensityMarkPoints"("markId");
ALTER TABLE "IntensityMarkPoints" ADD CONSTRAINT "IntensityMarkPoints_markId_fkey" FOREIGN KEY ("markId") REFERENCES "IntensityMark"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SceneMark" (
    "sceneId" TEXT NOT NULL,
    "contributionId" TEXT NOT NULL,
    "markId" TEXT NOT NULL,
    CONSTRAINT "SceneMark_pkey" PRIMARY KEY ("sceneId","contributionId","markId")
);
ALTER TABLE "SceneMark" ADD CONSTRAINT "SceneMark_sceneId_fkey" FOREIGN KEY ("sceneId") REFERENCES "SessionScene"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SceneMark" ADD CONSTRAINT "SceneMark_markId_fkey" FOREIGN KEY ("markId") REFERENCES "IntensityMark"("id") ON DELETE CASCADE ON UPDATE CASCADE;
