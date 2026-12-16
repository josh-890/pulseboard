-- Template favourites: photos marked as good examples of a template, at most three (2026-12-16).
CREATE TABLE "DescriptionTemplateFavorite" (
  "templateId" TEXT NOT NULL,
  "mediaItemId" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DescriptionTemplateFavorite_pkey" PRIMARY KEY ("templateId", "mediaItemId")
);
CREATE INDEX "DescriptionTemplateFavorite_mediaItemId_idx" ON "DescriptionTemplateFavorite"("mediaItemId");
ALTER TABLE "DescriptionTemplateFavorite" ADD CONSTRAINT "DescriptionTemplateFavorite_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "DescriptionTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DescriptionTemplateFavorite" ADD CONSTRAINT "DescriptionTemplateFavorite_mediaItemId_fkey" FOREIGN KEY ("mediaItemId") REFERENCES "MediaItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
