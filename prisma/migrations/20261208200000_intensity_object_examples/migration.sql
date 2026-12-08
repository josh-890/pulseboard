-- An intensity object's examples (2026-12-08): the user's own photos with a crop, up to three per object
CREATE TABLE "IntensityObjectExample" (
    "id" TEXT NOT NULL,
    "objectId" TEXT NOT NULL,
    "mediaItemId" TEXT NOT NULL,
    "cropX" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cropY" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cropW" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "cropH" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "boxX" DOUBLE PRECISION,
    "boxY" DOUBLE PRECISION,
    "boxW" DOUBLE PRECISION,
    "boxH" DOUBLE PRECISION,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntensityObjectExample_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IntensityObjectExample_objectId_mediaItemId_key" ON "IntensityObjectExample"("objectId", "mediaItemId");
CREATE INDEX "IntensityObjectExample_mediaItemId_idx" ON "IntensityObjectExample"("mediaItemId");
ALTER TABLE "IntensityObjectExample" ADD CONSTRAINT "IntensityObjectExample_objectId_fkey" FOREIGN KEY ("objectId") REFERENCES "IntensityObject"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IntensityObjectExample" ADD CONSTRAINT "IntensityObjectExample_mediaItemId_fkey" FOREIGN KEY ("mediaItemId") REFERENCES "MediaItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
