-- The view of pose variants per facet and per value (2026-12-06, ADR-0043 amendment): the narrowest set
-- wins — value, else facet, else section. 'none' = no variants; null = inherit.

ALTER TABLE "tag_group" ADD COLUMN "composerView" TEXT;
ALTER TABLE "tag_definition" ADD COLUMN "composerView" TEXT;

-- Knees and Feet differ forward / back; their left / right exceptions are set per value
UPDATE "tag_group" g SET "composerView" = 'side'
 WHERE g."name" IN ('Knees', 'Feet')
   AND EXISTS (SELECT 1 FROM "composer_section_group" sg WHERE sg."groupId" = g."id");
UPDATE "tag_definition" t SET "composerView" = 'front'
 WHERE t."name" IN ('knees-together-feet-apart', 'knees-apart-feet-together', 'pigeon-toed', 'contrapposto')
   AND EXISTS (SELECT 1 FROM "composer_section_group" sg WHERE sg."groupId" = t."groupId");

-- Variants drawn in a view their value no longer has (knee-up / knees-up were drawn from the front) go;
-- they are drawn again in the new view
DELETE FROM "pose_sketch" s
 USING "pose_sketch_tag" l, "tag_definition" t, "tag_group" g, "composer_section_group" sg, "composer_section" c
 WHERE s."kind" = 'variant'
   AND l."sketchId" = s."id" AND t."id" = l."tagId" AND g."id" = t."groupId"
   AND sg."groupId" = g."id" AND c."id" = sg."sectionId"
   AND COALESCE(t."composerView", g."composerView", c."view") IS DISTINCT FROM s."view";
