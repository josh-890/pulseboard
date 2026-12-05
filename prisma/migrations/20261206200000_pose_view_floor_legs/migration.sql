-- Pose variants (2026-12-06): legs raised, stretched out forward or over the head differ forward / back — drawn
-- from the side (v-legs and split stay front, the Leg position facet's view)
UPDATE "tag_definition" t SET "composerView" = 'side'
 WHERE t."name" IN ('legs-up', 'legs-out', 'legs-over-head')
   AND EXISTS (SELECT 1 FROM "composer_section_group" sg WHERE sg."groupId" = t."groupId");
