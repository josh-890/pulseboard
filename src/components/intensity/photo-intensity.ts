import { sessionExtraIds, type ActExtraOverride } from "@/lib/intensity";
import type { SessionIntensity, SessionManInfo } from "@/lib/services/intensity-service";
import type { SessionIntensityCatalog } from "@/components/sessions/intensity/types";
import type { Presentation } from "@/lib/intensity-presentation";

// Intensity where a photo is in hand (2026-11-28): the viewer and a gallery
// selection tick an act and link the photo in one step. This is what they
// know — plain data, built on the server from the session intensity the page
// already loads, so a server page can import it.

/** A lead in a session — the people an act can be recorded for */
export type PhotoLead = {
  contributionId: string;
  personId: string;
  /** `Name (ICG-ID)` */
  label: string;
  sexAtBirth: string | null;
  /** The acts ticked for them here, with their departures from the session extras and their actlets ticked */
  acts: { actId: string; overrides: ActExtraOverride[]; actletIds: string[] }[];
  /** Their session extras, the person's standing ones included (2026-11-30) — every act inherits them */
  extraIds: string[];
  /** Her relations to the other women of the session, from the Connections (2026-12-03) */
  related?: { personId: string; extraId: string; role: string }[];
};

export type PhotoIntensityData = {
  catalog: SessionIntensityCatalog;
  /** Session id → its leads */
  sessions: Record<string, PhotoLead[]>;
  /** Photo id → `contributionId:actId` of the acts it is evidence for */
  evidence: Record<string, string[]>;
  /** Photo id → `contributionId:actletId` of the actlets marked on it (2026-11-29) */
  marks: Record<string, string[]>;
  /** Photo id → `contributionId:signId` of the signs marked on it (2026-11-30) */
  signs: Record<string, string[]>;
  /** Session id → men on camera (2026-12-01): men are not recorded as people — null: not said */
  men: Record<string, number | null>;
  /** Session id → each man told apart (2026-12-03): M-position → note and relation */
  menInfo?: Record<string, SessionManInfo[]>;
  /** Photo id → `contributionId:actId` → the men named there (2026-12-03); absent: all of the session's */
  evidenceMen?: Record<string, Record<string, number[]>>;
  /** Photo id → `contributionId:actId` → its presentation there (2026-12-04): Exposure grade, Details size */
  evidenceShown?: Record<string, Record<string, Presentation>>;
  /** The spheres model (ADR-0036 round 6, S5b): photo id → each woman's photo acts there with her cached value; set
   * only in the spheres model — the gallery's crown, focus, pill, filter and sort read it instead of the acts */
  spheres?: Record<string, PhotoSphereAct[]>;
  /** The spheres model: photo-less acts per contribution — they count for her peak everywhere */
  spheresNoPhoto?: Record<string, PhotoSphereAct[]>;
  /** The description model (2026-12-16): photo id → the templates it uses — the tile's 🔗 */
  templates?: Record<string, { id: string; name: string }[]>;
};

export type PhotoSphereAct = { contributionId: string; value: number; act: string };

/** The key of one act of one lead */
export const actKey = (contributionId: string, actId: string) => `${contributionId}:${actId}`;
/** The key of one sign of one lead on a photo (2026-11-30) */
export const signKey = (contributionId: string, signId: string) => `${contributionId}:${signId}`;
/** The key of one actlet of one lead — its act follows from the actlet */
export const actletKey = (contributionId: string, actletId: string) => `${contributionId}:${actletId}`;

export function buildPhotoIntensity(
  catalog: SessionIntensityCatalog,
  sessions: { id: string; contributions: SessionIntensity }[],
): PhotoIntensityData {
  const evidence: Record<string, string[]> = {};
  const marks: Record<string, string[]> = {};
  const signs: Record<string, string[]> = {};
  const bySession: Record<string, PhotoLead[]> = {};
  const men: Record<string, number | null> = {};
  const menInfo: Record<string, SessionManInfo[]> = {};
  const evidenceMen: Record<string, Record<string, number[]>> = {};
  const evidenceShown: Record<string, Record<string, Presentation>> = {};
  for (const s of sessions) {
    men[s.id] = s.contributions[0]?.menOnCamera ?? null;
    menInfo[s.id] = s.contributions[0]?.men ?? [];
    bySession[s.id] = s.contributions.map((c) => {
      for (const a of c.acts) {
        for (const m of a.mediaIds) (evidence[m] ??= []).push(actKey(c.id, a.actId));
        for (const [m, named] of Object.entries(a.men ?? {})) (evidenceMen[m] ??= {})[actKey(c.id, a.actId)] = named;
        for (const [m, p] of Object.entries(a.shown ?? {})) (evidenceShown[m] ??= {})[actKey(c.id, a.actId)] = p;
        for (const [m, ids] of Object.entries(a.marks)) for (const id of ids) (marks[m] ??= []).push(actletKey(c.id, id));
      }
      for (const [m, ids] of Object.entries(c.signs)) for (const id of ids) (signs[m] ??= []).push(signKey(c.id, id));
      return {
        contributionId: c.id,
        personId: c.person.id,
        label: `${c.person.name} (${c.person.icgId})`,
        sexAtBirth: c.person.sexAtBirth,
        acts: c.acts.map((a) => ({ actId: a.actId, overrides: a.overrides, actletIds: a.actletIds })),
        related: c.related,
        extraIds: sessionExtraIds(
          c.extraIds,
          c.standing.map((x) => x.extraId),
          c.standing.filter((x) => x.off).map((x) => x.extraId),
        ),
      };
    });
  }
  return { catalog, sessions: bySession, evidence, marks, signs, men, menInfo, evidenceMen, evidenceShown };
}
