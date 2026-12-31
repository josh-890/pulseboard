// Tag areas (2026-12-31): one structure for every tag view. The Composer's paths are the AREAS, its sections the
// sections, each tag group lives in exactly one section. The Tags page navigates by area › section, Settings › Tag
// groups lists the groups under area headings in the same order (palette and facet panel: open question); groups in no section
// come last under "Without area". Pure.

export const WITHOUT_AREA = "Without area";

export type AreaInput = {
  id: string;
  name: string;
  sections: { id: string; name: string; inComposer: boolean; groupIds: string[] }[];
};

export type OutlineSection<G> = { id: string; name: string; inComposer: boolean; groups: G[] };
export type OutlineArea<G> = { id: string | null; name: string; sections: OutlineSection<G>[] };

/**
 * The areas with their sections and groups, in area order; groups no section holds form the last area "Without area"
 * (one section of the same name), in the order given. Unknown group ids are skipped, a group listed twice keeps its
 * first home; empty sections stay (they can be filled).
 */
export function areaOutline<G extends { id: string }>(areas: readonly AreaInput[], groups: readonly G[]): OutlineArea<G>[] {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const placed = new Set<string>();
  const out: OutlineArea<G>[] = areas.map((a) => ({
    id: a.id,
    name: a.name,
    sections: a.sections.map((s) => ({
      id: s.id,
      name: s.name,
      inComposer: s.inComposer,
      groups: s.groupIds.flatMap((id) => {
        const g = byId.get(id);
        if (!g || placed.has(id)) return [];
        placed.add(id);
        return [g];
      }),
    })),
  }));
  const rest = groups.filter((g) => !placed.has(g.id));
  if (rest.length) out.push({ id: null, name: WITHOUT_AREA, sections: [{ id: "without-area", name: WITHOUT_AREA, inComposer: false, groups: rest }] });
  return out;
}

/** The groups in area order, each with its area's name — for lists that show area headings */
export function groupsInAreaOrder<G extends { id: string }>(areas: readonly AreaInput[], groups: readonly G[]): (G & { area: string })[] {
  return areaOutline(areas, groups).flatMap((a) => a.sections.flatMap((s) => s.groups.map((g) => ({ ...g, area: a.name }))));
}

/** Whether a list row starts a new area (the heading goes above it) */
export function startsArea(list: readonly { area?: string | null }[], i: number): boolean {
  return i === 0 || (list[i]!.area ?? null) !== (list[i - 1]!.area ?? null);
}
