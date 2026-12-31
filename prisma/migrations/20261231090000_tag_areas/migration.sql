-- Tag areas (2026-12-31): the Composer's paths are the areas of every tag view; a section may stay out of the Composer;
-- a group lives in exactly one section
ALTER TABLE "composer_section" ADD COLUMN "inComposer" BOOLEAN NOT NULL DEFAULT true;
DROP INDEX IF EXISTS "composer_section_group_groupId_idx";
CREATE UNIQUE INDEX "composer_section_group_groupId_key" ON "composer_section_group"("groupId");
