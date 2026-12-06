import type { IntensityCatalog } from "@/lib/services/intensity-catalog-service";
import { parseAnchors, parseMatrix } from "@/lib/intensity-presentation";
import type { SessionIntensityCatalog } from "./types";

/**
 * The catalog as the intensity panel needs it — on a session or on a set — or
 * null while it has no acts (then neither shows intensity)
 */
export function sessionIntensityCatalog(full: IntensityCatalog | null): SessionIntensityCatalog | null {
  if (!full || !full.scenarios.some((s) => s.acts.length > 0)) return null;
  // Presentation (2026-12-04): per ladder with it, the matrix and its anchors
  const shown = new Map(
    full.ladders.flatMap((l) => {
      const matrix = l.presentation ? parseMatrix(l.presentationMatrix) : null;
      return matrix ? [[l.id, { matrix, anchors: parseAnchors(l.exposureAnchors) }] as const] : [];
    }),
  );
  return {
    scenarios: full.scenarios.map((s) => ({
      id: s.id,
      name: s.name,
      acts: s.acts.map((a) => ({
        id: a.id,
        name: a.name,
        description: a.description,
        level: a.level,
        ladderId: a.ladderId,
        presentation: a.ladderId && shown.has(a.ladderId) ? { ...shown.get(a.ladderId)!, anchors: parseAnchors(a.exposureAnchors) ?? shown.get(a.ladderId)!.anchors } : null,
        actlets: a.actlets.map((x) => ({
          id: x.id,
          name: x.name,
          description: x.description,
          points: x.points,
          groupId: x.groupId,
          groupName: a.actletGroups.find((g) => g.id === x.groupId)?.name ?? null,
          tagIds: x.tags.map((t) => t.tagDefinition.id),
          tagSets: x.tags.map((t) => [
            t.tagDefinition.id,
            ...t.tagDefinition.children.map((c) => c.id),
            ...t.tagDefinition.extraChildren.map((c) => c.tag.id),
          ]),
          terms: x.tags.flatMap((t) => {
            const d = t.tagDefinition;
            const kids = [...d.children, ...d.extraChildren.map((c) => c.tag)];
            return [
              { term: d.name, via: d.name },
              ...d.aliases.map((a) => ({ term: a.name, via: d.name })),
              ...kids.flatMap((k) => [{ term: k.name, via: k.name }, ...k.aliases.map((a) => ({ term: a.name, via: k.name }))]),
            ];
          }),
          isSide: a.actletGroups.some((g) => g.id === x.groupId && g.isSide),
          isPartner: a.actletGroups.some((g) => g.id === x.groupId && g.isPartner),
          isRegion: a.actletGroups.some((g) => g.id === x.groupId && g.isRegion),
          notWithMan: x.notWithMan,
        })),
      })),
    })),
    max: full.max,
    model: full.model,
    groups: full.groups.map((g) => ({ id: g.id, name: g.name })),
    extras: full.extras.map((e) => ({
      id: e.id,
      name: e.name,
      points: e.points,
      groupId: e.groupId,
      isMax: e.isMax,
      offIn: e.offIn,
      // Retired into a sign (2026-11-30): kept where set, no longer chosen
      retired: e.placeAsSignId !== null,
    })),
    signs: full.signs.map((x) => ({ id: x.id, name: x.name, description: x.description, points: x.points, groupId: x.groupId })),
    signGroups: full.signGroups,
    ladders: full.ladders.map((l) => ({ id: l.id, name: l.name, color: l.color })),
  };
}
