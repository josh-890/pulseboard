-- Scale calibration (2026-12-22): VP / VA opening stages with anatomy anchors — a placed photo marked as an example of a
-- level for one anchor (VP G1 · G2 · G3, VA A1 · A2). New table only; no data changes.

-- CreateTable
CREATE TABLE "ScaleLevelExample" (
    "id" TEXT NOT NULL,
    "levelId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "anchor" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScaleLevelExample_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ScaleLevelExample_levelId_anchor_profileId_key" ON "ScaleLevelExample"("levelId", "anchor", "profileId");

-- CreateIndex
CREATE INDEX "ScaleLevelExample_profileId_idx" ON "ScaleLevelExample"("profileId");

-- AddForeignKey
ALTER TABLE "ScaleLevelExample" ADD CONSTRAINT "ScaleLevelExample_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "ScaleLevel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleLevelExample" ADD CONSTRAINT "ScaleLevelExample_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "ScaleProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
