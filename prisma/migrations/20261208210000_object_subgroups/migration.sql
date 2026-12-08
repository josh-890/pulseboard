-- Object subgroups (2026-12-08): a group may sit under another, up to three levels
ALTER TABLE "IntensityObjectGroup" ADD COLUMN "parentId" TEXT;
ALTER TABLE "IntensityObjectGroup" ADD CONSTRAINT "IntensityObjectGroup_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "IntensityObjectGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "IntensityObjectGroup_parentId_idx" ON "IntensityObjectGroup"("parentId");
