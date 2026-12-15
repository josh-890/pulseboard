"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import { ChevronRight, Crosshair, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { IntensityExtrasPicker } from "@/components/intensity/intensity-extras-picker";
import { IntensityHoverText } from "@/components/intensity/intensity-hover-text";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { MenOnCameraField } from "@/components/intensity/men-on-camera-field";
import { PhotoActPicker } from "@/components/intensity/photo-act-picker";
import { useRating } from "@/components/intensity/rating-context";
import {
  restoreContributionActsAction,
  setContributionActActletAction,
  setContributionActExtrasAction,
  setContributionActNoteAction,
  setContributionsActAction,
  setContributionsExtrasAction,
  setSessionMenOnCameraAction,
  setSessionManAction,
  setStandingExtraOffAction,
} from "@/lib/actions/intensity-actions";
import { applySharedExtras, countsIn, formatIntensity, formatPoints, overridesFor } from "@/lib/intensity";
import type { SessionIntensity } from "@/lib/services/intensity-service";
import type { GalleryItem, SimpleActionResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { IntensityActCheck } from "./intensity-act-check";
import { SpherePanelLower } from "./sphere-panel-lower";
import { SpherePeakStrip } from "./sphere-peak-strip";
import { useSessionSphereActs } from "./use-session-sphere-acts";
import { useIntensityPanel } from "./intensity-panel-provider";
import { initialPanelState, personView, reducePanel, type PanelChange, type RestoreItem } from "./panel-state";
import type { SessionIntensityCatalog } from "./types";

export type SessionIntensityPanelProps = {
  sessionId: string;
  contributions: SessionIntensity;
  catalog: SessionIntensityCatalog;
};

const thumbOf = (it: GalleryItem) => it.urls.gallery_512 ?? it.urls.original;

// The intensity panel beside the gallery (ADR-0036; rebuilt 2026-12-02 photo
// first — grilling round 3, U2). Two zones:
//  · on top, each person's peak — value, act, the photo it is on (a click
//    selects it in the gallery; "no photo" when the act has none) — the men on
//    camera and the session's extras, folded;
//  · below, the picker for the photos selected in the gallery — the same as the
//    viewer's (A) — or, with nothing selected, the chosen person's acts: their
//    photos, note, own extras, actlets; unticking one here.
export function SessionIntensityPanel({ sessionId, contributions, catalog }: SessionIntensityPanelProps) {
  const { setOpen } = useIntensityPanel();
  const router = useRouter();
  const rating = useRating();
  // The spheres model (ADR-0036 round 6, S5b): peaks and the lower zone come from the photo acts
  const spheres = catalog.model === "spheres" || catalog.model === "description";
  const sphereActs = useSessionSphereActs(sessionId, spheres);
  const [state, apply] = useOptimistic(initialPanelState(contributions), reducePanel);
  // Men on camera (2026-12-01): the session's, follows the server's copy
  const said = contributions[0]?.menOnCamera ?? null;
  const [men, setMen] = useState(said);
  const [seenMen, setSeenMen] = useState(said);
  if (said !== seenMen) {
    setSeenMen(said);
    setMen(said);
  }
  // Each man told apart (2026-12-03): note and relation — follows the server's copy
  const saidMen = contributions[0]?.men;
  const [menInfo, setMenInfo] = useState(saidMen ?? []);
  const [seenMenInfo, setSeenMenInfo] = useState(saidMen);
  if (saidMen !== seenMenInfo) {
    setSeenMenInfo(saidMen);
    setMenInfo(saidMen ?? []);
  }
  const relationGroup = catalog.groups.find((g) => g.name === "Relation");
  // Public is the Szene / session frame now (S5 clean-up, 2026-12-15) — not a woman's extra; an old one stays to be taken off
  const publicGroup = catalog.groups.find((g) => g.name === "Public");
  const relations = relationGroup ? catalog.extras.filter((e) => e.groupId === relationGroup.id) : [];
  const [, startTransition] = useTransition();
  const [selected, setSelected] = useState<string[]>(() => (contributions[0] ? [contributions[0].id] : []));
  const [extrasOpen, setExtrasOpen] = useState(false);

  const acts = useMemo(
    () => new Map(catalog.scenarios.flatMap((s) => s.acts.map((a) => [a.id, { level: a.level, name: a.name, scenarioId: s.id, scenario: s.name }] as const))),
    [catalog.scenarios],
  );
  const groupOf = useMemo(() => {
    const m = new Map(catalog.extras.map((e) => [e.id, e.groupId]));
    return (id: string) => m.get(id) ?? null;
  }, [catalog.extras]);

  const people = contributions.map((c) => ({ ...c, label: `${c.person.name} (${c.person.icgId})` }));
  const views = new Map(people.map((c) => [c.id, personView(state[c.id]!, catalog, acts)]));
  const chosen = people.filter((c) => selected.includes(c.id));
  const single = chosen.length === 1 ? chosen[0]! : null;

  if (people.length === 0) {
    return (
      <PanelFrame onClose={() => setOpen(false)}>
        <p className="text-sm text-muted-foreground">No one on camera in this session yet — add a contributor first.</p>
      </PanelFrame>
    );
  }

  function send(change: PanelChange, call: () => Promise<SimpleActionResult>, after?: () => void) {
    startTransition(async () => {
      apply(change);
      const result = await call();
      if (!result.success) toast.error(result.error ?? "Could not save");
      else after?.();
    });
  }

  // ── The people: a click chooses one, ⇧ / Ctrl adds ──
  function pick(id: string, e: React.MouseEvent) {
    if (e.shiftKey || e.ctrlKey || e.metaKey) setSelected((prev) => (prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]));
    else setSelected([id]);
  }

  // ── Extras for the chosen ──
  const extraSets = chosen.map((c) => state[c.id]!.extraIds);
  const common = catalog.extras.map((e) => e.id).filter((id) => extraSets.every((s) => s.includes(id)));
  const mixed = catalog.extras.map((e) => e.id).filter((id) => !common.includes(id) && extraSets.some((s) => s.includes(id)));
  function changeExtras(next: string[]) {
    const entries = chosen.map((c) => ({ contributionId: c.id, extraIds: applySharedExtras(state[c.id]!.extraIds, common, next, groupOf) }));
    send({ kind: "extras", entries }, () => setContributionsExtrasAction(entries));
  }
  const extrasSummary = common.map((id) => catalog.extras.find((e) => e.id === id)?.name).filter(Boolean);

  // ── Unticking an act drops its note, own extras and photos — offered back ──
  function untick(c: (typeof people)[number], actId: string) {
    const a = state[c.id]!.acts.find((x) => x.actId === actId);
    const lost: RestoreItem[] =
      a && (a.notes || a.overrides.length > 0 || a.mediaIds.length > 0)
        ? [{ contributionId: c.id, actId, notes: a.notes, overrides: a.overrides, mediaIds: a.mediaIds }]
        : [];
    const name = acts.get(actId)?.name ?? "Act";
    send({ kind: "tick", contributionIds: [c.id], actId, ticked: false }, () => setContributionsActAction([c.id], actId, false), () => {
      router.refresh();
      if (lost.length === 0) return;
      toast(`${name} taken off ${c.label}`, {
        action: { label: "Undo", onClick: () => send({ kind: "restore", items: lost }, () => restoreContributionActsAction(lost), () => router.refresh()) },
      });
    });
  }

  // ── Zone 1: each person's peak ──
  const peakOf = (c: (typeof people)[number]) => {
    if (rating?.intensity.leadOf(c.id)) return rating.peakOf(c.id);
    const v = views.get(c.id)!;
    let top: { value: number; actId: string } | null = null;
    for (const t of v.ticked.values()) if (!top || t.value > top.value) top = { value: t.value, actId: t.actId };
    return top ? { ...top, mediaId: null } : null;
  };

  const selection = rating?.active ? rating.selection : [];
  const focus = rating?.focusPersonId ?? null;

  return (
    <PanelFrame onClose={() => setOpen(false)}>
      {spheres ? (
        <SpherePeakStrip
          people={people.map((c) => ({ id: c.id, name: c.person.name, icgId: c.person.icgId, personId: c.person.id }))}
          data={sphereActs.data}
          max={catalog.max}
          photoById={rating?.photoById ?? null}
          onSelectPhoto={(id) => rating?.selectPhotos([id])}
          focusPersonId={focus}
          onFocus={rating ? rating.setFocusPersonId : undefined}
        />
      ) : (
        <ul className="space-y-1" aria-label="Peak per person" data-testid="peak-strip">
          {people.map((c) => {
            const on = selected.includes(c.id);
            const peak = peakOf(c);
            const photo = peak?.mediaId ? rating?.photoById.get(peak.mediaId) : undefined;
            const v = views.get(c.id)!;
            return (
              <li
                key={c.id}
                data-testid="peak-row"
                className={cn("flex items-center gap-2 rounded-lg border px-1.5 py-1", on ? "border-primary/60 bg-primary/10" : "border-white/10")}
              >
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={(e) => pick(c.id, e)}
                  title="Her acts below — ⇧ or Ctrl adds her to the chosen"
                  className="min-w-0 flex-1 truncate text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                >
                  <span className="font-medium">{c.person.name}</span> <span className="text-muted-foreground">({c.person.icgId})</span>
                  {peak && (
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {acts.get(peak.actId)?.name ?? "?"}
                      {/* The relation on her peak, named (2026-12-03) */}
                      {peak.mediaId && rating && (() => {
                        const r = rating.intensity.relationFor(peak.mediaId, c.id, peak.actId);
                        return r ? <span data-testid="peak-relation"> · {r.label} {formatPoints(r.points)}</span> : null;
                      })()}
                    </span>
                  )}
                </button>
                <IntensityHoverText side="bottom" text={v.totalExplain} className="shrink-0">
                  <span aria-label={(peak?.value ?? v.total) !== null ? `peak ${formatIntensity((peak?.value ?? v.total)!)}` : "no value"}>
                    <IntensityValue value={peak?.value ?? v.total} max={catalog.max} />
                  </span>
                </IntensityHoverText>
                {peak &&
                  (photo ? (
                    <button
                      type="button"
                      onClick={() => rating?.selectPhotos([photo.id])}
                      aria-label={`The peak photo of ${c.label} — select it in the gallery`}
                      title="Her peak photo — select it in the gallery"
                      className="h-9 w-9 shrink-0 overflow-hidden rounded border border-white/15 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- MinIO URL */}
                      <img src={thumbOf(photo)} alt="" className="h-full w-full object-cover" />
                    </button>
                  ) : (
                    <span className="w-9 shrink-0 text-center text-[9px] leading-tight text-amber-600 dark:text-amber-400" title="Her peak act has no photo here">
                      no photo
                    </span>
                  ))}
                {rating && (
                  <button
                    type="button"
                    aria-pressed={focus === c.person.id}
                    onClick={() => rating.setFocusPersonId(focus === c.person.id ? null : c.person.id)}
                    aria-label={`Focus the gallery on ${c.label}`}
                    title="Focus: her photos with acts stand out, the others dim"
                    className={cn("shrink-0 rounded p-1 hover:bg-muted", focus === c.person.id ? "text-primary" : "text-muted-foreground")}
                  >
                    <Crosshair size={13} aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Men are not recorded as people: the session says how many are on camera (2026-12-01) */}
      <MenOnCameraField
        value={men}
        onChange={(n) => {
          const before = men;
          setMen(n);
          startTransition(async () => {
            const r = await setSessionMenOnCameraAction(sessionId, n);
            if (!r.success) {
              toast.error(r.error ?? "Could not save");
              setMen(before);
            }
          });
        }}
        men={menInfo}
        relations={relations}
        onMan={(position, patch) => {
          const before = menInfo;
          setMenInfo((prev) => {
            const m = prev.find((x) => x.position === position) ?? { position, note: null, relationExtraId: null };
            return [...prev.filter((x) => x.position !== position), { ...m, ...patch }].sort((a, b) => a.position - b.position);
          });
          startTransition(async () => {
            const r = await setSessionManAction(sessionId, position, patch);
            if (!r.success) {
              toast.error(r.error ?? "Could not save");
              setMenInfo(before);
            }
          });
        }}
      />

      {/* The session's extras — folded: a line, unfolded on demand */}
      <div className="rounded-lg border border-white/10">
        <button
          type="button"
          onClick={() => setExtrasOpen((o) => !o)}
          aria-expanded={extrasOpen}
          aria-label={`Session extras: ${extrasSummary.length ? extrasSummary.join(", ") : "none"}`}
          className="flex w-full items-center gap-1.5 px-2 py-1 text-left text-[11px] text-muted-foreground hover:text-foreground"
        >
          <ChevronRight size={12} aria-hidden className={cn("shrink-0 transition-transform duration-150", extrasOpen && "rotate-90")} />
          <span className="shrink-0 font-medium">Extras</span>
          <span className="truncate">
            {extrasSummary.length ? extrasSummary.join(" · ") : "none"}
            {mixed.length > 0 && ` · ${mixed.length} for some`}
          </span>
          <span className="ml-auto shrink-0">{single ? single.person.name : `${chosen.length} people`}</span>
        </button>
        {extrasOpen && (
          <div className="space-y-1 border-t border-white/10 p-2">
            <IntensityExtrasPicker
              // Relation comes from the people now (2026-12-03): the men's row and the Connections — an old one stays to be taken off
              extras={catalog.extras.filter((e) => (e.groupId !== relationGroup?.id && e.groupId !== publicGroup?.id) || common.includes(e.id) || mixed.includes(e.id))}
              groups={catalog.groups}
              selected={common}
              mixed={mixed}
              context={single ? single.label : `${chosen.length} people`}
              max={catalog.max}
              onChange={changeExtras}
            />
            {/* The person's standing extras (2026-11-30): inherited here, switched off per session */}
            {single &&
              (contributions.find((c) => c.id === single.id)?.standing ?? []).map((x) => {
                const extra = catalog.extras.find((e) => e.id === x.extraId);
                if (!extra) return null;
                return (
                  <label key={x.extraId} className="flex items-center gap-1.5 text-[11px] text-muted-foreground" data-testid="standing-extra">
                    <input
                      type="checkbox"
                      checked={!x.off}
                      onChange={(e) => {
                        const off = !e.target.checked;
                        startTransition(async () => {
                          const r = await setStandingExtraOffAction(single.id, x.extraId, off);
                          if (!r.success) toast.error(r.error ?? "Could not save");
                          router.refresh();
                        });
                      }}
                      className="accent-primary"
                    />
                    <span>
                      {extra.name} <span className="tabular-nums">{extra.points >= 0 ? "+" : ""}{extra.points}</span> — stands for her in every session
                    </span>
                  </label>
                );
              })}
          </div>
        )}
      </div>

      {/* Zone 2: the picker for the gallery's selection — or the chosen person's acts */}
      {spheres && rating ? (
        <SpherePanelLower
          people={people.map((c) => ({ id: c.id, name: c.person.name, icgId: c.person.icgId }))}
          data={sphereActs.data}
          max={catalog.max}
          intensity={rating.intensity}
          selection={selection}
          photoById={rating.photoById}
          onSelectPhotos={rating.selectPhotos}
          onNextPhoto={() => rating.movePhoto(1)}
          onSaved={() => { sphereActs.reload(); router.refresh(); }}
          describing={catalog.model === "description"}
        />
      ) : rating && selection.length > 0 ? (
        <div className="space-y-1.5" data-testid="panel-picker">
          <div className="flex items-center gap-1.5">
            <span className="flex shrink-0 -space-x-2">
              {selection.slice(0, 4).map((it) => (
                // eslint-disable-next-line @next/next/no-img-element -- MinIO URL
                <img key={it.id} src={thumbOf(it)} alt="" className="h-7 w-7 rounded border border-background object-cover" />
              ))}
            </span>
            <p className="min-w-0 truncate text-[11px] text-muted-foreground" data-testid="picker-target">
              {selection.length} photo{selection.length === 1 ? "" : "s"}
              {(() => {
                const names = [...new Set(selection.flatMap((it) => rating.intensity.peopleOn(it).leads.map((l) => l.label.replace(/ \(.*\)$/, ""))))];
                return names.length ? ` · ${names.join(", ")}` : "";
              })()}
            </p>
          </div>
          <PhotoActPicker
            intensity={rating.intensity}
            items={selection}
            hideTarget
            onPrev={selection.length === 1 ? () => rating.movePhoto(-1) : undefined}
            onNext={selection.length === 1 ? () => rating.movePhoto(1) : undefined}
          />
        </div>
      ) : single ? (
        <HerActs
          person={single}
          views={views}
          state={state}
          catalog={catalog}
          rating={rating}
          onUntick={(actId) => untick(single, actId)}
          send={send}
        />
      ) : (
        <p className="text-[11px] text-muted-foreground">Choose one person above to see her acts — or select photos in the gallery to rate them.</p>
      )}
    </PanelFrame>
  );
}

type Person = SessionIntensity[number] & { label: string };

/** The chosen person's acts, highest first: each with its photos (a click selects them), note, own extras and actlets */
function HerActs({
  person,
  views,
  state,
  catalog,
  rating,
  onUntick,
  send,
}: {
  person: Person;
  views: Map<string, ReturnType<typeof personView>>;
  state: ReturnType<typeof initialPanelState>;
  catalog: SessionIntensityCatalog;
  rating: ReturnType<typeof useRating>;
  onUntick: (actId: string) => void;
  send: (change: PanelChange, call: () => Promise<SimpleActionResult>) => void;
}) {
  const v = views.get(person.id)!;
  const scenarioOf = new Map(catalog.scenarios.flatMap((s) => s.acts.map((a) => [a.id, s] as const)));
  const rows = [...v.ticked.values()].sort((a, b) => b.value - a.value);
  return (
    <section className="space-y-1" aria-label={`Acts of ${person.label}`} data-testid="her-acts">
      <p className="text-[11px] font-medium text-muted-foreground">
        Her acts · {person.person.name}
        <span className="font-normal"> — select photos in the gallery to rate more</span>
      </p>
      {rows.length === 0 && <p className="px-1 text-xs text-muted-foreground">None yet.</p>}
      <ul className="space-y-0.5">
        {rows.map((t) => {
          const s = scenarioOf.get(t.actId);
          const a = s?.acts.find((x) => x.id === t.actId);
          if (!s || !a) return null;
          const photos = (rating?.intensity.photosOf(person.id, a.id) ?? t.mediaIds).filter((m) => !rating || rating.photoById.has(m));
          return (
            <IntensityActCheck
              key={a.id}
              act={a}
              state="all"
              holders={null}
              value={{ min: t.value, max: t.value }}
              scaleMax={catalog.max}
              explain={(() => {
                // The relation on its photos, named (2026-12-03): where the points come from
                const best = rating
                  ? photos
                      .map((m) => rating.intensity.relationFor(m, person.id, a.id))
                      .reduce<{ points: number; label: string } | null>((b, r) => (r && (!b || r.points > b.points) ? r : b), null)
                  : null;
                return best ? `${t.explain}\nwith ${best.label} ${formatPoints(best.points)} on a photo of it` : t.explain;
              })()}
              single
              effective={t.effective}
              inherited={state[person.id]!.extraIds}
              saved={!!t.id}
              note={t.notes ?? null}
              photos={photos.length}
              onPhotos={() => rating?.selectPhotos(photos)}
              thumbs={
                rating && photos.length > 0 ? (
                  <span className="ml-16 mt-0.5 flex flex-wrap gap-1" data-testid="act-thumbs">
                    {photos.slice(0, 8).map((m) => {
                      const it = rating.photoById.get(m);
                      return it ? (
                        <button
                          key={m}
                          type="button"
                          onClick={() => rating.selectPhotos([m])}
                          aria-label={`Select ${it.caption ?? "the photo"} in the gallery`}
                          className="h-8 w-8 overflow-hidden rounded border border-white/15 hover:border-primary"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- MinIO URL */}
                          <img src={thumbOf(it)} alt="" className="h-full w-full object-cover" />
                        </button>
                      ) : null;
                    })}
                    {photos.length > 8 && <span className="self-center text-[10px] text-muted-foreground">+{photos.length - 8}</span>}
                  </span>
                ) : t.mediaIds.length === 0 ? (
                  <span className="ml-16 block text-[10px] text-amber-600 dark:text-amber-400">no photo</span>
                ) : null
              }
              extras={catalog.extras.filter((e) => countsIn(e, s.id))}
              groups={catalog.groups}
              onTick={(on) => {
                if (!on) onUntick(a.id);
              }}
              actlets={
                t.id
                  ? (a.actlets ?? []).map((x) => ({
                      ...x,
                      ticked: (t.actletIds ?? []).includes(x.id),
                      marked: Object.values(t.marks ?? {}).filter((xs) => xs.includes(x.id)).length,
                    }))
                  : undefined
              }
              onActlet={(actletId, on) => {
                if (!t.id) return;
                send({ kind: "actlet", contributionId: person.id, actId: a.id, actletId, ticked: on }, () => setContributionActActletAction(t.id!, actletId, on));
              }}
              onExtras={(extraIds) => {
                if (!t.id) return;
                const overrides = overridesFor(state[person.id]!.extraIds, extraIds);
                send({ kind: "actExtras", contributionId: person.id, actId: a.id, overrides }, () => setContributionActExtrasAction(t.id!, extraIds));
              }}
              onNote={(text) => {
                if (!t.id) return;
                send({ kind: "note", contributionId: person.id, actId: a.id, notes: text.trim() || null }, () => setContributionActNoteAction(t.id!, text));
              }}
            />
          );
        })}
      </ul>
    </section>
  );
}

function PanelFrame({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <section
      aria-label="Intensity panel"
      data-rating-panel
      onKeyDown={(e) => {
        // Keys typed in the panel never page through the list or leave the page (2026-12-03);
        // an Esc nothing inside took (the card, the search) closes the panel
        if (e.key === "Escape") {
          e.stopPropagation();
          if (!e.defaultPrevented) {
            e.preventDefault();
            onClose();
          }
        } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") e.stopPropagation();
      }}
      className="space-y-3 rounded-2xl border border-white/20 bg-card/80 p-3 shadow-md backdrop-blur-md dark:border-white/10"
    >
      <header className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Intensity</h2>
        <button type="button" onClick={onClose} aria-label="Close the intensity panel" className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
          <X size={15} aria-hidden="true" />
        </button>
      </header>
      {children}
    </section>
  );
}
