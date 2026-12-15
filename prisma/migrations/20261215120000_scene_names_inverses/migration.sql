-- Scene-description S4b (2026-12-15): sentence names (patterns, kept by the user) and inverse verbs (input told from the
-- other side, stored canonical). Nothing reads them for values — no value moves.
ALTER TABLE "IntensityAction" ADD COLUMN     "inverseAtSiteIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "inverseDepth" TEXT,
ADD COLUMN     "inverseOfId" TEXT;

CREATE TABLE "IntensitySentenceName" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "actionId" TEXT NOT NULL,
    "fromSiteIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sizes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "object" TEXT,
    "toSiteIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "leads" "SentenceLead",
    "otherPerson" BOOLEAN,
    "depth" TEXT,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntensitySentenceName_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "IntensitySentenceName_name_key" ON "IntensitySentenceName"("name");

CREATE INDEX "IntensitySentenceName_actionId_idx" ON "IntensitySentenceName"("actionId");

ALTER TABLE "IntensityAction" ADD CONSTRAINT "IntensityAction_inverseOfId_fkey" FOREIGN KEY ("inverseOfId") REFERENCES "IntensityAction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "IntensitySentenceName" ADD CONSTRAINT "IntensitySentenceName_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "IntensityAction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
