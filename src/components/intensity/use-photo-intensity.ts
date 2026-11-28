"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { applyActToPhotosAction, setContributionActExtrasByActAction, undoApplyActToPhotosAction, unlinkActFromPhotosAction } from "@/lib/actions/intensity-actions";
import { imageShownIds } from "@/lib/image-shown";
import { overridesFor, suggestScenarioIds, type ActExtraOverride } from "@/lib/intensity";
import type { GalleryItem } from "@/lib/types";
import type { GalleryCastMember } from "@/lib/types/gallery";
import { actKey, quickActsOf, type PhotoIntensityData, type PhotoLead } from "./photo-intensity";

/** Who a photo shows, as far as intensity goes */
export type PeopleOnPhoto = {
  /** Its session — null when the gallery does not know it */
  sessionId: string | null;
  /** The leads it shows: an act can be recorded for them */
  leads: PhotoLead[];
  /** Others it shows (only appearing): they count for the scenario, carry no intensity */
  others: { id: string; label: string }[];
};

export type ActState = "all" | "some" | "none";

/** A person's side in a giving/receiving act (2026-11-28) — receiving unless set */
export type ActRole = "giving" | "receiving" | "both";

// The intensity of the photos in hand (2026-11-28), shared by the viewer and a
// gallery selection: shown at once, saved behind — the server's copy wins
// whenever it changes (a save here, the panel, another tab). Picking an act
// ticks it for the chosen people where missing and links the photos.
export function usePhotoIntensity(
  data: PhotoIntensityData | undefined,
  { cast, sessionId: fallbackSessionId }: { cast: GalleryCastMember[]; sessionId?: string },
) {
  const [seen, setSeen] = useState(data);
  const [ticks, setTicks] = useState<Set<string>>(() => ticksOf(data));
  const [evidence, setEvidence] = useState<Record<string, string[]>>(data?.evidence ?? {});
  // An act's own departures from the session extras, by `contributionId:actId`
  const [overrides, setOverrides] = useState<Record<string, ActExtraOverride[]>>(() => overridesOf(data));
  // The people last picked — kept while paging, where they are on the photo
  const [picked, setPicked] = useState<string[]>([]);
  // Each person's side for giving/receiving acts — kept while paging, like the people
  const [roles, setRoles] = useState<Record<string, ActRole>>({});
  // The acts linked or armed here, most recent first — the quick picks lead with them
  const [recent, setRecent] = useState<string[]>([]);
  const [, startTransition] = useTransition();
  if (seen !== data) {
    setSeen(data);
    setTicks(ticksOf(data));
    setEvidence(data?.evidence ?? {});
    setOverrides(overridesOf(data));
  }

  const castById = useMemo(() => new Map(cast.map((c) => [c.id, c])), [cast]);
  const actById = useMemo(
    () => new Map((data?.catalog.scenarios ?? []).flatMap((s) => s.acts.map((a) => [a.id, { ...a, scenarioId: s.id, scenarioName: s.name }] as const))),
    [data],
  );

  const peopleOn = useCallback(
    (item: GalleryItem): PeopleOnPhoto => {
      const sessionId = item.sessionId ?? fallbackSessionId ?? null;
      const leads = (sessionId && data?.sessions[sessionId]) || [];
      // Without per-photo cast the gallery shows every lead
      const shown = item.sessionCastIds ? new Set(imageShownIds(item)) : null;
      const visible = shown ? leads.filter((l) => shown.has(l.personId)) : leads;
      const leadIds = new Set(leads.map((l) => l.personId));
      const others = shown
        ? [...shown]
            .filter((id) => !leadIds.has(id))
            .map((id) => {
              const c = castById.get(id);
              return { id, label: c ? `${c.name}${c.icgId ? ` (${c.icgId})` : ""}` : id };
            })
        : [];
      return { sessionId, leads: visible, others };
    },
    [data, fallbackSessionId, castById],
  );

  /** The scenario the photo suggests — from who is on it, not the session's cast */
  const suggestedScenarioId = useCallback(
    (item: GalleryItem, forPersonId?: string): string | null => {
      const on = peopleOn(item);
      const sexes = [
        ...on.leads.map((l) => ({ id: l.personId, sex: l.sexAtBirth })),
        ...on.others.map((o) => ({ id: o.id, sex: castById.get(o.id)?.sexAtBirth ?? null })),
      ];
      if (sexes.length === 0) return null;
      const self = sexes.find((s) => s.id === forPersonId) ?? sexes[0]!;
      const ids = suggestScenarioIds(
        self.sex,
        sexes.filter((s) => s !== self).map((s) => s.sex),
      );
      return ids.find((id) => data?.catalog.scenarios.some((s) => s.id === id)) ?? null;
    },
    [peopleOn, castById, data],
  );

  /** Whom an act goes to on this photo: the last picked who are on it, else the only lead, else the first */
  const chosenOn = useCallback(
    (item: GalleryItem): string[] => {
      const leads = peopleOn(item).leads.map((l) => l.personId);
      const kept = picked.filter((id) => leads.includes(id));
      if (kept.length) return kept;
      return leads.slice(0, 1);
    },
    [peopleOn, picked],
  );

  const leadsOf = useCallback(
    (items: GalleryItem[], personIds: string[]) =>
      items.flatMap((item) => peopleOn(item).leads.filter((l) => personIds.includes(l.personId)).map((l) => ({ item, lead: l }))),
    [peopleOn],
  );

  /** Whether the chosen people have the act ticked, and the photos as its evidence */
  const stateAt = useCallback(
    (items: GalleryItem[], personIds: string[], actId: string): { ticked: ActState; linked: ActState } => {
      const pairs = leadsOf(items, personIds);
      const of = (n: number): ActState => (n === 0 ? "none" : n === pairs.length ? "all" : "some");
      if (pairs.length === 0) return { ticked: "none", linked: "none" };
      const keys = pairs.map((p) => ({ key: actKey(p.lead.contributionId, actId), media: p.item.id }));
      // Ticked: per lead (several photos of one session share a tick); linked: per photo and lead
      const tickKeys = [...new Set(keys.map((k) => k.key))];
      const tickedN = tickKeys.filter((k) => ticks.has(k)).length;
      return {
        ticked: tickedN === 0 ? "none" : tickedN === tickKeys.length ? "all" : "some",
        linked: of(keys.filter((k) => evidence[k.media]?.includes(k.key)).length),
      };
    },
    [leadsOf, ticks, evidence],
  );

  /** The acts a photo is evidence for, with whose they are */
  const linkedOn = useCallback(
    (item: GalleryItem) => {
      const leads = new Map(peopleOn(item).leads.map((l) => [l.contributionId, l]));
      return (evidence[item.id] ?? []).flatMap((key) => {
        const [contributionId, actId] = key.split(":") as [string, string];
        const lead = leads.get(contributionId);
        const act = actById.get(actId);
        return lead && act ? [{ key, lead, act }] : [];
      });
    },
    [evidence, peopleOn, actById],
  );

  /** Photos linked per act of a lead (`contributionId:actId` → count) */
  const linkedCount = useMemo(() => {
    const out = new Map<string, number>();
    for (const keys of Object.values(evidence)) for (const k of keys) out.set(k, (out.get(k) ?? 0) + 1);
    return out;
  }, [evidence]);

  /** The acts already ticked for these people where the photos are — offered as quick picks */
  const quickActs = useCallback(
    (items: GalleryItem[], personIds: string[]) => {
      const leads = leadsOf(items, personIds).map((p) => p.lead);
      const unique = [...new Map(leads.map((l) => [l.contributionId, l])).values()];
      return quickActsOf(unique, ticks, linkedCount, actById, recent);
    },
    [leadsOf, ticks, linkedCount, actById, recent],
  );

  /** An act was used (linked or armed): it leads the quick picks */
  const noteUsed = useCallback((actIds: string[]) => setRecent((prev) => [...actIds, ...prev.filter((id) => !actIds.includes(id))].slice(0, 20)), []);

  const restore = useCallback(() => {
    setTicks(ticksOf(data));
    setEvidence(data?.evidence ?? {});
  }, [data]);

  /** Ticks the act for the chosen people where missing and links the photos */
  const apply = useCallback(
    (items: GalleryItem[], personIds: string[], actId: string) => {
      const pairs = leadsOf(items, personIds);
      const act = actById.get(actId);
      if (pairs.length === 0 || !act) return;
      noteUsed([actId]);
      setTicks((prev) => new Set([...prev, ...pairs.map((p) => actKey(p.lead.contributionId, actId))]));
      setEvidence((prev) => {
        const next = { ...prev };
        for (const p of pairs) {
          const key = actKey(p.lead.contributionId, actId);
          if (!(next[p.item.id] ?? []).includes(key)) next[p.item.id] = [...(next[p.item.id] ?? []), key];
        }
        return next;
      });
      const who = [...new Set(pairs.map((p) => p.lead.label))];
      startTransition(async () => {
        const result = await applyActToPhotosAction(personIds, actId, [...new Set(items.map((i) => i.id))]);
        if (!result.success || !result.undo) {
          toast.error(result.error ?? "Could not save");
          restore();
          return;
        }
        const undo = result.undo;
        const photos = items.length === 1 ? "this photo" : `${items.length} photos`;
        toast(`${act.name} — ${who.join(", ")}: ${photos} as evidence`, {
          description: undo.createdActIds.length ? `Newly ticked${who.length > 1 ? ` (${undo.createdActIds.length})` : ""}` : undefined,
          action: {
            label: "Undo",
            onClick: () =>
              startTransition(async () => {
                const r = await undoApplyActToPhotosAction(undo);
                if (!r.success) toast.error(r.error ?? "Could not undo");
              }),
          },
        });
      });
    },
    [leadsOf, actById, restore, noteUsed],
  );

  /** Takes the photos back as evidence for the act — the tick stays */
  const unlink = useCallback(
    (items: GalleryItem[], personIds: string[], actId: string) => {
      const pairs = leadsOf(items, personIds);
      if (pairs.length === 0) return;
      setEvidence((prev) => {
        const next = { ...prev };
        for (const p of pairs) {
          const key = actKey(p.lead.contributionId, actId);
          next[p.item.id] = (next[p.item.id] ?? []).filter((k) => k !== key);
        }
        return next;
      });
      startTransition(async () => {
        const result = await unlinkActFromPhotosAction(personIds, actId, [...new Set(items.map((i) => i.id))]);
        if (!result.success) {
          toast.error(result.error ?? "Could not save");
          restore();
        }
      });
    },
    [leadsOf, restore],
  );

  /** The acts ticked for a lead, by id — what the viewer's panel lists */
  const actsOf = useCallback(
    (contributionId: string) =>
      [...ticks]
        .filter((k) => k.startsWith(`${contributionId}:`))
        .map((k) => actById.get(k.slice(contributionId.length + 1)))
        .filter((a) => a !== undefined)
        .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name)),
    [ticks, actById],
  );

  /** The extras an act of a lead carries: the session's with its own departures */
  const extrasOf = useCallback(
    (lead: PhotoLead, actId: string) => {
      const own = overrides[actKey(lead.contributionId, actId)] ?? [];
      const selected = lead.extraIds.filter((id) => !own.some((o) => o.mode === "DROP" && o.extraId === id));
      for (const o of own) if (o.mode === "ADD" && !selected.includes(o.extraId)) selected.push(o.extraId);
      return { inherited: lead.extraIds, selected };
    },
    [overrides],
  );

  /** Refines an act's extras for one lead — saved behind */
  const setActExtras = useCallback(
    (lead: PhotoLead, actId: string, extraIds: string[]) => {
      const own = overridesFor(lead.extraIds, extraIds);
      setOverrides((prev) => ({ ...prev, [actKey(lead.contributionId, actId)]: own }));
      startTransition(async () => {
        const result = await setContributionActExtrasByActAction(lead.contributionId, actId, extraIds);
        if (!result.success) {
          toast.error(result.error ?? "Could not save");
          setOverrides(overridesOf(data));
        }
      });
    },
    [data],
  );

  const roleOf = useCallback((personId: string): ActRole => roles[personId] ?? "receiving", [roles]);
  const setRole = useCallback((personId: string, role: ActRole) => setRoles((prev) => ({ ...prev, [personId]: role })), []);
  /** Two people trade sides */
  const swapRoles = useCallback(
    (a: string, b: string) => setRoles((prev) => ({ ...prev, [a]: prev[b] ?? "receiving", [b]: prev[a] ?? "receiving" })),
    [],
  );
  const resetRoles = useCallback(() => setRoles({}), []);

  if (!data) return null;
  return {
    roleOf,
    setRole,
    swapRoles,
    resetRoles,
    actsOf,
    extrasOf,
    setActExtras,
    catalog: data.catalog,
    actById,
    castById,
    peopleOn,
    suggestedScenarioId,
    chosenOn,
    setPicked,
    stateAt,
    linkedOn,
    quickActs,
    noteUsed,
    apply,
    unlink,
  };
}

export type PhotoIntensity = NonNullable<ReturnType<typeof usePhotoIntensity>>;

function overridesOf(data: PhotoIntensityData | undefined): Record<string, ActExtraOverride[]> {
  const out: Record<string, ActExtraOverride[]> = {};
  for (const leads of Object.values(data?.sessions ?? {})) {
    for (const l of leads) for (const a of l.acts) out[actKey(l.contributionId, a.actId)] = a.overrides;
  }
  return out;
}

function ticksOf(data: PhotoIntensityData | undefined): Set<string> {
  const out = new Set<string>();
  for (const leads of Object.values(data?.sessions ?? {})) {
    for (const l of leads) for (const a of l.acts) out.add(actKey(l.contributionId, a.actId));
  }
  return out;
}
