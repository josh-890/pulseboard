-- Scene-description model S2b (2026-12-14): what a derived act carries from its description for the value — the
-- participant aroused + mood, the act focus port + public frame. Pointers only, empty until the switch: no value moves.
ALTER TABLE "PhotoAct" ADD COLUMN     "focusContributionId" TEXT,
ADD COLUMN     "focusSiteId" TEXT,
ADD COLUMN     "publicId" TEXT;
ALTER TABLE "PhotoActParticipant" ADD COLUMN     "aroused" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "moodId" TEXT;
ALTER TABLE "PhotoAct" ADD CONSTRAINT "PhotoAct_focusContributionId_fkey" FOREIGN KEY ("focusContributionId") REFERENCES "SessionContribution"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PhotoAct" ADD CONSTRAINT "PhotoAct_focusSiteId_fkey" FOREIGN KEY ("focusSiteId") REFERENCES "IntensitySite"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PhotoAct" ADD CONSTRAINT "PhotoAct_publicId_fkey" FOREIGN KEY ("publicId") REFERENCES "IntensityExtra"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PhotoActParticipant" ADD CONSTRAINT "PhotoActParticipant_moodId_fkey" FOREIGN KEY ("moodId") REFERENCES "IntensityMood"("id") ON DELETE SET NULL ON UPDATE CASCADE;
