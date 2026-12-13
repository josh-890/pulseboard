-- A framing tag's Details size (2026-12-13): the intensity Details size (0 XXS … 6 XXL) a subject in the shot's focus
-- has — the card suggests it from the photo's framing tag; null = the tag says nothing about the subject's size
ALTER TABLE "tag_definition" ADD COLUMN "detailsSize" INTEGER;
