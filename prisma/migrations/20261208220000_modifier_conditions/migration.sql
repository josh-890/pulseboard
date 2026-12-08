-- Modifier conditions (2026-12-08): the steps a modifier applies on become a set (stepIds; empty = all), and the
-- single "requires" option / opening become a list of conditions that must all hold. Values do not change.
ALTER TABLE "IntensityModifier" ADD COLUMN "stepIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "IntensityModifier" ADD COLUMN "conditions" JSONB NOT NULL DEFAULT '[]';

-- a range of steps (by sortOrder) → the ids of those steps
UPDATE "IntensityModifier" m SET "stepIds" = ARRAY(
  SELECT s.id FROM "IntensityStep" s
   WHERE s."strandId" = m."strandId"
     AND s."sortOrder" >= COALESCE(m."fromStep", 0)
     AND s."sortOrder" <= COALESCE(m."toStep", 2147483647)
   ORDER BY s."sortOrder")
 WHERE m."fromStep" IS NOT NULL OR m."toStep" IS NOT NULL;

-- "only with" an option → an option condition
UPDATE "IntensityModifier" m
   SET "conditions" = m."conditions" || jsonb_build_array(jsonb_build_object('kind', 'option', 'modifierId', o."modifierId", 'optionIds', jsonb_build_array(o.id)))
  FROM "IntensityModifierOption" o
 WHERE o.id = m."requiresOptionId";

-- "only with filled" an opening → an opening condition
UPDATE "IntensityModifier"
   SET "conditions" = "conditions" || jsonb_build_array(jsonb_build_object('kind', 'opening', 'openings', jsonb_build_array("requiresOpening"::text)))
 WHERE "requiresOpening" IS NOT NULL;

ALTER TABLE "IntensityModifier" DROP CONSTRAINT IF EXISTS "IntensityModifier_requiresOptionId_fkey";
ALTER TABLE "IntensityModifier" DROP COLUMN "fromStep";
ALTER TABLE "IntensityModifier" DROP COLUMN "toStep";
ALTER TABLE "IntensityModifier" DROP COLUMN "requiresOptionId";
ALTER TABLE "IntensityModifier" DROP COLUMN "requiresOpening";
