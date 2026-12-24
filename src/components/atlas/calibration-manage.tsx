"use client";

import { useMemo, useState } from "react";
import { Star, Trash2 } from "lucide-react";
import { useOpenPhoto } from "@/components/atlas/calibration-photo-viewer";
import type { BucketStatus } from "@/components/atlas/calibration-bucket";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { RemovalCheck } from "@/lib/scale-categories";
import { cn } from "@/lib/utils";

export type ManageItem = {
  profileId: string;
  thumb: string | null;
  status: BucketStatus;
  value: number | null;
  short: string;
  /** "Name (ICG-ID)" of the woman meant, null when not chosen */
  woman: string | null;
  sessionId: string | null;
  sessionName: string | null;
  check: RemovalCheck;
};

export type CalibrationManageProps = {
  items: ManageItem[];
  collectionName: string;
  /** removes the photos; resolves to an error message or null */
  onRemove: (profileIds: string[], confirmWorked: boolean) => Promise<string | null>;
  /** controlled from outside when given (the viewer's Assess closes it) */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

type Show = "all" | "open" | "worked";
const SHOWS: { id: Show; label: string }[] = [{ id: "all", label: "All" }, { id: "open", label: "Untouched" }, { id: "worked", label: "Worked" }];
const MARK: Record<BucketStatus, string> = { new: "○", levels: "◐", placed: "●" };

// Managing the calibration photos (2026-12-23): every photo of the bucket in large thumbnails, grouped by woman and set
// (similar photos mostly come from one set), to thin out the ones that add nothing. A click marks a photo, a double-click
// opens it full screen; the marked ones leave the calibration and the collection together. Untouched photos go at once
// (the page offers an undo), worked ones after a confirmation that lists what goes; the reference photo of a placed
// category cannot be marked.
export function CalibrationManage({ items, collectionName, onRemove, open: openProp, onOpenChange }: CalibrationManageProps) {
  const openPhoto = useOpenPhoto();
  const [openOwn, setOpenOwn] = useState(false);
  const open = openProp ?? openOwn;
  const setOpen = (o: boolean) => { setOpenOwn(o); onOpenChange?.(o); };
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [show, setShow] = useState<Show>("all");
  const [grouped, setGrouped] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const by = useMemo(() => new Map(items.map((i) => [i.profileId, i])), [items]);
  const shown = items.filter((i) => show === "all" || (show === "open" ? i.check.kind === "untouched" : i.check.kind !== "untouched"));
  const groups = useMemo(() => {
    if (!grouped) return [{ key: "all", label: null as string | null, items: shown }];
    const m = new Map<string, { key: string; label: string; items: ManageItem[] }>();
    for (const i of shown) {
      const key = `${i.woman ?? ""}|${i.sessionId ?? ""}`;
      const g = m.get(key) ?? { key, label: `${i.woman ?? "woman not chosen"} · ${i.sessionName ?? "no set"}`, items: [] };
      g.items.push(i);
      m.set(key, g);
    }
    return [...m.values()].sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label));
  }, [grouped, shown]);

  const picked = [...marked].flatMap((id) => (by.has(id) ? [by.get(id)!] : []));
  const worked = picked.filter((i) => i.check.kind === "worked");
  const toggle = (i: ManageItem) => {
    if (i.check.kind === "protected") return;
    setMarked((s) => { const n = new Set(s); if (n.has(i.profileId)) n.delete(i.profileId); else n.add(i.profileId); return n; });
  };
  const remove = async (confirmWorked: boolean) => {
    setBusy(true);
    setError(null);
    const err = await onRemove(picked.map((i) => i.profileId), confirmWorked);
    setBusy(false);
    if (err) { setError(err); return; }
    setMarked(new Set());
    setConfirming(false);
  };
  const ask = () => (worked.length ? setConfirming(true) : void remove(false));

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setConfirming(false); setError(null); } }}>
      <DialogTrigger asChild>
        <button type="button" data-testid="calibration-manage-open"
          className="text-muted-foreground hover:text-foreground rounded-lg border border-white/15 px-2.5 py-1 text-xs transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
          Manage …
        </button>
      </DialogTrigger>
      <DialogContent data-testid="calibration-manage"
        className="flex h-[92dvh] max-w-[min(80rem,calc(100vw-1rem))] flex-col gap-3 overflow-hidden p-3 sm:max-w-[min(80rem,calc(100vw-2rem))] sm:p-5">
        <DialogTitle className="text-base">Manage the calibration photos — {items.length} · collection “{collectionName}”</DialogTitle>
        <DialogDescription>
          Mark the photos that add nothing (click), double-click to see one full screen. Removed photos leave the calibration and the collection; they stay in the library.
        </DialogDescription>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div role="radiogroup" aria-label="Show" className="inline-flex rounded-lg border border-white/15 p-0.5">
            {SHOWS.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={show === s.id} onClick={() => setShow(s.id)} data-testid={`calibration-manage-show-${s.id}`}
                className={cn("rounded-md px-2.5 py-1 transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none", show === s.id ? "bg-white/15 text-foreground" : "text-muted-foreground hover:bg-white/10 hover:text-foreground")}>
                {s.label} <span className="tabular-nums opacity-70">{items.filter((i) => s.id === "all" || (s.id === "open" ? i.check.kind === "untouched" : i.check.kind !== "untouched")).length}</span>
              </button>
            ))}
          </div>
          <label className="text-muted-foreground inline-flex items-center gap-1.5">
            <input type="checkbox" checked={grouped} onChange={(e) => setGrouped(e.target.checked)} className="accent-rose-500" data-testid="calibration-manage-grouped" />
            group by woman · set
          </label>
          {marked.size > 0 && (
            <button type="button" onClick={() => setMarked(new Set())} className="text-muted-foreground hover:text-foreground underline-offset-2 hover:underline">clear marks</button>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pr-1" aria-busy={busy}>
          {confirming ? (
            <section className="space-y-3" data-testid="calibration-manage-confirm">
              <p className="text-sm">
                {worked.length} worked photo{worked.length === 1 ? "" : "s"} lose{worked.length === 1 ? "s" : ""} what is listed — for good (only a backup keeps it).
                {picked.length > worked.length && <> {picked.length - worked.length} untouched photo{picked.length - worked.length === 1 ? "" : "s"} go with them.</>}
              </p>
              <ul className="space-y-2">
                {worked.map((i) => (
                  <li key={i.profileId} className="flex items-start gap-3 rounded-lg border border-amber-400/30 bg-amber-500/5 p-2" data-testid="calibration-manage-loss">
                    <span className="bg-muted/50 block h-20 w-16 shrink-0 overflow-hidden rounded" onDoubleClick={() => openPhoto(i.profileId, { ids: worked.map((x) => x.profileId) })}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- local media thumbnails */}
                      {i.thumb && <img src={i.thumb} alt="" className="h-full w-full object-cover" />}
                    </span>
                    <ul className="list-disc space-y-0.5 pl-4 text-xs">{i.check.losses.map((l) => <li key={l}>{l}</li>)}</ul>
                  </li>
                ))}
              </ul>
            </section>
          ) : groups.length && shown.length ? (
            <div className="space-y-4">
              {groups.map((g) => (
                <section key={g.key} aria-label={g.label ?? "Photos"} data-testid="calibration-manage-group">
                  {g.label && <h3 className="mb-1.5 text-xs font-medium">{g.label} <span className="text-muted-foreground font-normal">— {g.items.length} photo{g.items.length === 1 ? "" : "s"}</span></h3>}
                  <ul className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-2">
                    {g.items.map((i) => {
                      const on = marked.has(i.profileId);
                      const locked = i.check.kind === "protected";
                      return (
                        <li key={i.profileId}>
                          <button type="button" onClick={() => toggle(i)} onDoubleClick={() => openPhoto(i.profileId, { ids: g.items.map((x) => x.profileId), label: g.label ?? undefined })} aria-pressed={on} aria-disabled={locked || undefined}
                            title={locked ? `Protected: ${i.check.reason}` : [i.short, ...i.check.losses].filter(Boolean).join("\n") || "untouched"}
                            data-testid="calibration-manage-item" data-profile={i.profileId} data-kind={i.check.kind}
                            className={cn("relative block aspect-[3/4] w-full overflow-hidden rounded-lg border transition-[border-color,opacity] duration-150 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none motion-reduce:transition-none",
                              on ? "border-red-400 ring-2 ring-red-400/70" : "border-white/15 hover:border-white/40", locked && "cursor-not-allowed")}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- local media thumbnails */}
                            {i.thumb ? <img src={i.thumb} alt="" className={cn("h-full w-full object-cover", on && "opacity-40")} loading="lazy" />
                              : <span className="bg-muted text-muted-foreground flex h-full w-full items-center justify-center text-[10px]">no image</span>}
                            <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1 text-[10px] leading-tight text-white tabular-nums">
                              {MARK[i.status]}{i.value != null ? ` ${i.value.toFixed(1)}` : ""}
                            </span>
                            {locked && <span className="absolute top-1 left-1 rounded bg-amber-400/90 p-0.5 text-black" aria-label="reference photo — protected"><Star className="h-3 w-3" /></span>}
                            {on && <span className="absolute top-1 right-1 rounded bg-red-500 p-0.5 text-white" aria-hidden="true"><Trash2 className="h-3 w-3" /></span>}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          ) : <p className="text-muted-foreground text-sm">No photos here.</p>}
        </div>

        {error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
        <div className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-3 text-xs">
          {confirming ? (
            <>
              <button type="button" onClick={() => void remove(true)} disabled={busy} data-testid="calibration-manage-confirm-remove"
                className="rounded-lg bg-red-500/85 px-3 py-1.5 text-sm text-white transition-colors hover:bg-red-500 focus-visible:ring-2 focus-visible:ring-red-300 focus-visible:outline-none disabled:opacity-50">
                Remove {picked.length} for good
              </button>
              <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="hover:bg-white/10 rounded-lg border border-white/15 px-3 py-1.5 text-sm transition-colors">Back</button>
            </>
          ) : (
            <>
              <button type="button" onClick={ask} disabled={busy || !picked.length} data-testid="calibration-manage-remove"
                className="rounded-lg bg-red-500/85 px-3 py-1.5 text-sm text-white transition-colors hover:bg-red-500 focus-visible:ring-2 focus-visible:ring-red-300 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40">
                Remove {picked.length || ""} photo{picked.length === 1 ? "" : "s"}{worked.length ? " …" : ""}
              </button>
              <span className="text-muted-foreground" data-testid="calibration-manage-summary">
                {picked.length - worked.length} untouched · {worked.length} worked · {items.filter((i) => i.check.kind === "protected").length} protected (★, not markable)
              </span>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
