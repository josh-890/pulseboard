-- Scale calibration (2026-12-20): contradictions in the judgments — the history of answers changed to resolve them,
-- and the ones marked intended. New tables only; no data changes.

-- CreateTable
CREATE TABLE "ScaleJudgmentRevision" (
    "id" TEXT NOT NULL,
    "judgmentId" TEXT NOT NULL,
    "oldChoice" INTEGER NOT NULL,
    "oldStrength" INTEGER,
    "newChoice" INTEGER NOT NULL,
    "newStrength" INTEGER,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScaleJudgmentRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScaleIssueAccepted" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScaleIssueAccepted_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ScaleJudgmentRevision_judgmentId_idx" ON "ScaleJudgmentRevision"("judgmentId");

-- CreateIndex
CREATE UNIQUE INDEX "ScaleIssueAccepted_versionId_kind_key_key" ON "ScaleIssueAccepted"("versionId", "kind", "key");

-- AddForeignKey
ALTER TABLE "ScaleJudgmentRevision" ADD CONSTRAINT "ScaleJudgmentRevision_judgmentId_fkey" FOREIGN KEY ("judgmentId") REFERENCES "ScaleJudgment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleIssueAccepted" ADD CONSTRAINT "ScaleIssueAccepted_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ScaleVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
