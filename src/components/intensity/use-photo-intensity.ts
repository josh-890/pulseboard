"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  setContributionActExtrasByActAction,
  setPhotoActStateAction,
  setSignOnPhotosAction,
  setSessionMenOnCameraAction,
  undoSetSignOnPhotosAction,
  undoSetPhotoActStateAction,
  unlinkActFromPhotosAction,
} from "@/lib/actions/intensity-actions";
import { imageShownIds } from "@/lib/image-shown";
import { presentationLabel, presentationPoints, type Presentation } from "@/lib/intensity-presentation";
import { markedPoints, menRelationPoints, overridesFor, SCENARIO_IDS, type ActExtraOverride } from "@/lib/intensity";
import {
  menOf as menOfChosen,
  distinctFinalStates,
  finalStatesOf,
  peakOf,
  type FinalState,
  type Participants,
  type Peak,
} from "@/lib/intensity-participants";
import type { GalleryItem } from "@/lib/types";
import type { GalleryCastMember } from "@/lib/types/gallery";
import { actKey, actletKey, signKey, type PhotoIntensityData, type PhotoLead, type PhotoSphereAct } from "./photo-intensity";

/** Who a photo shows, as far as intensity goes */
export type PeopleOnPhoto = {
  /** Its session — null when the gallery does not know it */
  sessionId: string | null;
  /** The leads it shows: an act can be recorded for them */
  leads: PhotoLead[];
  /** Others it shows (only appearing): they carry no intensity */
  others: { id: string; label: string }[];
};

/** One person's part of what the picker sets: the act and exactly these actlets of it */
/**
 * `men`: the men taking part by M-position (2026-12-03) — empty: all of the session's.
 * `exposure` / `details` (2026-12-04): the presentation — absent: left as it is; null: not said.
 */
export type StateEntry = { personId: string; actId: string; actletIds: string[]; men?: number[]; exposure?: number | null; details?: number | null };

