-- Relation from the people (2026-12-03, Relation round step 3): a relationship
-- role says what it is worth between two women in an act they do together —
-- an extra of the intensity's Relation group. Mapping agreed with the user:
-- Twin, Sibling → Sibling / Twin; Parent, Child, Relative → Family;
-- Spouse, Partner → Life partner; the rest (Ex-partner, Friend, work) → none.
ALTER TABLE "RelationshipRole" ADD COLUMN "intensityExtraId" TEXT;
ALTER TABLE "RelationshipRole" ADD CONSTRAINT "RelationshipRole_intensityExtraId_fkey" FOREIGN KEY ("intensityExtraId") REFERENCES "IntensityExtra"("id") ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE "RelationshipRole" r SET "intensityExtraId" = x.id
FROM "IntensityExtra" x JOIN "IntensityExtraGroup" g ON g.id = x."groupId"
WHERE g.name = 'Relation' AND (
     (x.name = 'Sibling / Twin' AND r.name IN ('Twin', 'Sibling'))
  OR (x.name = 'Family' AND r.name IN ('Parent', 'Child', 'Relative'))
  OR (x.name = 'Life partner' AND r.name IN ('Spouse', 'Partner')));
