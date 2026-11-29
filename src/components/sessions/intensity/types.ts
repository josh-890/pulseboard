import type { PickerExtra, PickerGroup } from "@/components/intensity/intensity-extras-picker";

/** An actlet as a session needs it (2026-11-29): at most one of a group per photo */
export type SessionActlet = {
  id: string;
  name: string;
  description: string | null;
  points: number;
  groupId: string | null;
  /** The tags it implies — a photo carrying all of them gets it suggested */
  tagIds?: string[];
  /** In the act's side group (giving / receiving): set per person like a role, both allowed on one photo */
  isSide?: boolean;
};

/** The catalog as a session needs it: scenarios with their acts (lowest first), extras and groups */
export type SessionIntensityCatalog = {
  scenarios: {
    id: string;
    name: string;
    acts: {
      id: string;
      name: string;
      description: string | null;
      level: number;
      /** Its actlets (2026-11-29) — refinements and bonuses of this act alone */
      actlets?: SessionActlet[];
    }[];
  }[];
  groups: PickerGroup[];
  extras: PickerExtra[];
  /** The top of the tenant's scale */
  max: number;
  /** Bundles of acts and extras, in order — the panel's digits 1–9 (2026-10-24) */
  presets: { id: string; scenarioId: string; name: string; description: string | null; actIds: string[]; extraIds: string[] }[];
};

/** Remembers whether the intensity panel is open — read by the page, so it renders as left */
export const INTENSITY_PANEL_COOKIE = "pulseboard-intensity-panel";
