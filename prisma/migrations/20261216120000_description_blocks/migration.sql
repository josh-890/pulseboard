-- Blocks: named groups of a description's sentences (2026-12-16). No effect on values.
CREATE TABLE "DescriptionBlock" (
  "id" TEXT NOT NULL,
  "descriptionId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DescriptionBlock_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DescriptionBlock_descriptionId_idx" ON "DescriptionBlock"("descriptionId");
ALTER TABLE "DescriptionBlock" ADD CONSTRAINT "DescriptionBlock_descriptionId_fkey" FOREIGN KEY ("descriptionId") REFERENCES "PhotoDescription"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DescriptionSentence" ADD COLUMN "blockId" TEXT;
ALTER TABLE "DescriptionSentence" ADD CONSTRAINT "DescriptionSentence_blockId_fkey" FOREIGN KEY ("blockId") REFERENCES "DescriptionBlock"("id") ON DELETE SET NULL ON UPDATE CASCADE;
