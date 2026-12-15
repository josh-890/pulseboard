import type { PickerExtra, PickerGroup } from "@/components/intensity/intensity-extras-picker";

/** An actlet as a session needs it (2026-11-29): at most one of a group per photo */
export type SessionActlet = {
  id: string;
  name: string;
  description: string | null;
  points: number;
  groupId: string | null;
  /** Its group's name (2026-12-02) — a line of the picker's card */
  groupName?: string | null;
  /** The tags it implies — a photo carrying all of them gets it suggested */
  tagIds?: string[];
  /** Per implied tag, it and the tags under it (2026-11-30): a photo with one of each gets it suggested */
  tagSets?: string[][];
  /** Words that find it in the act picker (2026-11-30): its tags, their synonyms and the kinds under them — `via` names the tag */
  terms?: { term: string; via: string }[];
  /** In the act's side group (giving / receiving): set per person like a role, both allowed on one photo */
  isSide?: boolean;
  /** In the act's partner group (Woman / Man, 2026-12-01): set per person like a role, one per photo */
  isPartner?: boolean;
  /** In the act's Region group (2026-12-04): several on one photo, the highest counts */
  isRegion?: boolean;
  /** A side no woman takes with a man (2026-12-02): giving Cunnilingus */
  notWithMan?: boolean;
};

/** A sign as a session needs it (2026-11-30): at most one of a group per person and photo */
export type SessionSign = {
  id: string;
  name: string;
  description: string | null;
  points: number;
  groupId: string | null;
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
      /** Its ladder (2026-12-01) — the picker groups the list by it */
      ladderId?: string | null;
      /** Its actlets (2026-11-29) — refinements and bonuses of this act alone */
      actlets?: SessionActlet[];
      /** Presentation (2026-12-04): its ladder's Exposure × Details matrix and the Exposure anchors (its own or the ladder's); null: none */
      presentation?: { matrix: number[][]; anchors: string[] | null } | null;
    }[];
  }[];
  groups: PickerGroup[];
  extras: PickerExtra[];
  /** The top of the tenant's scale */
  max: number;
  /** Which model the views read (ADR-0036 round 6, S5) — the rating panel opens its card by default */
  model?: "acts" | "spheres" | "description";
  /** Signs (2026-11-30): marked per photo and person, they lift every act of theirs there */
  signs?: SessionSign[];
  signGroups?: { id: string; name: string }[];
  /** Ladders (2026-12-01), in order — families of acts, a colour each */
  ladders?: { id: string; name: string; color: string }[];
  /** Bundles of acts and extras, in order — the panel's digits 1–9 (2026-10-24) */
};

/** Remembers whether the intensity panel is open — read by the page, so it renders as left */
export const INTENSITY_PANEL_COOKIE = "pulseboard-intensity-panel";
