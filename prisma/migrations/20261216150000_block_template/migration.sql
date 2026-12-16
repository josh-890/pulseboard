-- A block remembers its template (inserted from it, or saved as it) — 2026-12-16; the template's preview shows them.
ALTER TABLE "DescriptionBlock" ADD COLUMN "templateId" TEXT;
CREATE INDEX "DescriptionBlock_templateId_idx" ON "DescriptionBlock"("templateId");
ALTER TABLE "DescriptionBlock" ADD CONSTRAINT "DescriptionBlock_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "DescriptionTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
