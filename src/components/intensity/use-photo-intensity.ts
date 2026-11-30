"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  applyActletToPhotosAction,
  applyActToPhotosAction,
  setContributionActExtrasByActAction,
  setSignOnPhotosAction,
  setSessionMenOnCameraAction,
  undoSetSignOnPhotosAction,
  undoApplyActletToPhotosAction,
  undoApplyActToPhotosAction,
  unlinkActFromPhotosAction,
  unmarkActletFromPhotosAction,
} from "@/lib/actions/intensity-actions";
import { imageShownIds } from "@/lib/image-shown";
import { overridesFor, partnerOfCast, SCENARIO_IDS, suggestScenarioIds, type ActExtraOverride } from "@/lib/intensity";
import type { GalleryItem } from "@/lib/types";
import type { GalleryCastMember } from "@/lib/types/gallery";
import { actKey, actletKey, quickActsOf, signKey, type PhotoIntensityData, type PhotoLead } from "./photo-intensity";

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
  // Actlets (2026-11-29): ticked per lead (`contributionId:actletId`), marked per photo
  const [actletTicks, setActletTicks] = useState<Set<string>>(() => actletTicksOf(data));
  const [marks, setMarks] = useState<Record<string, string[]>>(data?.marks ?? {});
  // Signs (2026-11-30): per photo, `contributionId:signId`
  const [signs, setSigns] = useState<Record<string, string[]>>(data?.signs ?? {});
  // An act's own departures from the session extras, by `contributionId:actId`
  const [overrides, setOverrides] = useState<Record<string, ActExtraOverride[]>>(() => overridesOf(data));
  // The people last picked — kept while paging, where they are on the photo
  const [picked, setPicked] = useState<string[]>([]);
  // Each person's side for giving/receiving acts — kept while paging, like the people
  const [roles, setRoles] = useState<Record<string, ActRole>>({});
  // Whom each person does it with (2026-12-01): a partner actlet's name (Woman / Man), kept while paging
  const [partners, setPartners] = useState<Record<string, string>>({});
  // Men on camera per session (2026-12-01), as said here since the data came
  const [menSaid, setMenSaid] = useState<Record<string, number | null>>({});
  // The acts linked or armed here, most recent first — the quick picks lead with them
  const [recent, setRecent] = useState<string[]>([]);
  const [, startTransition] = useTransition();
  if (seen !== data) {
    setSeen(data);
    setTicks(ticksOf(data));
    setEvidence(data?.evidence ?? {});
    setOverrides(overridesOf(data));
    setActletTicks(actletTicksOf(data));
    setMarks(data?.marks ?? {});
    setSigns(data?.signs ?? {});
    setMenSaid({});
  }

  const castById = useMemo(() => new Map(cast.map((c) => [c.id, c])), [cast]);
  const actById = useMemo(
    () => new Map((data?.catalog.scenarios ?? []).flatMap((s) => s.acts.map((a) => [a.id, { ...a, scenarioId: s.id, scenarioName: s.name }] as const))),
    [data],
  );
  const actletById = useMemo(
    () =>
      new Map(
        (data?.catalog.scenarios ?? []).flatMap((s) => s.acts.flatMap((a) => (a.actlets ?? []).map((x) => [x.id, { ...x, actId: a.id }] as const))),
      ),
    [data],
  );

  const signById = useMemo(() => new Map((data?.catalog.signs ?? []).map((x) => [x.id, x] as const)), [data]);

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

  /** Whether a lead of the session has an act ticked that needs a man: one without a partner group in Partner, or marked Man */
  const manTicked = useCallback(
    (sessionId: string): boolean => {
      const leads = data?.sessions[sessionId] ?? [];
      const prefixes = leads.map((l) => `${l.contributionId}:`);
      for (const k of ticks) {
        if (!prefixes.some((p) => k.startsWith(p))) continue;
        const act = actById.get(k.slice(k.indexOf(":") + 1));
        if (act?.scenarioId === SCENARIO_IDS.partner && !(act.actlets ?? []).some((x) => x.isPartner)) return true;
      }
      for (const k of actletTicks) {
        if (!prefixes.some((p) => k.startsWith(p))) continue;
        const x = actletById.get(k.slice(k.indexOf(":") + 1));
        if (x?.isPartner && x.name === "Man") return true;
      }
      return false;
    },
    [data, ticks, actletTicks, actById, actletById],
  );

  /** Men on camera in a session (2026-12-01): as said — else one where an act with a man is ticked, else none */
  const menOn = useCallback(
    (sessionId: string | null): { men: number; said: number | null } => {
      if (!sessionId) return { men: 0, said: null };
      const said = sessionId in menSaid ? menSaid[sessionId]! : (data?.men?.[sessionId] ?? null);
      return { men: said ?? (manTicked(sessionId) ? 1 : 0), said };
    },
    [menSaid, data, manTicked],
  );

  const setMen = useCallback((sessionId: string, men: number | null) => {
    const before = menSaid;
    setMenSaid((prev) => ({ ...prev, [sessionId]: men }));
    startTransition(async () => {
      const r = await setSessionMenOnCameraAction(sessionId, men);
      if (!r.success) {
        toast.error(r.error ?? "Could not save");
        setMenSaid(before);
      }
    });
  }, [menSaid]);

  /**
   * Whom a partner act on this photo is with (2026-12-01): only women on it and
   * no men in the session → Woman; men and no other woman → Man; both → choose
   */
  const partnerModeOn = useCallback(
    (item: GalleryItem): "Woman" | "Man" | "choose" => {
      const on = peopleOn(item);
      const women = [...on.leads.map((l) => l.sexAtBirth), ...on.others.map((o) => castById.get(o.id)?.sexAtBirth ?? null)].filter((x) => x !== "male").length;
      return partnerOfCast(Math.max(0, women - 1), menOn(on.sessionId).men);
    },
    [peopleOn, castById, menOn],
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
        menOn(on.sessionId).men,
      );
      return ids.find((id) => data?.catalog.scenarios.some((s) => s.id === id)) ?? null;
    },
    [peopleOn, castById, data, menOn],
  );

  /**
   * The columns to offer for a photo, the first to open (2026-11-30): who is on
   * it, and the partner columns already ticked in its session. Men are not
   * recorded, so a photo with a man looks like Solo — once an act with him is
   * ticked in the session (G-B, Group), those columns are offered first there.
   */
  const suggestedScenarioIds = useCallback(
    (item: GalleryItem, forPersonId?: string): string[] => {
      const fromCast = suggestedScenarioId(item, forPersonId);
      const on = peopleOn(item);
      const prefixes = on.leads.map((l) => `${l.contributionId}:`);
      const ticked = new Set(
        [...ticks]
          .filter((k) => prefixes.some((p) => k.startsWith(p)))
          .map((k) => actById.get(k.slice(k.indexOf(":") + 1))?.scenarioId)
          .filter((id): id is string => !!id && id !== SCENARIO_IDS.solo),
      );
      const partner = [SCENARIO_IDS.partner, SCENARIO_IDS.group].filter((id) => ticked.has(id));
      const ordered = fromCast === SCENARIO_IDS.solo || fromCast === null ? [...partner, ...(fromCast ? [fromCast] : [])] : [fromCast, ...partner];
      return [...new Set(ordered)].filter((id) => data?.catalog.scenarios.some((s) => s.id === id));
    },
    [suggestedScenarioId, peopleOn, ticks, actById, data],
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
        if (!lead || !act) return [];
        // The actlets marked on this photo for this lead's act, and the value they lift it to
        const actlets = (marks[item.id] ?? [])
          .filter((k) => k.startsWith(`${contributionId}:`))
          .map((k) => actletById.get(k.slice(contributionId.length + 1)))
          .filter((x) => x !== undefined && x.actId === actId)
          .map((x) => x!);
        // The signs marked on this photo for the lead lift every act of theirs here (2026-11-30)
        const lifted = (signs[item.id] ?? [])
          .filter((k) => k.startsWith(`${contributionId}:`))
          .reduce((sum, k) => sum + (signById.get(k.slice(contributionId.length + 1))?.points ?? 0), 0);
        return [{ key, lead, act, actlets, value: act.level + actlets.reduce((sum, x) => sum + x.points, 0) + lifted }];
      });
    },
    [evidence, marks, signs, signById, peopleOn, actById, actletById],
  );

  /** The actlets of an act in the catalog, in order */
  const actletsOf = useCallback((actId: string) => [...actletById.values()].filter((x) => x.actId === actId), [actletById]);

  /** Whether the chosen people have the actlet ticked, and the photos marked with it */
  const actletStateAt = useCallback(
    (items: GalleryItem[], personIds: string[], actletId: string): { ticked: ActState; marked: ActState } => {
      const pairs = leadsOf(items, personIds);
      if (pairs.length === 0) return { ticked: "none", marked: "none" };
      const of = (n: number, all: number): ActState => (n === 0 ? "none" : n === all ? "all" : "some");
      const tickKeys = [...new Set(pairs.map((p) => actletKey(p.lead.contributionId, actletId)))];
      return {
        ticked: of(tickKeys.filter((k) => actletTicks.has(k)).length, tickKeys.length),
        marked: of(pairs.filter((p) => marks[p.item.id]?.includes(actletKey(p.lead.contributionId, actletId))).length, pairs.length),
      };
    },
    [leadsOf, actletTicks, marks],
  );

  /** Photos linked per act of a lead (`contributionId:actId` → count), and marked per actlet (`contributionId:actletId`) */
  const linkedCount = useMemo(() => {
    const out = new Map<string, number>();
    for (const keys of Object.values(evidence)) for (const k of keys) out.set(k, (out.get(k) ?? 0) + 1);
    for (const keys of Object.values(marks)) for (const k of keys) out.set(k, (out.get(k) ?? 0) + 1);
    return out;
  }, [evidence, marks]);

  /** The acts already ticked for these people where the photos are — offered as quick picks */
  const quickActs = useCallback(
    (items: GalleryItem[], personIds: string[]) => {
      const leads = leadsOf(items, personIds).map((p) => p.lead);
      const unique = [...new Map(leads.map((l) => [l.contributionId, l])).values()];
      return quickActsOf(unique, ticks, linkedCount, actById, recent, { ticks: actletTicks, byId: actletById });
    },
    [leadsOf, ticks, linkedCount, actById, recent, actletTicks, actletById],
  );

  /** An act was used (linked or armed): it leads the quick picks */
  const noteUsed = useCallback((actIds: string[]) => setRecent((prev) => [...actIds, ...prev.filter((id) => !actIds.includes(id))].slice(0, 20)), []);

  const restore = useCallback(() => {
    setTicks(ticksOf(data));
    setEvidence(data?.evidence ?? {});
    setActletTicks(actletTicksOf(data));
    setMarks(data?.marks ?? {});
    setSigns(data?.signs ?? {});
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
      // The photo's actlet marks for the act go with it (cascade on the server)
      const ofAct = [...actletById.values()].filter((x) => x.actId === actId).map((x) => x.id);
      if (ofAct.length) {
        setMarks((prev) => {
          const next = { ...prev };
          for (const p of pairs) {
            const gone = new Set(ofAct.map((id) => actletKey(p.lead.contributionId, id)));
            next[p.item.id] = (next[p.item.id] ?? []).filter((k) => !gone.has(k));
          }
          return next;
        });
      }
      startTransition(async () => {
        const result = await unlinkActFromPhotosAction(personIds, actId, [...new Set(items.map((i) => i.id))]);
        if (!result.success) {
          toast.error(result.error ?? "Could not save");
          restore();
        }
      });
    },
    [leadsOf, restore, actletById],
  );

  /**
   * An actlet seen on the photos (2026-11-29): its act ticked and linked where
   * missing, the actlet ticked and marked — replacing another of its group on
   * the same photo. Shown at once, saved behind, with Undo.
   */
  const applyActlet = useCallback(
    (items: GalleryItem[], personIds: string[], actletId: string) => {
      const actlet = actletById.get(actletId);
      const act = actlet && actById.get(actlet.actId);
      const pairs = leadsOf(items, personIds);
      if (!actlet || !act || pairs.length === 0) return;
      noteUsed([actletId]);
      setTicks((prev) => new Set([...prev, ...pairs.map((p) => actKey(p.lead.contributionId, actlet.actId))]));
      setEvidence((prev) => {
        const next = { ...prev };
        for (const p of pairs) {
          const key = actKey(p.lead.contributionId, actlet.actId);
          if (!(next[p.item.id] ?? []).includes(key)) next[p.item.id] = [...(next[p.item.id] ?? []), key];
        }
        return next;
      });
      setActletTicks((prev) => new Set([...prev, ...pairs.map((p) => actletKey(p.lead.contributionId, actletId))]));
      // A side group allows both on one photo — the picker switches sides itself
      const groupMates = actlet.groupId && !actlet.isSide ? [...actletById.values()].filter((x) => x.groupId === actlet.groupId && x.id !== actletId).map((x) => x.id) : [];
      setMarks((prev) => {
        const next = { ...prev };
        for (const p of pairs) {
          const c = p.lead.contributionId;
          const mates = new Set(groupMates.map((id) => actletKey(c, id)));
          const kept = (next[p.item.id] ?? []).filter((k) => !mates.has(k));
          const key = actletKey(c, actletId);
          next[p.item.id] = kept.includes(key) ? kept : [...kept, key];
        }
        return next;
      });
      const who = [...new Set(pairs.map((p) => p.lead.label))];
      startTransition(async () => {
        const result = await applyActletToPhotosAction(personIds, actletId, [...new Set(items.map((i) => i.id))]);
        if (!result.success || !result.undo) {
          toast.error(result.error ?? "Could not save");
          restore();
          return;
        }
        const undo = result.undo;
        const photos = items.length === 1 ? "this photo" : `${items.length} photos`;
        toast(`${act.name} · ${actlet.name} — ${who.join(", ")}: ${photos}`, {
          action: {
            label: "Undo",
            onClick: () =>
              startTransition(async () => {
                const r = await undoApplyActletToPhotosAction(undo);
                if (!r.success) toast.error(r.error ?? "Could not undo");
              }),
          },
        });
      });
    },
    [actletById, actById, leadsOf, noteUsed, restore],
  );

  /** Takes the actlet's mark off the photos — they stay evidence for the act, the tick stays */
  const unmarkActlet = useCallback(
    (items: GalleryItem[], personIds: string[], actletId: string) => {
      const pairs = leadsOf(items, personIds);
      if (pairs.length === 0) return;
      setMarks((prev) => {
        const next = { ...prev };
        for (const p of pairs) next[p.item.id] = (next[p.item.id] ?? []).filter((k) => k !== actletKey(p.lead.contributionId, actletId));
        return next;
      });
      startTransition(async () => {
        const result = await unmarkActletFromPhotosAction(personIds, actletId, [...new Set(items.map((i) => i.id))]);
        if (!result.success) {
          toast.error(result.error ?? "Could not save");
          restore();
        }
      });
    },
    [leadsOf, restore],
  );

  /** The signs marked on a photo for a lead (2026-11-30) */
  const signsOn = useCallback(
    (item: GalleryItem, contributionId: string) =>
      (signs[item.id] ?? [])
        .filter((k) => k.startsWith(`${contributionId}:`))
        .map((k) => signById.get(k.slice(contributionId.length + 1)))
        .filter((x) => x !== undefined),
    [signs, signById],
  );

  /** Whether a lead has an act on the photo — a sign needs one to count */
  const hasActOn = useCallback(
    (item: GalleryItem, contributionId: string) => (evidence[item.id] ?? []).some((k) => k.startsWith(`${contributionId}:`)),
    [evidence],
  );

  /**
   * Marks a sign on photos for people, or takes it off — only where they have
   * an act there; another sign of its group on the photo is replaced. Saved
   * behind; when placing it takes a retired session extra off, Undo is offered.
   */
  const setSign = useCallback(
    (items: GalleryItem[], personIds: string[], signId: string, on: boolean) => {
      const sign = signById.get(signId);
      if (!sign) return;
      const kin = new Set([...signById.values()].filter((x) => (sign.groupId ? x.groupId === sign.groupId : x.id === signId)).map((x) => x.id));
      const pairs = leadsOf(items, personIds).filter((p) => !on || hasActOn(p.item, p.lead.contributionId));
      if (pairs.length === 0) {
        if (on) toast.info("Rate an act on the photo first — a sign lifts the acts on it");
        return;
      }
      setSigns((prev) => {
        const next = { ...prev };
        for (const p of pairs) {
          const prefix = `${p.lead.contributionId}:`;
          const others = (next[p.item.id] ?? []).filter((k) => !(k.startsWith(prefix) && kin.has(k.slice(prefix.length))));
          next[p.item.id] = on ? [...others, signKey(p.lead.contributionId, signId)] : (next[p.item.id] ?? []).filter((k) => k !== signKey(p.lead.contributionId, signId));
        }
        return next;
      });
      startTransition(async () => {
        const result = await setSignOnPhotosAction(personIds, signId, [...new Set(pairs.map((p) => p.item.id))], on);
        if (!result.success) {
          toast.error(result.error ?? "Could not save");
          setSigns(data?.signs ?? {});
          return;
        }
        const undo = result.undo;
        if (on && undo && undo.extras.length > 0) {
          toast.success(`${sign.name} placed — the session extra it replaces came off`, {
            action: { label: "Undo", onClick: () => void undoSetSignOnPhotosAction(undo).then(() => setSigns(data?.signs ?? {})) },
          });
        }
      });
    },
    [signById, leadsOf, hasActOn, data],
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
  /** The partner actlet's name chosen for a person — null: the group's first (Woman) */
  const partnerOf = useCallback((personId: string): string | null => partners[personId] ?? null, [partners]);
  const setPartner = useCallback((personId: string, name: string) => setPartners((prev) => ({ ...prev, [personId]: name })), []);

  if (!data) return null;
  return {
    roleOf,
    setRole,
    swapRoles,
    resetRoles,
    partnerOf,
    setPartner,
    menOn,
    setMen,
    partnerModeOn,
    actsOf,
    extrasOf,
    setActExtras,
    catalog: data.catalog,
    actById,
    castById,
    peopleOn,
    suggestedScenarioId,
    suggestedScenarioIds,
    chosenOn,
    setPicked,
    stateAt,
    linkedOn,
    actletById,
    actletsOf,
    actletStateAt,
    applyActlet,
    unmarkActlet,
    signsOn,
    hasActOn,
    setSign,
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

function actletTicksOf(data: PhotoIntensityData | undefined): Set<string> {
  const out = new Set<string>();
  for (const leads of Object.values(data?.sessions ?? {})) {
    for (const l of leads) for (const a of l.acts) for (const id of a.actletIds) out.add(actletKey(l.contributionId, id));
  }
  return out;
}
