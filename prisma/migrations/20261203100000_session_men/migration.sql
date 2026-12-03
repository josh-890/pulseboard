-- Men on camera told apart (2026-12-03, grilling round 3 — Relation): per man a
-- note and his relation to the women (an extra of the Relation group)
CREATE TABLE "SessionMan" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "note" TEXT,
    "relationExtraId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SessionMan_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SessionMan_sessionId_position_key" ON "SessionMan"("sessionId", "position");
CREATE INDEX "SessionMan_relationExtraId_idx" ON "SessionMan"("relationExtraId");
ALTER TABLE "SessionMan" ADD CONSTRAINT "SessionMan_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SessionMan" ADD CONSTRAINT "SessionMan_relationExtraId_fkey" FOREIGN KEY ("relationExtraId") REFERENCES "IntensityExtra"("id") ON DELETE SET NULL ON UPDATE CASCADE;
