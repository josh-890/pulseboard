import { prisma } from "@/lib/db";
import type { AreaInput } from "@/lib/tag-areas";

// Tag areas (2026-12-31): the Composer's paths and sections, read as the one structure every tag view is ordered by
// (pure ordering in src/lib/tag-areas.ts). Every section counts here, also those not shown in the Composer.
export async function getTagAreas(): Promise<AreaInput[]> {
  const paths = await prisma.composerPath.findMany({
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      name: true,
      sections: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          name: true,
          inComposer: true,
          groups: { orderBy: { sortOrder: "asc" }, select: { groupId: true } },
        },
      },
    },
  });
  return paths.map((p) => ({
    id: p.id,
    name: p.name,
    sections: p.sections.map((s) => ({
      id: s.id,
      name: s.name,
      inComposer: s.inComposer,
      groupIds: s.groups.map((g) => g.groupId),
    })),
  }));
}
