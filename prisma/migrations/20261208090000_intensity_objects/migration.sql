-- Intensity objects (ADR-0036 amendment 2026-12-07): the object catalogue with its load index (diameter, form,
-- texture, weird), picker groups, the anus points of a penetration as catalogue data (was fixed at 1.5), and a
-- modifier offered only while an opening is filled (Anal focus in a penetration).
-- Empty here; scripts/intensity-objects.ts seeds the catalogue and moves the old means and fillings.

CREATE TYPE "IntensityObjectKind" AS ENUM ('TOY', 'EVERYDAY', 'ABSURD', 'BODY');

CREATE TABLE "IntensityObjectGroup" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntensityObjectGroup_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IntensityObjectGroup_name_key" ON "IntensityObjectGroup"("name");

CREATE TABLE "IntensityObject" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "kind" "IntensityObjectKind" NOT NULL DEFAULT 'TOY',
    "groupId" TEXT,
    "diameterCm" DOUBLE PRECISION NOT NULL,
    "lengthCm" DOUBLE PRECISION,
    "form" INTEGER NOT NULL DEFAULT 1,
    "texture" INTEGER NOT NULL DEFAULT 1,
    "weird" INTEGER NOT NULL DEFAULT 0,
    "openings" "PhotoActOpening"[] DEFAULT ARRAY['PUSSY', 'ANUS', 'MOUTH']::"PhotoActOpening"[],
    "isGeneric" BOOLEAN NOT NULL DEFAULT false,
    "hint" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntensityObject_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IntensityObject_name_key" ON "IntensityObject"("name");
ALTER TABLE "IntensityObject" ADD CONSTRAINT "IntensityObject_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "IntensityObjectGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "IntensityStrand" ADD COLUMN "objectPicker" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "anusPoints" DOUBLE PRECISION;

ALTER TABLE "IntensityModifier" ADD COLUMN "requiresOpening" "PhotoActOpening";

ALTER TABLE "PhotoAct" ADD COLUMN "objectId" TEXT;
ALTER TABLE "PhotoAct" ADD CONSTRAINT "PhotoAct_objectId_fkey" FOREIGN KEY ("objectId") REFERENCES "IntensityObject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "PhotoAct_objectId_idx" ON "PhotoAct"("objectId");

ALTER TABLE "PhotoActFill" ADD COLUMN "objectId" TEXT;
ALTER TABLE "PhotoActFill" ADD CONSTRAINT "PhotoActFill_objectId_fkey" FOREIGN KEY ("objectId") REFERENCES "IntensityObject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
