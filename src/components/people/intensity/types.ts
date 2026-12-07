import type { PersonIntensity } from "@/lib/intensity-person";
import type { PersonActEvidence } from "@/lib/services/intensity-service";
import type { SphereProfile } from "@/lib/services/person-sphere-intensity-service";
import type { GalleryItem } from "@/lib/types";

/** What the person page needs for the Intensity gauge and tab (ADR-0036) */
export type PersonIntensityData = {
  summary: PersonIntensity;
  /** The top of the tenant's scale — for the gauge, the course and the colours */
  max: number;
  scale: { value: number; title: string | null; description: string | null }[];
  /** Named lines on the scale — the zones the tab's ladder falls into (2026-11-28) */
  boundaries: { value: number; title: string; description: string | null }[];
  scenarios: {
    id: string;
    name: string;
    acts: {
      id: string;
      name: string;
      description: string | null;
      level: number;
      /** Its actlets (2026-11-29) — act + actlets shown on one photo is an entry of its own */
      actlets?: { id: string; name: string; points: number; isRegion?: boolean }[];
    }[];
  }[];
  /** Act id → the photos that show it (slice 3b) */
  evidence: PersonActEvidence;
  /** The evidence photos as gallery items — the tab's viewer (2026-11-28) */
  evidenceItems: GalleryItem[];
  /** Extras that stand for the person in every session (2026-11-30): those that can, and those set */
  /** Her intensity traits (ADR-0036 round 6, S7): extras standing for her in every session, each with its reason;
   * edited under Edit person, shown here and in the header */
  standing?: { personId: string; traits: IntensityTrait[] };
  /** The spheres model (ADR-0036 round 6, S5b): the profile per sphere and strand — the scenarios are the spheres,
   * the acts the photo acts' descriptions; the catalogue matrix gives way to it */
  profile?: SphereProfile;
};

/** An intensity trait of a person: a standing extra with the reason she carries it */
export type IntensityTrait = { extraId: string; name: string; points: number; reason: string | null };
