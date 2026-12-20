-- Scale calibration (2026-12-20): the intensity scale's boundaries placed by perceived load. Consequence attributes and
-- their levels, profiles of boundaries / anchors / synthetic pairs, paired judgments and immutable fits — all per frozen
-- version. New tables only; no data changes.

-- CreateEnum
CREATE TYPE "ScaleProfileKind" AS ENUM ('BOUNDARY', 'ANCHOR', 'SYNTHETIC');

-- CreateTable
CREATE TABLE "ScaleVersion" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isCurrent" BOOLEAN NOT NULL DEFAULT false,
    "frozenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScaleVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScaleAttribute" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ScaleAttribute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScaleLevel" (
    "id" TEXT NOT NULL,
    "attributeId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "ScaleLevel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScaleProfile" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "kind" "ScaleProfileKind" NOT NULL,
    "boundaryId" TEXT,
    "referenceTemplateId" TEXT,
    "label" TEXT NOT NULL,
    "vignette" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScaleProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScaleProfileLevel" (
    "profileId" TEXT NOT NULL,
    "attributeId" TEXT NOT NULL,
    "levelId" TEXT NOT NULL,

    CONSTRAINT "ScaleProfileLevel_pkey" PRIMARY KEY ("profileId","attributeId")
);

-- CreateTable
CREATE TABLE "ScaleJudgment" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "leftProfileId" TEXT NOT NULL,
    "rightProfileId" TEXT NOT NULL,
    "choice" INTEGER NOT NULL,
    "strength" INTEGER,
    "ms" INTEGER,
    "repeatOfId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScaleJudgment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScaleFit" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "judgmentCount" INTEGER NOT NULL,
    "result" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScaleFit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ScaleVersion_name_key" ON "ScaleVersion"("name");

-- CreateIndex
CREATE UNIQUE INDEX "ScaleAttribute_versionId_key_key" ON "ScaleAttribute"("versionId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "ScaleLevel_attributeId_ordinal_key" ON "ScaleLevel"("attributeId", "ordinal");

-- CreateIndex
CREATE INDEX "ScaleProfile_versionId_kind_idx" ON "ScaleProfile"("versionId", "kind");

-- CreateIndex
CREATE INDEX "ScaleJudgment_versionId_round_idx" ON "ScaleJudgment"("versionId", "round");

-- AddForeignKey
ALTER TABLE "ScaleAttribute" ADD CONSTRAINT "ScaleAttribute_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ScaleVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleLevel" ADD CONSTRAINT "ScaleLevel_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "ScaleAttribute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleProfile" ADD CONSTRAINT "ScaleProfile_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ScaleVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleProfile" ADD CONSTRAINT "ScaleProfile_boundaryId_fkey" FOREIGN KEY ("boundaryId") REFERENCES "IntensitySphereBoundary"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleProfile" ADD CONSTRAINT "ScaleProfile_referenceTemplateId_fkey" FOREIGN KEY ("referenceTemplateId") REFERENCES "DescriptionTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleProfileLevel" ADD CONSTRAINT "ScaleProfileLevel_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "ScaleProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleProfileLevel" ADD CONSTRAINT "ScaleProfileLevel_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "ScaleAttribute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleProfileLevel" ADD CONSTRAINT "ScaleProfileLevel_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "ScaleLevel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleJudgment" ADD CONSTRAINT "ScaleJudgment_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ScaleVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleJudgment" ADD CONSTRAINT "ScaleJudgment_leftProfileId_fkey" FOREIGN KEY ("leftProfileId") REFERENCES "ScaleProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleJudgment" ADD CONSTRAINT "ScaleJudgment_rightProfileId_fkey" FOREIGN KEY ("rightProfileId") REFERENCES "ScaleProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleJudgment" ADD CONSTRAINT "ScaleJudgment_repeatOfId_fkey" FOREIGN KEY ("repeatOfId") REFERENCES "ScaleJudgment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleFit" ADD CONSTRAINT "ScaleFit_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ScaleVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
