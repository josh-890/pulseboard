-- Which men take part in an act on a photo (2026-12-03, Relation round step 2),
-- by M-position — empty: all of the session's (so every rating so far)
ALTER TABLE "ContributionActMedia" ADD COLUMN "men" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];
