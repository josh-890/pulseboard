-- S5 Control (2026-12-15): a verb or a person mark brings a minimum abuse frame; the Control family's own rule.
ALTER TYPE "IntensityRuleKind" ADD VALUE 'CONTROL';
ALTER TABLE "IntensityAction" ADD COLUMN "bringsAbuseStepId" TEXT;
ALTER TABLE "IntensityAction" ADD CONSTRAINT "IntensityAction_bringsAbuseStepId_fkey" FOREIGN KEY ("bringsAbuseStepId") REFERENCES "IntensityStep"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "IntensityMark" ADD COLUMN "bringsAbuseStepId" TEXT;
ALTER TABLE "IntensityMark" ADD CONSTRAINT "IntensityMark_bringsAbuseStepId_fkey" FOREIGN KEY ("bringsAbuseStepId") REFERENCES "IntensityStep"("id") ON DELETE SET NULL ON UPDATE CASCADE;
