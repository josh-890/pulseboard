-- Pose sketch library (2026-12-05, ADR-0043 amendment): sketches live on their own and are linked
-- to the tags they illustrate (many-to-many, one primary per tag). The figures stored on values
-- until now move in as sketches, primary for their value; then the column goes.

CREATE TABLE "pose_sketch" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "note" TEXT,
    "figure" JSONB NOT NULL,
    "baseTagId" TEXT,
    "sourceMediaItemId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "pose_sketch_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "pose_sketch_baseTagId_idx" ON "pose_sketch"("baseTagId");
ALTER TABLE "pose_sketch" ADD CONSTRAINT "pose_sketch_baseTagId_fkey" FOREIGN KEY ("baseTagId") REFERENCES "tag_definition"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "pose_sketch" ADD CONSTRAINT "pose_sketch_sourceMediaItemId_fkey" FOREIGN KEY ("sourceMediaItemId") REFERENCES "MediaItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "pose_sketch_tag" (
    "sketchId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "pose_sketch_tag_pkey" PRIMARY KEY ("sketchId", "tagId")
);
CREATE INDEX "pose_sketch_tag_tagId_idx" ON "pose_sketch_tag"("tagId");
-- At most one primary per tag
CREATE UNIQUE INDEX "pose_sketch_tag_primary_key" ON "pose_sketch_tag"("tagId") WHERE "isPrimary";
ALTER TABLE "pose_sketch_tag" ADD CONSTRAINT "pose_sketch_tag_sketchId_fkey" FOREIGN KEY ("sketchId") REFERENCES "pose_sketch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pose_sketch_tag" ADD CONSTRAINT "pose_sketch_tag_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "tag_definition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Move the figures stored on values in (the sketch id is derived from the tag id: 'ps_' || tag id)
INSERT INTO "pose_sketch" ("id", "figure", "sourceMediaItemId", "updatedAt")
SELECT 'ps_' || t."id",
       t."poseFigure" - 'mediaItemId',
       (SELECT m."id" FROM "MediaItem" m WHERE m."id" = t."poseFigure" ->> 'mediaItemId'),
       CURRENT_TIMESTAMP
FROM "tag_definition" t
WHERE t."poseFigure" IS NOT NULL;

INSERT INTO "pose_sketch_tag" ("sketchId", "tagId", "isPrimary")
SELECT 'ps_' || t."id", t."id", true
FROM "tag_definition" t
WHERE t."poseFigure" IS NOT NULL;

ALTER TABLE "tag_definition" DROP COLUMN "poseFigure";
