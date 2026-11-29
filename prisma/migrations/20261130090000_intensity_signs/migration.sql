-- Intensity dimensions R1 (2026-11-30): signs on photos, extras retired into signs, standing extras on the person

CREATE TABLE "IntensitySignGroup" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntensitySignGroup_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IntensitySignGroup_name_key" ON "IntensitySignGroup"("name");

CREATE TABLE "IntensitySign" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "points" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "groupId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntensitySign_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IntensitySign_name_key" ON "IntensitySign"("name");
ALTER TABLE "IntensitySign" ADD CONSTRAINT "IntensitySign_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "IntensitySignGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "ContributionMediaSign" (
    "contributionId" TEXT NOT NULL,
    "mediaItemId" TEXT NOT NULL,
    "signId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContributionMediaSign_pkey" PRIMARY KEY ("contributionId","mediaItemId","signId")
);
CREATE INDEX "ContributionMediaSign_mediaItemId_idx" ON "ContributionMediaSign"("mediaItemId");
CREATE INDEX "ContributionMediaSign_signId_idx" ON "ContributionMediaSign"("signId");
ALTER TABLE "ContributionMediaSign" ADD CONSTRAINT "ContributionMediaSign_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "SessionContribution"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContributionMediaSign" ADD CONSTRAINT "ContributionMediaSign_mediaItemId_fkey" FOREIGN KEY ("mediaItemId") REFERENCES "MediaItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContributionMediaSign" ADD CONSTRAINT "ContributionMediaSign_signId_fkey" FOREIGN KEY ("signId") REFERENCES "IntensitySign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "IntensityExtra" ADD COLUMN "placeAsSignId" TEXT;
ALTER TABLE "IntensityExtra" ADD CONSTRAINT "IntensityExtra_placeAsSignId_fkey" FOREIGN KEY ("placeAsSignId") REFERENCES "IntensitySign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "PersonIntensityExtra" (
    "personId" TEXT NOT NULL,
    "extraId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PersonIntensityExtra_pkey" PRIMARY KEY ("personId","extraId")
);
CREATE INDEX "PersonIntensityExtra_extraId_idx" ON "PersonIntensityExtra"("extraId");
ALTER TABLE "PersonIntensityExtra" ADD CONSTRAINT "PersonIntensityExtra_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PersonIntensityExtra" ADD CONSTRAINT "PersonIntensityExtra_extraId_fkey" FOREIGN KEY ("extraId") REFERENCES "IntensityExtra"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ContributionStandingExtraOff" (
    "contributionId" TEXT NOT NULL,
    "extraId" TEXT NOT NULL,
    CONSTRAINT "ContributionStandingExtraOff_pkey" PRIMARY KEY ("contributionId","extraId")
);
ALTER TABLE "ContributionStandingExtraOff" ADD CONSTRAINT "ContributionStandingExtraOff_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "SessionContribution"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContributionStandingExtraOff" ADD CONSTRAINT "ContributionStandingExtraOff_extraId_fkey" FOREIGN KEY ("extraId") REFERENCES "IntensityExtra"("id") ON DELETE CASCADE ON UPDATE CASCADE;
