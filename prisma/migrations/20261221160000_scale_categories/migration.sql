-- Scale calibration (2026-12-21): placed photos as examples — a category per photo (named by the user, optionally the
-- boundary it exemplifies), a note, and the photo's Details (closeness of the lens, 0 XXS … 6 XXL) for the zoom
-- normalisation in the fit. New table and nullable columns; no data changes.

-- CreateTable
CREATE TABLE "ScaleCategory" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "boundaryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScaleCategory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ScaleCategory_name_key" ON "ScaleCategory"("name");

-- AlterTable
ALTER TABLE "ScaleProfile" ADD COLUMN     "categoryId" TEXT,
ADD COLUMN     "note" TEXT,
ADD COLUMN     "details" INTEGER;

-- CreateIndex
CREATE INDEX "ScaleProfile_categoryId_idx" ON "ScaleProfile"("categoryId");

-- AddForeignKey
ALTER TABLE "ScaleCategory" ADD CONSTRAINT "ScaleCategory_boundaryId_fkey" FOREIGN KEY ("boundaryId") REFERENCES "IntensitySphereBoundary"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleProfile" ADD CONSTRAINT "ScaleProfile_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ScaleCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
