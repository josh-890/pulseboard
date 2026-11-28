-- Actlets (ADR-0036 amendment 2026-11-29): refinements and bonuses that belong to one act alone.
-- Ticks and per-photo marks hang on ContributionAct / ContributionActMedia with cascade: unlinking,
-- unticking or deleting takes them with it. Tags are only referenced (IntensityActletTag), never written.

-- CreateTable
CREATE TABLE "IntensityActlet" (
    "id" TEXT NOT NULL,
    "actId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "points" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "groupId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntensityActlet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntensityActletGroup" (
    "id" TEXT NOT NULL,
    "actId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntensityActletGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntensityActletTag" (
    "actletId" TEXT NOT NULL,
    "tagDefinitionId" TEXT NOT NULL,

    CONSTRAINT "IntensityActletTag_pkey" PRIMARY KEY ("actletId","tagDefinitionId")
);

-- CreateTable
CREATE TABLE "ContributionActActlet" (
    "contributionActId" TEXT NOT NULL,
    "actletId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContributionActActlet_pkey" PRIMARY KEY ("contributionActId","actletId")
);

-- CreateTable
CREATE TABLE "ContributionActMediaActlet" (
    "contributionActId" TEXT NOT NULL,
    "mediaItemId" TEXT NOT NULL,
    "actletId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContributionActMediaActlet_pkey" PRIMARY KEY ("contributionActId","mediaItemId","actletId")
);

-- CreateIndex
CREATE INDEX "IntensityActlet_groupId_idx" ON "IntensityActlet"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "IntensityActlet_actId_name_key" ON "IntensityActlet"("actId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "IntensityActletGroup_actId_name_key" ON "IntensityActletGroup"("actId", "name");

-- CreateIndex
CREATE INDEX "IntensityActletTag_tagDefinitionId_idx" ON "IntensityActletTag"("tagDefinitionId");

-- CreateIndex
CREATE INDEX "ContributionActActlet_actletId_idx" ON "ContributionActActlet"("actletId");

-- CreateIndex
CREATE INDEX "ContributionActMediaActlet_actletId_idx" ON "ContributionActMediaActlet"("actletId");

-- CreateIndex
CREATE INDEX "ContributionActMediaActlet_mediaItemId_idx" ON "ContributionActMediaActlet"("mediaItemId");

-- AddForeignKey
ALTER TABLE "IntensityActlet" ADD CONSTRAINT "IntensityActlet_actId_fkey" FOREIGN KEY ("actId") REFERENCES "IntensityAct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntensityActlet" ADD CONSTRAINT "IntensityActlet_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "IntensityActletGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntensityActletGroup" ADD CONSTRAINT "IntensityActletGroup_actId_fkey" FOREIGN KEY ("actId") REFERENCES "IntensityAct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntensityActletTag" ADD CONSTRAINT "IntensityActletTag_actletId_fkey" FOREIGN KEY ("actletId") REFERENCES "IntensityActlet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntensityActletTag" ADD CONSTRAINT "IntensityActletTag_tagDefinitionId_fkey" FOREIGN KEY ("tagDefinitionId") REFERENCES "tag_definition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContributionActActlet" ADD CONSTRAINT "ContributionActActlet_contributionActId_fkey" FOREIGN KEY ("contributionActId") REFERENCES "ContributionAct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContributionActActlet" ADD CONSTRAINT "ContributionActActlet_actletId_fkey" FOREIGN KEY ("actletId") REFERENCES "IntensityActlet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContributionActMediaActlet" ADD CONSTRAINT "ContributionActMediaActlet_contributionActId_mediaItemId_fkey" FOREIGN KEY ("contributionActId", "mediaItemId") REFERENCES "ContributionActMedia"("contributionActId", "mediaItemId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContributionActMediaActlet" ADD CONSTRAINT "ContributionActMediaActlet_actletId_fkey" FOREIGN KEY ("actletId") REFERENCES "IntensityActlet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

