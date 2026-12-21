-- Scale calibration v2 (2026-12-21): profiles the user places on the ruler — a real photo (one woman on it) or a
-- vignette — and the values set for them. New enum value, nullable columns and a new table; no data changes.

-- AlterEnum
ALTER TYPE "ScaleProfileKind" ADD VALUE 'PLACED';

-- AlterTable
ALTER TABLE "ScaleProfile" ADD COLUMN     "contributionId" TEXT,
ADD COLUMN     "mediaItemId" TEXT;

-- CreateTable
CREATE TABLE "ScaleRating" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "repeatOfId" TEXT,
    "ms" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScaleRating_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ScaleRating_versionId_idx" ON "ScaleRating"("versionId");

-- CreateIndex
CREATE INDEX "ScaleRating_profileId_idx" ON "ScaleRating"("profileId");

-- AddForeignKey
ALTER TABLE "ScaleProfile" ADD CONSTRAINT "ScaleProfile_mediaItemId_fkey" FOREIGN KEY ("mediaItemId") REFERENCES "MediaItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleProfile" ADD CONSTRAINT "ScaleProfile_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "SessionContribution"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleRating" ADD CONSTRAINT "ScaleRating_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ScaleVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleRating" ADD CONSTRAINT "ScaleRating_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "ScaleProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleRating" ADD CONSTRAINT "ScaleRating_repeatOfId_fkey" FOREIGN KEY ("repeatOfId") REFERENCES "ScaleRating"("id") ON DELETE SET NULL ON UPDATE CASCADE;
