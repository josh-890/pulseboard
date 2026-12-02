-- Rating from the photo (2026-12-02): a side no woman takes with a man. With a
-- man as her partner the picker leaves her the other side and does not ask.
ALTER TABLE "IntensityActlet" ADD COLUMN "notWithMan" BOOLEAN NOT NULL DEFAULT false;

-- Cunnilingus: a woman cannot give it to a man — with him she only receives
UPDATE "IntensityActlet" x
SET "notWithMan" = true
FROM "IntensityAct" a, "IntensityScenario" s, "IntensityActletGroup" g
WHERE x."actId" = a.id
  AND a."scenarioId" = s.id
  AND x."groupId" = g.id
  AND g."isSide"
  AND s.name = 'Partner'
  AND a.name = 'Cunnilingus'
  AND lower(x.name) = 'giving';
