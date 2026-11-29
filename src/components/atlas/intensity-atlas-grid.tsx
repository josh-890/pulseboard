"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { CheckSquare, Columns3, ImageIcon, Search, Star, Unlink, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { GalleryLightbox } from "@/components/gallery/gallery-lightbox";
import { LevelOrderToggle } from "@/components/atlas/level-order-toggle";
import { AtlasAvatarBadge, type AvatarCorner, type AvatarSize } from "@/components/atlas/atlas-avatar-badge";
import { BulkActEvidence } from "@/components/intensity/bulk-act-evidence";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { PhotoIntensityBadge } from "@/components/intensity/photo-intensity-badge";
import { usePhotoIntensity } from "@/components/intensity/use-photo-intensity";
import type { PhotoIntensityData } from "@/components/intensity/photo-intensity";
import { Button } from "@/components/ui/button";
import { TrailScope } from "@/components/shared/trail-scope";
import {
  getPhotoIntensityForSessionsAction,
  removeEvidenceLinksAction,
  restoreEvidenceLinksAction,
  setEvidenceAnchorAction,
} from "@/lib/actions/intensity-actions";
import { useStoredValue } from "@/lib/hooks/use-stored-value";
import { compareHref } from "@/lib/intensity-level-wall";
import { atlasByPerson, orderBands, type AtlasBand, type AtlasTile, type LevelOrder } from "@/lib/intensity-atlas";
import { cn, focalStyle } from "@/lib/utils";
import type { IntensityAtlasAct } from "@/lib/services/intensity-atlas-service";

export type IntensityAtlasGridProps = {
  data: IntensityAtlasAct;
};

type GroupBy = "combination" | "person";
type Link = { contributionActId: string; personId: string };
type ShownTile = AtlasTile & { band: AtlasBand };
/** A section of the grid: a band, or a person */
type Section = { key: string; title: string; level: number | null; personId?: string; tiles: ShownTile[] };

const SEGMENT = "px-2.5 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring";
const ON = "bg-rose-500/15 text-rose-600 dark:text-rose-400";
const OFF = "text-muted-foreground hover:bg-white/10 hover:text-foreground";
const linkKey = (l: { contributionActId: string }, mediaItemId: string) => `${l.contributionActId}:${mediaItemId}`;

