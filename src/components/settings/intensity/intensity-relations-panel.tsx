"use client";

import { setRelationshipRoleIntensityExtraAction } from "@/lib/actions/intensity-catalog-actions";
import { formatPoints } from "@/lib/intensity";
import type { IntensityCatalog } from "@/lib/services/intensity-catalog-service";
import { useCatalogCall } from "./use-catalog-call";

export type IntensityRelationsPanelProps = {
  roles: IntensityCatalog["relationRoles"];
  /** The Relation group's extras */
  relations: { id: string; name: string; points: number }[];
};

const card = "space-y-2 rounded-2xl border border-white/20 bg-card/70 p-3 shadow-sm backdrop-blur-md dark:border-white/10";

// Relation from the people (2026-12-03, Relation round): between two women the
// relation comes from their Connections — what each role is worth in an act
// they do together (the same act on the same photo). A man's relation is set
// per man in the session's panel.
export function IntensityRelationsPanel({ roles, relations }: IntensityRelationsPanelProps) {
  const { run } = useCatalogCall();
  return (
    <section aria-label="Relations from the Connections" className={card} data-testid="intensity-relations">
      {relations.length === 0 ? (
        <p className="text-muted-foreground px-1 text-xs italic">The catalog has no extra group called Relation.</p>
      ) : (
        <ul className="grid gap-1 sm:grid-cols-2">
          {roles.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2 px-1 text-xs">
              <span className="min-w-0 truncate">
                <span className="font-medium">{r.name}</span>
                {r.inverseName !== r.name && <span className="text-muted-foreground"> / {r.inverseName}</span>}
                <span className="text-muted-foreground"> · {r.category} · {r._count.relationships} recorded</span>
              </span>
              <select
                value={r.intensityExtraId ?? ""}
                onChange={(e) => run(() => setRelationshipRoleIntensityExtraAction(r.id, e.target.value || null))}
                aria-label={`What ${r.name} is worth between two women`}
                className="bg-muted/30 h-6 shrink-0 rounded-md border border-white/15 px-1 text-xs"
              >
                <option value="">— does not count</option>
                {relations.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} {formatPoints(x.points)}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
