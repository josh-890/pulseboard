import type { ActExtraOverride } from "@/lib/intensity";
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
  /** The acts ticked for them here, with their departures from the session extras */
  acts: { actId: string; overrides: ActExtraOverride[] }[];
  /** Their session extras — every act inherits them */
  extraIds: string[];
};

export type PhotoIntensityData = {
  catalog: SessionIntensityCatalog;
  /** Session id → its leads */
  sessions: Record<string, PhotoLead[]>;
  /** Photo id → `contributionId:actId` of the acts it is evidence for */
  evidence: Record<string, string[]>;
};

/** The key of one act of one lead */
export const actKey = (contributionId: string, actId: string) => `${contributionId}:${actId}`;

export function buildPhotoIntensity(
  catalog: SessionIntensityCatalog,
  sessions: { id: string; contributions: SessionIntensity }[],
): PhotoIntensityData {
  const evidence: Record<string, string[]> = {};
  const bySession: Record<string, PhotoLead[]> = {};
  for (const s of sessions) {
    bySession[s.id] = s.contributions.map((c) => {
      for (const a of c.acts) for (const m of a.mediaIds) (evidence[m] ??= []).push(actKey(c.id, a.actId));
      return {
        contributionId: c.id,
        personId: c.person.id,
        label: `${c.person.name} (${c.person.icgId})`,
        sexAtBirth: c.person.sexAtBirth,
        acts: c.acts.map((a) => ({ actId: a.actId, overrides: a.overrides })),
        extraIds: c.extraIds,
      };
    });
  }
  return { catalog, sessions: bySession, evidence };
}

/** An act already ticked in the session, offered as a quick pick (2026-11-28) */
export type QuickAct = {
  act: { id: string; name: string; level: number; scenarioName: string };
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
): QuickAct[] {
  const byAct = new Map<string, QuickAct>();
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
  }
  const rank = (id: string) => {
    const i = recent.indexOf(id);
    return i === -1 ? Number.POSITIVE_INFINITY : i;
  };
  return [...byAct.values()].sort(
    (a, b) => rank(a.act.id) - rank(b.act.id) || b.act.level - a.act.level || a.act.name.localeCompare(b.act.name),
  );
}
