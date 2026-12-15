-- S5 clean-up (2026-12-15): a description and its derived acts point at the DescriptionTemplate, no longer at the old
-- preset. Existing links are carried over through DescriptionTemplate.presetId; one without a template is dropped.
ALTER TABLE "PhotoDescription" DROP CONSTRAINT "PhotoDescription_templateId_fkey";
UPDATE "PhotoDescription" d SET "templateId" = t.id FROM "DescriptionTemplate" t WHERE t."presetId" = d."templateId";
UPDATE "PhotoDescription" d SET "templateId" = NULL WHERE d."templateId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "DescriptionTemplate" t WHERE t.id = d."templateId");
ALTER TABLE "PhotoDescription" ADD CONSTRAINT "PhotoDescription_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "DescriptionTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PhotoAct" ADD COLUMN "templateId" TEXT;
ALTER TABLE "PhotoAct" ADD CONSTRAINT "PhotoAct_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "DescriptionTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "PhotoAct_templateId_idx" ON "PhotoAct"("templateId");
-- the derived acts take their description's template; the preset link stays only on the old model's acts
UPDATE "PhotoAct" a SET "templateId" = d."templateId", "presetId" = NULL FROM "PhotoDescription" d WHERE d.id = a."descriptionId";
