-- A side group (ADR-0036 amendment 2026-11-29): giving / receiving as actlets of one act,
-- set per person in the viewer like a role. Replaces the "X (giving)" / "X (receiving)" act pairs.
ALTER TABLE "IntensityActletGroup" ADD COLUMN "isSide" BOOLEAN NOT NULL DEFAULT false;
