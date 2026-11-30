-- Intensity dimensions R2b (2026-12-01): an actlet group can be the act's partner
-- (Woman / Man) — chosen per person in the viewer like the side, one per photo
ALTER TABLE "IntensityActletGroup" ADD COLUMN "isPartner" BOOLEAN NOT NULL DEFAULT false;
