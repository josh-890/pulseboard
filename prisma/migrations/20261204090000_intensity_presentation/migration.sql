-- Presentation (2026-12-04, intensity round 4): each act on a photo carries how
-- exposed its subject is (Exposure, 4 grades) and how large it is in the frame
-- (Details, 7 sizes); a ladder with presentation counts the pair through its matrix.
ALTER TABLE "IntensityLadder" ADD COLUMN "presentation" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "IntensityLadder" ADD COLUMN "presentationMatrix" JSONB;
ALTER TABLE "IntensityLadder" ADD COLUMN "exposureAnchors" JSONB;
ALTER TABLE "IntensityAct" ADD COLUMN "exposureAnchors" JSONB;
ALTER TABLE "ContributionActMedia" ADD COLUMN "exposure" INTEGER;
ALTER TABLE "ContributionActMedia" ADD COLUMN "details" INTEGER;
ALTER TABLE "ContributionActMedia" ADD COLUMN "exposureChecked" BOOLEAN NOT NULL DEFAULT true;
