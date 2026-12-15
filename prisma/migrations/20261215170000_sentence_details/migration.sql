-- Scene-description (2026-12-15): which details a sentence's "+" menus offer, per action family (seeded by its rule),
-- switched on / off per verb. Nothing reads them for values — no value moves.
ALTER TABLE "IntensityActionFamily" ADD COLUMN "details" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "IntensityAction" ADD COLUMN "detailsOn" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "detailsOff" TEXT[] DEFAULT ARRAY[]::TEXT[];

UPDATE "IntensityActionFamily" SET "details" = CASE "rule"
  WHEN 'SHOW' THEN ARRAY['ways','grade']
  WHEN 'CONTACT' THEN ARRAY['with','size','leads','ways']
  WHEN 'INSERT' THEN ARRAY['with','size','object','leads','ways','depth','grade']
  WHEN 'MANIPULATE' THEN ARRAY['with','size','object','leads','ways','grade']
  WHEN 'FLUID' THEN ARRAY['with','ways','fluid','result']
  WHEN 'AUDIENCE' THEN ARRAY['ways']
  ELSE ARRAY['with','ways'] END;
