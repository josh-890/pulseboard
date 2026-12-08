-- A woman of the act penetrating with an object — a strap-on (2026-12-08)
ALTER TABLE "PhotoActFill" ADD COLUMN "contributionId" TEXT;
ALTER TABLE "PhotoActFill" ADD CONSTRAINT "PhotoActFill_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "SessionContribution"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "PhotoActFill_contributionId_idx" ON "PhotoActFill"("contributionId");
