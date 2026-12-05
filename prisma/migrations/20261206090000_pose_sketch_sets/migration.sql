-- Pose sketch sets (2026-12-06, ADR-0043 amendment): base sketches per Base posture × view,
-- variants derived live from them (storing only their overridden parts), the view per Composer
-- section, a hand-set emphasis per link, and "doesn't fit" dismissals of placeholders.

ALTER TABLE "composer_section" ADD COLUMN "view" TEXT;
UPDATE "composer_section" SET "view" = 'front' WHERE lower("name") IN ('legs', 'feet', 'arms', 'hands', 'head');
UPDATE "composer_section" SET "view" = 'side'
 WHERE lower("name") IN ('base posture', 'seat', 'orientation', 'rest point', 'torso', 'knees');
-- Null: no variants (Named forms are whole poses, Motion / Discipline no single pose)

ALTER TABLE "pose_sketch" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'free';
ALTER TABLE "pose_sketch" ADD COLUMN "view" TEXT;
ALTER TABLE "pose_sketch" ADD COLUMN "parentId" TEXT;
CREATE INDEX "pose_sketch_parentId_idx" ON "pose_sketch"("parentId");
ALTER TABLE "pose_sketch" ADD CONSTRAINT "pose_sketch_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "pose_sketch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- One base sketch per Base posture × view
CREATE UNIQUE INDEX "pose_sketch_base_view_key" ON "pose_sketch"("baseTagId", "view") WHERE "kind" = 'base';

ALTER TABLE "pose_sketch_tag" ADD COLUMN "emphasis" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "pose_sketch_tag" ADD COLUMN "emphasisManual" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "pose_sketch_dismissal" (
    "baseTagId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    CONSTRAINT "pose_sketch_dismissal_pkey" PRIMARY KEY ("baseTagId", "tagId")
);
ALTER TABLE "pose_sketch_dismissal" ADD CONSTRAINT "pose_sketch_dismissal_baseTagId_fkey" FOREIGN KEY ("baseTagId") REFERENCES "tag_definition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pose_sketch_dismissal" ADD CONSTRAINT "pose_sketch_dismissal_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "tag_definition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
