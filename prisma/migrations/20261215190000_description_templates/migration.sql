-- Scene-description (2026-12-15): description templates — the presets' successor, with placeholders; references for
-- the calibration (targets). Empty until the move script runs — no value moves.
CREATE TABLE "DescriptionTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "description" TEXT,
    "strandId" TEXT,
    "draft" JSONB NOT NULL DEFAULT '{}',
    "targets" JSONB NOT NULL DEFAULT '[]',
    "sameAsNameId" TEXT,
    "presetId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DescriptionTemplate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DescriptionTemplate_name_key" ON "DescriptionTemplate"("name");
CREATE UNIQUE INDEX "DescriptionTemplate_presetId_key" ON "DescriptionTemplate"("presetId");
