-- Scale calibration (2026-12-21): the value belongs to the category — a placement is a judgment about a category seen
-- through one photo (its reference photo); null = the photo alone. Nullable column; existing placements stay the photos'
-- own (each photo without a category is its own single category). No data changes.

-- AlterTable
ALTER TABLE "ScaleRating" ADD COLUMN     "categoryId" TEXT;

-- CreateIndex
CREATE INDEX "ScaleRating_categoryId_idx" ON "ScaleRating"("categoryId");

-- AddForeignKey
ALTER TABLE "ScaleRating" ADD CONSTRAINT "ScaleRating_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ScaleCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
