"use client";

import { useStoredValue } from "@/lib/hooks/use-stored-value";
import type { EditorPort } from "@/lib/services/description-editor-service";

export type Closeness = EditorPort["closeness"];

/** The port groups (2026-12-16 — the user: toggles ni · i · g, default g only), genital first */
export const PORT_GROUPS: { id: Closeness; short: string; label: string }[] = [
  { id: "GENITAL", short: "g", label: "genital" },
  { id: "INTIMATE", short: "i", label: "intimate" },
  { id: "NONE", short: "ni", label: "not intimate" },
];

/** Which port groups the canvas's menus list — remembered per browser, the same in every menu */
export function usePortGroups(): { shown: Set<Closeness>; toggle: (g: Closeness) => void } {
  const [raw, set] = useStoredValue<string>("graph-port-groups", "GENITAL");
  const shown = new Set(raw.split(",").filter(Boolean) as Closeness[]);
  const toggle = (g: Closeness) => { const n = new Set(shown); if (n.has(g)) n.delete(g); else n.add(g); set([...n].join(",")); };
  return { shown, toggle };
}
