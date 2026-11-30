import { sessionExtraIds, type ActExtraOverride } from "@/lib/intensity";
import type { SessionIntensity } from "@/lib/services/intensity-service";
import type { SessionIntensityCatalog } from "@/components/sessions/intensity/types";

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
};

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
  for (const s of sessions) {
    men[s.id] = s.contributions[0]?.menOnCamera ?? null;
    bySession[s.id] = s.contributions.map((c) => {
      for (const a of c.acts) {
        for (const m of a.mediaIds) (evidence[m] ??= []).push(actKey(c.id, a.actId));
        for (const [m, ids] of Object.entries(a.marks)) for (const id of ids) (marks[m] ??= []).push(actletKey(c.id, id));
      }
      for (const [m, ids] of Object.entries(c.signs)) for (const id of ids) (signs[m] ??= []).push(signKey(c.id, id));
      return {
        contributionId: c.id,
        personId: c.person.id,
        label: `${c.person.name} (${c.person.icgId})`,
        sexAtBirth: c.person.sexAtBirth,
        acts: c.acts.map((a) => ({ actId: a.actId, overrides: a.overrides, actletIds: a.actletIds })),
        extraIds: sessionExtraIds(
          c.extraIds,
          c.standing.map((x) => x.extraId),
          c.standing.filter((x) => x.off).map((x) => x.extraId),
        ),
      };
    });
  }
  return { catalog, sessions: bySession, evidence, marks, signs, men };
}

/** An act already ticked in the session, offered as a quick pick (2026-11-28) */
export type QuickAct = {
  act: { id: string; name: string; level: number; scenarioName: string };
  /** An act + actlet ticked here (2026-11-29) — counts as an act of its own */
  actlet?: { id: string; name: string; points: number };
  /** Of the people in hand, who has it ticked — a quick pick links them, it never ticks anew */
  personIds: string[];
  /** Photos linked to it for them, across the gallery */
  linkedCount: number;
};

/**
 * The quick picks for the people in hand: the acts ticked for their leads,
 * the recently used first (most recent first), the rest highest level first.
 */
export function quickActsOf(
  leads: { contributionId: string; personId: string }[],
  ticks: Set<string>,
  linkedCount: Map<string, number>,
  actById: Map<string, QuickAct["act"]>,
  recent: string[],
  actlets?: { ticks: Set<string>; byId: Map<string, NonNullable<QuickAct["actlet"]> & { actId: string }> },
): QuickAct[] {
  const byAct = new Map<string, QuickAct>();
  /** The key a quick pick is known by — its actlet's id, or its act's */
  const keyOf = (q: QuickAct) => q.actlet?.id ?? q.act.id;
  for (const lead of leads) {
    const prefix = `${lead.contributionId}:`;
    for (const key of ticks) {
      if (!key.startsWith(prefix)) continue;
      const act = actById.get(key.slice(prefix.length));
      if (!act) continue;
      const q = byAct.get(act.id) ?? { act, personIds: [], linkedCount: 0 };
      if (!q.personIds.includes(lead.personId)) q.personIds.push(lead.personId);
      q.linkedCount += linkedCount.get(key) ?? 0;
      byAct.set(act.id, q);
    }
    if (!actlets) continue;
    for (const key of actlets.ticks) {
      if (!key.startsWith(prefix)) continue;
      const actlet = actlets.byId.get(key.slice(prefix.length));
      const act = actlet && ticks.has(`${prefix}${actlet.actId}`) ? actById.get(actlet.actId) : undefined;
      if (!actlet || !act) continue;
      const q = byAct.get(actlet.id) ?? { act, actlet: { id: actlet.id, name: actlet.name, points: actlet.points }, personIds: [], linkedCount: 0 };
      if (!q.personIds.includes(lead.personId)) q.personIds.push(lead.personId);
      q.linkedCount += linkedCount.get(key) ?? 0;
      byAct.set(actlet.id, q);
    }
  }
  const rank = (id: string) => {
    const i = recent.indexOf(id);
    return i === -1 ? Number.POSITIVE_INFINITY : i;
  };
  const level = (q: QuickAct) => q.act.level + (q.actlet?.points ?? 0);
  return [...byAct.values()].sort(
    (a, b) => rank(keyOf(a)) - rank(keyOf(b)) || level(b) - level(a) || a.act.name.localeCompare(b.act.name) || Number(!!a.actlet) - Number(!!b.actlet),
  );
}
