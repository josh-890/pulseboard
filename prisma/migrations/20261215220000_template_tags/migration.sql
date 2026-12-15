-- Description templates may set photo tags when inserted (a style: lingerie, oiled …), 2026-12-15.
ALTER TABLE "DescriptionTemplate" ADD COLUMN "tagIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
