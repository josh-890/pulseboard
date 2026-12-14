-- Scene-description model S1 (2026-12-14): the sites become ports — closeness, depth reach, fluids, what a port does
-- as a means — and actions get families the user keeps, each with the rule the code derives by. No value changes.
CREATE TYPE "IntensityCloseness" AS ENUM ('NONE', 'INTIMATE', 'GENITAL');
CREATE TYPE "IntensityRuleKind" AS ENUM ('SHOW', 'CONTACT', 'INSERT', 'MANIPULATE', 'FLUID', 'AUDIENCE', 'NONE');

ALTER TABLE "IntensitySite" ALTER COLUMN "area" SET DEFAULT 'Upper body';
ALTER TABLE "IntensitySite" ADD COLUMN "closeness" "IntensityCloseness" NOT NULL DEFAULT 'NONE';
ALTER TABLE "IntensitySite" ADD COLUMN "depthReach" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "IntensitySite" ADD COLUMN "fluids" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "IntensityActionFamily" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "rule" "IntensityRuleKind" NOT NULL DEFAULT 'NONE',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntensityActionFamily_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IntensityActionFamily_name_key" ON "IntensityActionFamily"("name");

ALTER TABLE "IntensityAction" ADD COLUMN "familyId" TEXT;
ALTER TABLE "IntensityAction" ADD COLUMN "manners" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "IntensityAction" ADD CONSTRAINT "IntensityAction_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "IntensityActionFamily"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "IntensitySiteMeans" (
    "siteId" TEXT NOT NULL,
    "actionId" TEXT NOT NULL,
    "sizes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntensitySiteMeans_pkey" PRIMARY KEY ("siteId","actionId")
);
CREATE INDEX "IntensitySiteMeans_actionId_idx" ON "IntensitySiteMeans"("actionId");
ALTER TABLE "IntensitySiteMeans" ADD CONSTRAINT "IntensitySiteMeans_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "IntensitySite"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IntensitySiteMeans" ADD CONSTRAINT "IntensitySiteMeans_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "IntensityAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