// The intensity of the photos in hand (2026-11-28; rebuilt 2026-12-02 for
// rating from the photo — who, what, which direction): shown at once, saved
// behind — the server's copy wins whenever it changes (a save here, the panel,
// another tab).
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
  // The men named per photo act (2026-12-03): photo → `contributionId:actId` → M-positions
  const [evMen, setEvMen] = useState<Record<string, Record<string, number[]>>>(data?.evidenceMen ?? {});
  // Presentation per photo act (2026-12-04): photo → `contributionId:actId` → Exposure grade, Details size
  const [evShown, setEvShown] = useState<Record<string, Record<string, Presentation>>>(data?.evidenceShown ?? {});
  // An act's own departures from the session extras, by `contributionId:actId`
  const [overrides, setOverrides] = useState<Record<string, ActExtraOverride[]>>(() => overridesOf(data));
  // The participants last chosen — kept while paging, where they are on the photo (2026-12-02)
  const [chosen, setChosen] = useState<Participants>({ women: [], men: 0 });
  // Men on camera per session (2026-12-01), as said here since the data came
  const [menSaid, setMenSaid] = useState<Record<string, number | null>>({});
  /** The spheres values of photos the rating card just saved (2026-12-10) — shown at once; the page's next load wins */
  const [sphereLocal, setSphereLocal] = useState<Record<string, PhotoSphereAct[]>>({});
  // the templates a photo uses, as just saved in the description panel (2026-12-16) — before the page is read again
  const [templatesLocal, setTemplatesLocal] = useState<Record<string, { id: string; name: string }[]>>({});
  const [, startTransition] = useTransition();
  if (seen !== data) {
    setSeen(data);
    setTicks(ticksOf(data));
    setEvidence(data?.evidence ?? {});
    setOverrides(overridesOf(data));
    setActletTicks(actletTicksOf(data));
    setMarks(data?.marks ?? {});
    setSigns(data?.signs ?? {});
    setEvMen(data?.evidenceMen ?? {});
    setEvShown(data?.evidenceShown ?? {});
    setMenSaid({});
    setSphereLocal({});
  }

  const castById = useMemo(() => new Map(cast.map((c) => [c.id, c])), [cast]);
  const actById = useMemo(
    () =>
      new Map(
        (data?.catalog.scenarios ?? []).flatMap((s) => s.acts.map((a) => [a.id, { ...a, scenarioId: s.id, scenarioName: s.name }] as const)),
      ),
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
  const extraById = useMemo(() => new Map((data?.catalog.extras ?? []).map((x) => [x.id, x] as const)), [data]);
  /** Each lead by contribution, with its session */
  const leadByContribution = useMemo(() => {
    const out = new Map<string, PhotoLead & { sessionId: string }>();
    for (const [sessionId, leads] of Object.entries(data?.sessions ?? {})) for (const l of leads) out.set(l.contributionId, { ...l, sessionId });
    return out;
  }, [data]);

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

  /** Whether a lead of the session has a partner act marked with a man */
  const manTicked = useCallback(
    (sessionId: string): boolean => {
      const prefixes = (data?.sessions[sessionId] ?? []).map((l) => `${l.contributionId}:`);
      for (const k of actletTicks) {
        if (!prefixes.some((p) => k.startsWith(p))) continue;
        const x = actletById.get(k.slice(k.indexOf(":") + 1));
        if (x?.isPartner && x.name === "Man") return true;
      }
      return false;
    },
    [data, actletTicks, actletById],
  );

  /** Men on camera in a session (2026-12-01): as said — else one where an act with a man is marked, else none */
  const menOn = useCallback(
    (sessionId: string | null): { men: number; said: number | null } => {
      if (!sessionId) return { men: 0, said: null };
      const said = sessionId in menSaid ? menSaid[sessionId]! : (data?.men?.[sessionId] ?? null);
      return { men: said ?? (manTicked(sessionId) ? 1 : 0), said };
    },
    [menSaid, data, manTicked],
  );

  const setMen = useCallback(
    (sessionId: string, men: number | null) => {
      const before = menSaid;
      setMenSaid((prev) => ({ ...prev, [sessionId]: men }));
      startTransition(async () => {
        const r = await setSessionMenOnCameraAction(sessionId, men);
        if (!r.success) {
          toast.error(r.error ?? "Could not save");
          setMenSaid(before);
        }
      });
    },
    [menSaid],
  );

  /**
   * Who takes part on the photos in hand (2026-12-02): one woman on the photo
   * and no men in the session → her; else those last chosen, as far as they
   * are on it; else nobody — the picker asks.
   */
  const participantsOn = useCallback(
    (items: GalleryItem[]): Participants => {
      const first = items[0];
      if (!first) return { women: [], men: 0 };
      const on = peopleOn(first);
      const women = [...new Set(items.flatMap((i) => peopleOn(i).leads.map((l) => l.personId)))];
      const men = menOn(on.sessionId).men;
      const menAt = menOfChosen(chosen).filter((n) => n <= men);
      const kept = { women: chosen.women.filter((id) => women.includes(id)), men: menAt.length, menAt };
      if (kept.women.length > 0) return kept;
      if (women.length === 1) return men === 0 ? { women, men: 0 } : { ...kept, women };
      return { ...kept, women: [] };
    },
    [peopleOn, menOn, chosen],
  );

  /** The acts a photo is evidence for, with whose they are and the value they reach there */
  /**
   * The relation on a lead's act on a photo (2026-12-03): of the men in it (where
   * a man takes part — the act marked *Man* there, or men named) and of the women
   * doing the same act there with her (the Connections). The one with the most
   * points, named — "Twin with Jana", "Life partner · M1 the blond one"; none: null.
   */
  const relationOn = useCallback(
    (mediaId: string, contributionId: string, actId: string, markedActletIds: string[]): { points: number; label: string } | null => {
      const sessionId = leadByContribution.get(contributionId)?.sessionId;
      if (!sessionId) return null;
      const withMan = markedActletIds.some((id) => {
        const x = actletById.get(id);
        return x?.isPartner && x.name === "Man";
      });
      const said = sessionId in menSaid ? menSaid[sessionId]! : (data?.men?.[sessionId] ?? null);
      const named = evMen[mediaId]?.[actKey(contributionId, actId)];
      const found: { points: number; label: string }[] = [];
      if (withMan || named?.length) {
        const inIt = new Set(named?.length ? named : Array.from({ length: Math.max(said ?? 0, 0) }, (_, i) => i + 1));
        for (const m of data?.menInfo?.[sessionId] ?? []) {
          const x = m.relationExtraId ? extraById.get(m.relationExtraId) : undefined;
          if (inIt.has(m.position) && x) found.push({ points: x.points, label: `${x.name} · M${m.position}${m.note ? ` ${m.note}` : ""}` });
        }
      }
      const leads = data?.sessions[sessionId] ?? [];
      for (const r of leadByContribution.get(contributionId)?.related ?? []) {
        const other = leads.find((l) => l.personId === r.personId);
        const x = extraById.get(r.extraId);
        if (other && x && (evidence[mediaId] ?? []).includes(actKey(other.contributionId, actId))) {
          found.push({ points: x.points, label: `${r.role} with ${other.label.replace(/ \(.*\)$/, "")}` });
        }
      }
      return found.reduce<{ points: number; label: string } | null>((best, f) => (best === null || f.points > best.points ? f : best), null);
    },
    [leadByContribution, actletById, menSaid, data, evMen, extraById, evidence],
  );
  /** The presentation on a photo act (2026-12-04): as said there, and the points of its ladder's matrix */
  const shownOn = useCallback(
    (mediaId: string, contributionId: string, actId: string): Presentation | null => evShown[mediaId]?.[actKey(contributionId, actId)] ?? null,
    [evShown],
  );
  const presentationAt = useCallback(
    (mediaId: string, contributionId: string, actId: string) => {
      const p = shownOn(mediaId, contributionId, actId);
      return presentationPoints(actById.get(actId)?.presentation?.matrix, p?.exposure, p?.details);
    },
    [shownOn, actById],
  );
  const relationAt = useCallback(
    (mediaId: string, contributionId: string, actId: string, markedActletIds: string[]) => relationOn(mediaId, contributionId, actId, markedActletIds)?.points ?? 0,
    [relationOn],
  );

  const linkedOn = useCallback(
    (item: GalleryItem) => {
      const leads = new Map(peopleOn(item).leads.map((l) => [l.contributionId, l]));
      return (evidence[item.id] ?? []).flatMap((key) => {
        const [contributionId, actId] = key.split(":") as [string, string];
        const lead = leads.get(contributionId);
        const act = actById.get(actId);
        if (!lead || !act) return [];
        const actlets = (marks[item.id] ?? [])
          .filter((k) => k.startsWith(`${contributionId}:`))
          .map((k) => actletById.get(k.slice(contributionId.length + 1)))
          .filter((x) => x !== undefined && x.actId === actId)
          .map((x) => x!);
        // The signs marked on this photo for the lead lift every act of theirs here (2026-11-30)
        const lifted = (signs[item.id] ?? [])
          .filter((k) => k.startsWith(`${contributionId}:`))
          .reduce((sum, k) => sum + (signById.get(k.slice(contributionId.length + 1))?.points ?? 0), 0);
        // The relation on it (2026-12-03), named — the hover says where points come from
        const relation = relationOn(item.id, contributionId, actId, actlets.map((x) => x.id));
        // Its presentation (2026-12-04): "Emphasised · XL" and the matrix points
        const said = shownOn(item.id, contributionId, actId);
        const shown = { label: presentationLabel(said), points: presentationAt(item.id, contributionId, actId) };
        return [
          {
            key,
            lead,
            act,
            actlets,
            relation,
            shown,
            value:
              act.level +
              markedPoints(actlets.map((x) => x.id), (id) => actletById.get(id)?.points, (id) => !!actletById.get(id)?.isRegion) +
              lifted +
              (relation?.points ?? 0) +
              shown.points,
          },
        ];
      });
    },
    [evidence, marks, signs, signById, peopleOn, actById, actletById, relationOn, shownOn, presentationAt],
  );

  /** The links on photos as (photo, person, act, actlets) rows — for final states */
  const linksOn = useCallback(
    (mediaIds: string[]) =>
      mediaIds.flatMap((m) =>
        (evidence[m] ?? []).flatMap((key) => {
          const [contributionId, actId] = key.split(":") as [string, string];
          const lead = leadByContribution.get(contributionId);
          if (!lead) return [];
          const actletIds = (marks[m] ?? [])
            .filter((k) => k.startsWith(`${contributionId}:`))
            .map((k) => k.slice(contributionId.length + 1))
            .filter((id) => actletById.get(id)?.actId === actId);
          const shown = evShown[m]?.[key];
          return [{ mediaId: m, personId: lead.personId, actId, actletIds, exposure: shown?.exposure ?? null, details: shown?.details ?? null }];
        }),
      ),
    [evidence, marks, leadByContribution, actletById, evShown],
  );

  /** What stands on a photo: each act with everyone linked to it there and their actlets */
  const statesOn = useCallback((item: GalleryItem): FinalState[] => finalStatesOf(linksOn([item.id])).get(item.id) ?? [], [linksOn]);

  /** The final states set on photos in a session, each once — the picker's quick picks */
  const sessionStates = useCallback(
    (sessionId: string): FinalState[] => {
      const leads = new Set((data?.sessions[sessionId] ?? []).map((l) => l.contributionId));
      const photos = Object.entries(evidence)
        .filter(([, keys]) => keys.some((k) => leads.has(k.slice(0, k.indexOf(":")))))
        .map(([m]) => m);
      const byPhoto = finalStatesOf(linksOn(photos).filter((l) => (data?.sessions[sessionId] ?? []).some((x) => x.personId === l.personId)));
      return distinctFinalStates([...byPhoto.values()].flat());
    },
    [data, evidence, linksOn],
  );

  /** A lead's peak in their session and where it is (2026-12-02) */
  /**
   * A lead's peak and its photo. On a set (2026-12-02) only its photos count:
   * an act counts there when linked to one of them, or to no photo at all.
   */
  const peakFor = useCallback(
    (lead: PhotoLead, only?: { photos?: Set<string>; actId?: string }): Peak | null => {
      const prefix = `${lead.contributionId}:`;
      const strip = (keys: string[] | undefined) => (keys ?? []).filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length));
      const byPhoto = (src: Record<string, string[]>, inSet = true) =>
        Object.fromEntries(
          Object.entries(src)
            .filter(([m]) => !inSet || !only?.photos || only.photos.has(m))
            .map(([m, keys]) => [m, strip(keys)] as const)
            .filter(([, ids]) => ids.length > 0),
        );
      const everywhere = byPhoto(evidence, false);
      const here = byPhoto(evidence);
      const counts = (actId: string) => {
        if (!only?.photos) return true;
        const linked = Object.values(everywhere).some((ids) => ids.includes(actId));
        return !linked || Object.values(here).some((ids) => ids.includes(actId));
      };
      const acts = [...ticks]
        .filter((k) => k.startsWith(prefix))
        .map((k) => k.slice(prefix.length))
        .filter((actId) => !only?.actId || actId === only.actId)
        .filter(counts)
        .map((actId) => ({
          actId,
          overrides: overrides[actKey(lead.contributionId, actId)] ?? [],
          actletIds: [...actletTicks].filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length)).filter((id) => actletById.get(id)?.actId === actId),
        }));
      return peakOf(
        { acts, evidence: here, marks: byPhoto(marks), signs: byPhoto(signs), extraIds: lead.extraIds },
        (id) => actById.get(id),
        (id) => actletById.get(id),
        (id) => signById.get(id)?.points ?? 0,
        extraById,
        data?.catalog.max ?? 10,
        (mediaId, actId, marked) => relationAt(mediaId, lead.contributionId, actId, marked),
        (mediaId, actId) => presentationAt(mediaId, lead.contributionId, actId),
      );
    },
    [ticks, actletTicks, overrides, evidence, marks, signs, actById, actletById, signById, extraById, data, relationAt, presentationAt],
  );

  const restore = useCallback(() => {
    setTicks(ticksOf(data));
    setEvidence(data?.evidence ?? {});
    setActletTicks(actletTicksOf(data));
    setMarks(data?.marks ?? {});
    setSigns(data?.signs ?? {});
    setEvMen(data?.evidenceMen ?? {});
    setEvShown(data?.evidenceShown ?? {});
  }, [data]);

  /**
   * Sets what the picker says (2026-12-02): for each entry the act ticked and
   * the photos linked where missing, and exactly its actlets marked — wherever
   * the person is a lead on the photo. Shown at once, saved behind, with Undo.
   */
  const commit = useCallback(
    (items: GalleryItem[], entries: StateEntry[], label: string, then?: () => void) => {
      const pairs = entries.flatMap((e) =>
        items.flatMap((item) => peopleOn(item).leads.filter((l) => l.personId === e.personId).map((lead) => ({ e, item, lead }))),
      );
      if (pairs.length === 0) return;
      setTicks((prev) => new Set([...prev, ...pairs.map((p) => actKey(p.lead.contributionId, p.e.actId))]));
      setActletTicks((prev) => new Set([...prev, ...pairs.flatMap((p) => p.e.actletIds.map((id) => actletKey(p.lead.contributionId, id)))]));
      setEvidence((prev) => {
        const next = { ...prev };
        for (const p of pairs) {
          const key = actKey(p.lead.contributionId, p.e.actId);
          if (!(next[p.item.id] ?? []).includes(key)) next[p.item.id] = [...(next[p.item.id] ?? []), key];
        }
        return next;
      });
      setEvMen((prev) => {
        const next = { ...prev };
        for (const p of pairs) {
          const row = { ...(next[p.item.id] ?? {}) };
          const key = actKey(p.lead.contributionId, p.e.actId);
          if (p.e.men?.length) row[key] = p.e.men;
          else delete row[key];
          next[p.item.id] = row;
        }
        return next;
      });
      setEvShown((prev) => {
        const next = { ...prev };
        for (const p of pairs) {
          if (p.e.exposure === undefined && p.e.details === undefined) continue;
          const row = { ...(next[p.item.id] ?? {}) };
          const key = actKey(p.lead.contributionId, p.e.actId);
          const was = row[key];
          row[key] = {
            exposure: p.e.exposure === undefined ? (was?.exposure ?? null) : p.e.exposure,
            details: p.e.details === undefined ? (was?.details ?? null) : p.e.details,
          };
          next[p.item.id] = row;
        }
        return next;
      });
      setMarks((prev) => {
        const next = { ...prev };
        for (const p of pairs) {
          const c = p.lead.contributionId;
          const kept = (next[p.item.id] ?? []).filter((k) => !(k.startsWith(`${c}:`) && actletById.get(k.slice(c.length + 1))?.actId === p.e.actId));
          next[p.item.id] = [...kept, ...p.e.actletIds.map((id) => actletKey(c, id))];
        }
        return next;
      });
      startTransition(async () => {
        const result = await setPhotoActStateAction(entries, [...new Set(items.map((i) => i.id))]);
        if (!result.success || !result.undo) {
          toast.error(result.error ?? "Could not save");
          restore();
          return;
        }
        const undo = result.undo;
        // What needs the act in place first (the signs) follows once it is saved
        then?.();
        const photos = items.length === 1 ? "this photo" : `${items.length} photos`;
        toast(`${label} — ${photos}`, {
          action: {
            label: "Undo",
            onClick: () =>
              startTransition(async () => {
                const r = await undoSetPhotoActStateAction(undo);
                if (!r.success) toast.error(r.error ?? "Could not undo");
              }),
          },
        });
      });
    },
    [peopleOn, actletById, restore],
  );

  /** Takes the photos back as evidence for the act — the tick stays; their marks for it go too */
  const unlink = useCallback(
    (items: GalleryItem[], personIds: string[], actId: string) => {
      const pairs = items.flatMap((item) => peopleOn(item).leads.filter((l) => personIds.includes(l.personId)).map((lead) => ({ item, lead })));
      if (pairs.length === 0) return;
      setEvidence((prev) => {
        const next = { ...prev };
        for (const p of pairs) next[p.item.id] = (next[p.item.id] ?? []).filter((k) => k !== actKey(p.lead.contributionId, actId));
        return next;
      });
      setMarks((prev) => {
        const next = { ...prev };
        for (const p of pairs) {
          const c = p.lead.contributionId;
          next[p.item.id] = (next[p.item.id] ?? []).filter((k) => !(k.startsWith(`${c}:`) && actletById.get(k.slice(c.length + 1))?.actId === actId));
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
    [peopleOn, restore, actletById],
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
   * Marks a sign on photos for people, or takes it off. Placing it needs an act
   * there — `force` places it where the picker is setting one in the same go.
   * Another sign of its group on the photo is replaced. Saved behind; when
   * placing it takes a retired session extra off, Undo is offered.
   */
  const setSign = useCallback(
    (items: GalleryItem[], personIds: string[], signId: string, on: boolean, force = false) => {
      const sign = signById.get(signId);
      if (!sign) return;
      const kin = new Set([...signById.values()].filter((x) => (sign.groupId ? x.groupId === sign.groupId : x.id === signId)).map((x) => x.id));
      const pairs = items
        .flatMap((item) => peopleOn(item).leads.filter((l) => personIds.includes(l.personId)).map((lead) => ({ item, lead })))
        .filter((p) => !on || force || hasActOn(p.item, p.lead.contributionId));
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
    [signById, peopleOn, hasActOn, data],
  );

  /** The acts ticked for a lead, highest first — what the viewer's info panel lists */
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

  /** The photos a lead's act is linked to, as they stand here */
  const photosOf = useCallback(
    (contributionId: string, actId: string) => {
      const key = actKey(contributionId, actId);
      return Object.entries(evidence)
        .filter(([, keys]) => keys.includes(key))
        .map(([m]) => m);
    },
    [evidence],
  );

  if (!data) return null;
  // The spheres model (S5b): the photo acts' cached values, when the page sent them
  const sphereData = data.spheres && { ...data.spheres, ...sphereLocal };
  const sphereOn = (item: GalleryItem) =>
    (sphereData?.[item.id] ?? []).flatMap((x) => {
      const lead = leadByContribution.get(x.contributionId);
      return lead ? [{ lead, value: x.value, act: x.act }] : [];
    });
  const spherePeakFor = (lead: PhotoLead, photos?: Set<string>): Peak | null => {
    let best: Peak | null = null;
    for (const [mediaId, list] of Object.entries(sphereData ?? {})) {
      if (photos && !photos.has(mediaId)) continue;
      for (const x of list) if (x.contributionId === lead.contributionId && (!best || x.value > best.value)) best = { value: x.value, actId: x.act, mediaId };
    }
    for (const x of data.spheresNoPhoto?.[lead.contributionId] ?? []) if (!best || x.value > best.value) best = { value: x.value, actId: x.act, mediaId: null };
    return best;
  };
  return {
    catalog: data.catalog,
    /** The spheres model (S5b): whether the page sent the photo acts' values */
    spheres: sphereData !== undefined,
    /** Each woman's photo acts on a photo with her cached value (spheres model; [] otherwise) */
    sphereOn,
    /** The templates a photo uses (description model, 2026-12-16) — the tile's 🔗 */
    templatesOn: (item: GalleryItem) => templatesLocal[item.id] ?? data.templates?.[item.id] ?? [],
    /** The description panel's saved templates of a photo, shown at once on its tile */
    setTemplates: (mediaId: string, list: { id: string; name: string }[]) => setTemplatesLocal((prev) => (JSON.stringify(prev[mediaId] ?? null) === JSON.stringify(list) ? prev : { ...prev, [mediaId]: list })),
    /** The rating card's saved acts of a photo, shown at once on its pill, crowns and peaks (2026-12-10) */
    setSphereActs: (mediaId: string, acts: PhotoSphereAct[]) => setSphereLocal((prev) => (JSON.stringify(prev[mediaId] ?? null) === JSON.stringify(acts) ? prev : { ...prev, [mediaId]: acts })),
    /** A woman's peak from her photo acts — on a set only its photos (photo-less acts count everywhere) */
    spherePeakFor,
    /** A lead's presentation on a photo act (2026-12-04): Exposure grade and Details size as said there */
    shownOn,
    /** Each man of a session told apart (2026-12-03): note and relation by M-position */
    menInfoOf: (sessionId: string | null) => (sessionId ? (data.menInfo?.[sessionId] ?? []) : []),
    /** The relation on a lead's act on a photo, named (2026-12-03) — the marks there looked up */
    relationFor: (mediaId: string, contributionId: string, actId: string) =>
      relationOn(
        mediaId,
        contributionId,
        actId,
        (marks[mediaId] ?? []).filter((k) => k.startsWith(`${contributionId}:`)).map((k) => k.slice(contributionId.length + 1)),
      ),
    /** What the chosen men's relation adds on a photo of the session (2026-12-03) — the card's preview */
    menRelation: (sessionId: string | null, named: number[]) => {
      if (!sessionId || named.length === 0) return 0;
      return menRelationPoints(true, named, data.menInfo?.[sessionId] ?? [], named.length, (id) => extraById.get(id)?.points);
    },
    /** A lead by its contribution */
    leadOf: (contributionId: string) => leadByContribution.get(contributionId) ?? null,
    photosOf,
    actById,
    actletById,
    signById,
    castById,
    peopleOn,
    menOn,
    setMen,
    participantsOn,
    setParticipants: setChosen,
    linkedOn,
    statesOn,
    sessionStates,
    peakFor,
    commit,
    unlink,
    signsOn,
    hasActOn,
    setSign,
    actsOf,
    extrasOf,
    setActExtras,
    /** The columns by id — Partner, Group and Control & Dignity named for the picker */
    scenarioIds: SCENARIO_IDS,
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