// One act's photos across people and sets (2026-11-29) — the check that the
// photos rated with it belong together: banded by the actlets they show it
// with (same next to same, the outlier stands out), or by person (is one rated
// more strictly than another?). A tile opens the viewer, which rates as in a
// set (A, P); selected photos take another act ("Act…") or come off this one.
export function IntensityAtlasGrid({ data }: IntensityAtlasGridProps) {
  const router = useRouter();
  const [groupBy, setGroupBy] = useStoredValue<GroupBy>("atlas.intensity.groupBy", "combination");
  // Rising levels by default; the same choice as the Atlas's Intensity section
  const [order, setOrder] = useStoredValue<LevelOrder>("atlas.intensity.order", "asc");
  const [query, setQuery] = useState("");
  const [viewer, setViewer] = useState<{ ids: string[]; start: string } | null>(null);
  // The avatar, as on the locus Atlas — the same choice
  const [avatarMode, setAvatarMode] = useStoredValue<"on" | "off">("atlas.avatar", "on");
  const [corner] = useStoredValue<AvatarCorner>("atlas.avatarCorner", "tl");
  const [size] = useStoredValue<AvatarSize>("atlas.avatarSize", "s");
  const showAvatar = avatarMode === "on";
  // Selecting: tile key (section + photo) → the links it stands for there
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Map<string, { mediaItemId: string; links: Link[] }>>(new Map());
  // Links taken off here, hidden until the server copy arrives
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  // Anchors set or taken off here, by band and photo, until the server copy arrives
  const [anchorOverride, setAnchorOverride] = useState<Map<string, boolean>>(new Map());
  const [, startTransition] = useTransition();

  // Rating needs the intensity of every session shown — loaded once the grid is up
  const sessionKey = data.sessionIds.join(",");
  const [intensityData, setIntensityData] = useState<PhotoIntensityData | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    void getPhotoIntensityForSessionsAction(sessionKey ? sessionKey.split(",") : []).then((d) => {
      if (alive) setIntensityData(d ?? undefined);
    });
    return () => {
      alive = false;
    };
  }, [sessionKey]);
  const photoIntensity = usePhotoIntensity(intensityData, { cast: [] });

  // The server copy wins: what came back is no longer hidden
  const [seenBands, setSeenBands] = useState(data.bands);
  if (seenBands !== data.bands) {
    setSeenBands(data.bands);
    setRemoved(new Set());
    setAnchorOverride(new Map());
  }
  const anchorKey = (t: ShownTile) => `${t.band.key}|${t.mediaItemId}`;
  const isAnchored = (t: ShownTile) => anchorOverride.get(anchorKey(t)) ?? t.isAnchor;

  const personById = useMemo(() => new Map(data.people.map((p) => [p.id, p])), [data.people]);
  const itemById = useMemo(() => new Map(data.items.map((it) => [it.id, it])), [data.items]);
  const nameOf = (id: string) => personById.get(id)?.name ?? id;

  // The bands without what was taken off
  const bands = useMemo(
    () =>
      data.bands
        .map((b) => ({
          ...b,
          tiles: b.tiles
            .map((t) => {
              const links = t.links.filter((l) => !removed.has(linkKey(l, t.mediaItemId)));
              return { ...t, links, personIds: [...new Set(links.map((l) => l.personId))] };
            })
            .filter((t) => t.links.length > 0),
        }))
        .filter((b) => b.tiles.length > 0),
    [data.bands, removed],
  );
  const ordered = useMemo(() => orderBands(bands, order), [bands, order]);

  const sections = useMemo((): Section[] => {
    const q = query.trim().toLowerCase();
    if (groupBy === "person") {
      return atlasByPerson(ordered, (id) => personById.get(id)?.name ?? id)
        .filter((p) => !q || p.name.toLowerCase().includes(q))
        .map((p) => ({ key: `p-${p.personId}`, title: p.name, level: null, personId: p.personId, tiles: p.tiles }));
    }
    const keep = (t: AtlasTile) => !q || t.personIds.some((id) => (personById.get(id)?.name ?? "").toLowerCase().includes(q));
    return ordered
      .map((b) => ({ key: b.key || "act", title: b.name, level: b.level, tiles: b.tiles.filter(keep).map((t) => ({ ...t, band: b })) }))
      .filter((s) => s.tiles.length > 0);
  }, [ordered, groupBy, query, personById]);

  // The viewer walks what is shown, each photo once
  const walk = useMemo(() => [...new Set(sections.flatMap((s) => s.tiles.map((t) => t.mediaItemId)))], [sections]);
  const bandsOf = useMemo(() => {
    const m = new Map<string, AtlasBand[]>();
    for (const b of bands) for (const t of b.tiles) m.set(t.mediaItemId, [...(m.get(t.mediaItemId) ?? []), b]);
    return m;
  }, [bands]);
  const peopleOf = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const b of bands) for (const t of b.tiles) m.set(t.mediaItemId, [...new Set([...(m.get(t.mediaItemId) ?? []), ...t.personIds])]);
    return m;
  }, [bands]);

  const viewerItems = useMemo(() => (viewer ? viewer.ids.flatMap((id) => itemById.get(id) ?? []) : []), [viewer, itemById]);
  const selectedItems = useMemo(
    () => [...new Set([...selected.values()].map((s) => s.mediaItemId))].flatMap((id) => itemById.get(id) ?? []),
    [selected, itemById],
  );

  function toggle(key: string, tile: ShownTile, personId?: string) {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(key)) next.delete(key);
      // By person, a tile stands for that person's links only
      else next.set(key, { mediaItemId: tile.mediaItemId, links: personId ? tile.links.filter((l) => l.personId === personId) : tile.links });
      return next;
    });
  }

  function stopSelecting() {
    setSelecting(false);
    setSelected(new Map());
    router.refresh();
  }

  function toggleAnchor(t: ShownTile) {
    const key = anchorKey(t);
    const on = !isAnchored(t);
    if (on) {
      const band = bands.find((b) => b.key === t.band.key);
      const count = (band?.tiles ?? []).filter((x) => x.mediaItemId !== t.mediaItemId && (anchorOverride.get(`${band!.key}|${x.mediaItemId}`) ?? x.isAnchor)).length;
      if (count >= 3) {
        toast.error(`${t.band.name} holds up to 3 anchors — take one off first`);
        return;
      }
    }
    setAnchorOverride((prev) => new Map(prev).set(key, on));
    startTransition(async () => {
      const r = await setEvidenceAnchorAction(
        t.links.map((l) => ({ contributionActId: l.contributionActId, mediaItemId: t.mediaItemId })),
        on,
      );
      if (!r.success) {
        toast.error(r.error ?? "Could not save");
        setAnchorOverride((prev) => {
          const next = new Map(prev);
          next.delete(key);
          return next;
        });
      }
    });
  }

  function removeSelected() {
    const links = [...selected.values()].flatMap((s) => s.links.map((l) => ({ contributionActId: l.contributionActId, mediaItemId: s.mediaItemId })));
    if (links.length === 0) return;
    const keys = links.map((l) => linkKey(l, l.mediaItemId));
    setRemoved((prev) => new Set([...prev, ...keys]));
    setSelected(new Map());
    const photos = new Set(links.map((l) => l.mediaItemId)).size;
    startTransition(async () => {
      const r = await removeEvidenceLinksAction(links);
      if (!r.success || !r.undo) {
        toast.error(r.error ?? "Could not save");
        setRemoved((prev) => new Set([...prev].filter((k) => !keys.includes(k))));
        return;
      }
      const undo = r.undo;
      router.refresh();
      toast(`${photos === 1 ? "1 photo" : `${photos} photos`} off ${data.act.name}`, {
        description: "The ticks stay",
        action: {
          label: "Undo",
          onClick: () =>
            startTransition(async () => {
              const u = await restoreEvidenceLinksAction(undo);
              if (!u.success) toast.error(u.error ?? "Could not undo");
              router.refresh();
            }),
        },
      });
    });
  }

  useEffect(() => {
    if (!selecting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !viewer) stopSelecting();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (data.bands.length === 0) {
    return (
      <div className="rounded-2xl border border-white/20 bg-card/70 p-12 text-center shadow-md backdrop-blur-sm">
        <ImageIcon size={32} className="mx-auto mb-3 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">No photos are evidence of {data.act.name} yet. Rate one in a set&rsquo;s viewer with A.</p>
      </div>
    );
  }

  return (
    <TrailScope title={`Atlas · ${data.act.name}`}>
      <div className="space-y-5 pb-20">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center overflow-hidden rounded-lg border border-white/15 bg-background/60 text-xs" role="group" aria-label="Group the photos">
            {(["combination", "person"] as const).map((g, i) => (
              <button
                key={g}
                type="button"
                aria-pressed={groupBy === g}
                onClick={() => {
                  setGroupBy(g);
                  setSelected(new Map());
                }}
                className={cn(SEGMENT, i > 0 && "border-l border-white/10", groupBy === g ? ON : OFF)}
              >
                {g === "combination" ? "By actlets" : "By person"}
              </button>
            ))}
          </div>
          <LevelOrderToggle order={order} onChange={setOrder} />
          <div className="relative w-full max-w-xs">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by person…"
              aria-label="Filter by person"
              className="w-full rounded-lg border border-white/15 bg-background/60 py-1.5 pl-8 pr-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
          <button
            type="button"
            aria-pressed={showAvatar}
            onClick={() => setAvatarMode(showAvatar ? "off" : "on")}
            title={showAvatar ? "Hide the avatar on each photo" : "Show whose photo it is"}
            className={cn("flex items-center gap-1.5 rounded-lg border border-white/15 bg-background/60 text-xs", SEGMENT, showAvatar ? ON : OFF)}
          >
            <UserRound size={13} aria-hidden="true" />
            Avatar
          </button>
          <button
            type="button"
            aria-pressed={selecting}
            onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
            title="Select photos to give them another act or take them off this one"
            className={cn("flex items-center gap-1.5 rounded-lg border border-white/15 bg-background/60 text-xs", SEGMENT, selecting ? ON : OFF)}
          >
            <CheckSquare size={13} aria-hidden="true" />
            Select
          </button>
          {bands.length > 1 && (
            <NextLink
              href={compareHref(ordered.map((b) => `${data.act.id}:${b.key}`))}
              title="The act alone and its combinations, large and side by side"
              className={cn("flex items-center gap-1.5 rounded-lg border border-white/15 bg-background/60 text-xs", SEGMENT, OFF)}
            >
              <Columns3 size={13} aria-hidden="true" />
              Compare bands
            </NextLink>
          )}
          <span className="text-xs text-muted-foreground">
            {walk.length} photo{walk.length === 1 ? "" : "s"} shown
          </span>
        </div>

        {sections.length === 0 ? (
          <p className="text-sm italic text-muted-foreground">{query ? <>No people match &ldquo;{query}&rdquo;.</> : "Nothing left here."}</p>
        ) : (
          sections.map((s) => (
            <section key={s.key} aria-label={s.title} data-testid="atlas-band" id={groupBy === "combination" ? `band-${s.key}` : undefined} className="scroll-mt-4">
              <h2 className="sticky top-0 z-10 -mx-1 mb-2 flex items-center gap-2 bg-background/80 px-1 py-2 text-sm font-semibold backdrop-blur-md">
                {s.level !== null && <IntensityValue value={s.level} max={data.max} className="text-xs" />}
                {s.personId && <PersonDot person={personById.get(s.personId)} />}
                <span className="min-w-0 truncate">{s.title}</span>
                <span className="shrink-0 text-xs font-normal text-muted-foreground">
                  {s.tiles.length} photo{s.tiles.length === 1 ? "" : "s"}
                </span>
              </h2>
              {groupBy === "combination" && s.tiles.some(isAnchored) && (
                <ul className="mb-2 flex gap-2 overflow-x-auto pb-1" aria-label={`Anchors of ${s.title}`} data-testid="atlas-anchors">
                  {s.tiles.filter(isAnchored).map((t) => {
                    const it = itemById.get(t.mediaItemId);
                    return (
                      <li key={t.mediaItemId} className="shrink-0">
                        <button
                          type="button"
                          onClick={() => setViewer({ ids: walk, start: t.mediaItemId })}
                          aria-label={`Anchor of ${s.title} — ${t.personIds.map(nameOf).join(", ")}, open in the viewer`}
                          className="relative block h-44 overflow-hidden rounded-lg ring-2 ring-amber-400/80 focus-visible:outline-none focus-visible:ring-ring sm:h-60"
                          style={{ aspectRatio: it && it.originalWidth > 0 && it.originalHeight > 0 ? `${it.originalWidth} / ${it.originalHeight}` : "3 / 4" }}
                        >
                          {it && (
                            // eslint-disable-next-line @next/next/no-img-element -- MinIO variants, sized by the box
                            <img
                              src={it.urls.view_1200 ?? it.urls.gallery_512 ?? it.urls.original ?? ""}
                              alt=""
                              loading="lazy"
                              className="absolute inset-0 h-full w-full object-cover"
                              style={focalStyle(it.focalX, it.focalY)}
                            />
                          )}
                          <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-semibold text-black">
                            <Star size={10} className="fill-current" aria-hidden="true" /> Anchor
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              <ul className="flex flex-wrap gap-1 [--jrow:110px] sm:[--jrow:160px]" aria-label={`Photos of ${s.title}`}>
                {s.tiles.map((t, i) => {
                  const it = itemById.get(t.mediaItemId);
                  const r = it && it.originalWidth > 0 && it.originalHeight > 0 ? it.originalWidth / it.originalHeight : 0.75;
                  const who = t.personIds.map(nameOf).join(", ");
                  const first = personById.get(t.personIds[0] ?? "");
                  const key = `${s.key}|${t.mediaItemId}`;
                  const isSelected = selected.has(key);
                  const anchored = isAnchored(t);
                  return (
                    <li key={key} className="group/tile relative" style={{ flexGrow: r, flexBasis: `calc(${r} * var(--jrow))` }}>
                      <button
                        type="button"
                        onClick={() => (selecting ? toggle(key, t, s.personId) : setViewer({ ids: walk, start: t.mediaItemId }))}
                        aria-label={`${s.title} photo ${i + 1} of ${s.tiles.length} — ${who}${selecting ? (isSelected ? ", selected" : ", select") : ", open in the viewer"}`}
                        aria-pressed={selecting ? isSelected : undefined}
                        title={`${who}${groupBy === "person" ? ` · ${t.band.name}` : ""}${it?.sessionName ? ` · ${it.sessionName}` : ""}`}
                        className={cn(
                          "group relative block w-full overflow-hidden rounded-md bg-black/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          isSelected && "ring-2 ring-rose-500 ring-offset-1 ring-offset-background",
                          !isSelected && anchored && "ring-2 ring-amber-400/80",
                        )}
                        data-testid="atlas-tile"
                      >
                        <span className="block" style={{ paddingBottom: `${100 / r}%` }} aria-hidden="true" />
                        {it ? (
                          // eslint-disable-next-line @next/next/no-img-element -- MinIO variants, sized by the box
                          <img
                            src={it.urls.gallery_512 ?? it.urls.view_1200 ?? it.urls.original ?? ""}
                            alt=""
                            loading="lazy"
                            className={cn(
                              "absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none",
                              selecting && !isSelected && "opacity-80",
                            )}
                            style={focalStyle(it.focalX, it.focalY)}
                          />
                        ) : (
                          <ImageIcon size={20} className="absolute inset-0 m-auto text-muted-foreground/40" aria-hidden="true" />
                        )}
                        {showAvatar && groupBy === "combination" && first && (
                          <AtlasAvatarBadge avatar={first.avatar} personName={first.name} corner={corner} size={size} place="tile" />
                        )}
                        {groupBy === "person" && t.band.key !== "" && (
                          <span className="absolute left-1 top-1 max-w-[90%] truncate rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">
                            {t.band.actletNames.join(" + ")}
                          </span>
                        )}
                        {selecting && (
                          <span
                            className={cn(
                              "absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded border-2 text-[11px] font-bold",
                              isSelected ? "border-rose-500 bg-rose-500 text-white" : "border-white/80 bg-black/30",
                            )}
                            aria-hidden="true"
                          >
                            {isSelected && "✓"}
                          </span>
                        )}
                      </button>
                      {!selecting && (
                        <button
                          type="button"
                          onClick={() => toggleAnchor(t)}
                          aria-pressed={anchored}
                          aria-label={anchored ? `${t.band.name}: no longer an anchor` : `Make it an anchor of ${t.band.name}`}
                          title={anchored ? "Anchor — a reference of its band; click to take it off" : "Make it an anchor — a reference of its band (up to 3)"}
                          className={cn(
                            "absolute right-1 top-1 rounded-md p-1 transition-opacity focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:none)]:opacity-100",
                            anchored ? "bg-amber-400 text-black opacity-100" : "bg-black/55 text-white/85 opacity-0 hover:text-white group-hover/tile:opacity-100",
                          )}
                          data-testid="anchor-toggle"
                        >
                          <Star size={13} className={cn(anchored && "fill-current")} aria-hidden="true" />
                        </button>
                      )}
                      {/* The photo's level and all its acts — another act on it shows here */}
                      {photoIntensity && it && (
                        <span className="pointer-events-auto absolute bottom-1 left-1">
                          <PhotoIntensityBadge intensity={photoIntensity} item={it} />
                        </span>
                      )}
                    </li>
                  );
                })}
                <li aria-hidden="true" className="h-0 grow-[1000]" />
              </ul>
            </section>
          ))
        )}

        {selecting && (
          <div
            className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-fit max-w-[calc(100%-2rem)] flex-wrap items-center gap-2 rounded-2xl border border-white/20 bg-card/90 px-3 py-2 shadow-xl backdrop-blur-md"
            role="toolbar"
            aria-label="Selected photos"
          >
            <span className="text-sm tabular-nums">{selectedItems.length} selected</span>
            {photoIntensity ? (
              <BulkActEvidence intensity={photoIntensity} items={selectedItems} />
            ) : (
              <Button variant="outline" size="sm" disabled>
                Loading…
              </Button>
            )}
            <Button variant="outline" size="sm" className="gap-1.5" disabled={selected.size === 0} onClick={removeSelected}>
              <Unlink size={14} aria-hidden="true" />
              Off {data.act.name}
            </Button>
            <Button variant="ghost" size="sm" className="gap-1" onClick={stopSelecting} aria-label="Done selecting">
              <X size={14} aria-hidden="true" /> Done
            </Button>
          </div>
        )}

        {viewer && viewerItems.length > 0 && (
          <GalleryLightbox
            items={viewerItems}
            initialIndex={Math.max(0, viewerItems.findIndex((it) => it.id === viewer.start))}
            onClose={() => {
              setViewer(null);
              // A rating changed in the viewer may move a photo to another band, or off
              router.refresh();
            }}
            showOrigin
            photoIntensity={photoIntensity}
            imageOverlay={(item) => {
              const shown = bandsOf.get(item.id) ?? [];
              const people = (peopleOf.get(item.id) ?? []).flatMap((id) => personById.get(id) ?? []);
              const first = people[0];
              return (
                <>
                  {showAvatar && first && <AtlasAvatarBadge avatar={first.avatar} personName={first.name} corner={corner} size={size} place="lightbox" />}
                  <div
                    className="pointer-events-none absolute bottom-3 left-1/2 z-10 max-w-[80%] -translate-x-1/2 space-y-0.5 rounded-xl bg-black/60 px-2.5 py-1.5 text-white backdrop-blur-sm"
                    data-testid="atlas-overlay"
                  >
                    {shown.map((b) => (
                      <p key={b.key} className="flex items-center gap-2 text-sm">
                        <IntensityValue value={b.level} max={data.max} className="text-xs" />
                        <span className="truncate font-medium">{b.name}</span>
                      </p>
                    ))}
                    <p className="truncate text-[11px] text-white/65">{people.map((p) => p.name).join(", ")}</p>
                  </div>
                </>
              );
            }}
          />
        )}
      </div>
    </TrailScope>
  );
}

function PersonDot({ person }: { person: IntensityAtlasAct["people"][number] | undefined }) {
  if (!person?.avatar) return <UserRound size={16} className="text-muted-foreground" aria-hidden="true" />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- MinIO variants, sized by the box
    <img src={person.avatar.url} alt="" className="h-6 w-6 shrink-0 rounded-full object-cover" style={focalStyle(person.avatar.focalX, person.avatar.focalY)} />
  );
}
