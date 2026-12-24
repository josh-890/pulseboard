"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, ClipboardCheck, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ZoomableImage } from "@/components/media/zoomable-image";
import { cn } from "@/lib/utils";

export type ViewerPhoto = { viewUrl: string; zoomUrl: string | null; label: string };
/** the photos the opened one stands among (profile ids, in their order) — ←/→ browse through them */
export type ViewerRow = { ids: string[]; label?: string };

type OpenPhoto = (target: string | ViewerPhoto, row?: ViewerRow) => void;
type SetAssess = (fn: ((profileId: string) => void) | null) => void;
const ViewerContext = createContext<OpenPhoto>(() => {});
const AssessContext = createContext<SetAssess>(() => {});

/** opens a calibration photo full screen — by profile id or as a photo, optionally within its row; a no-op outside the provider */
export const useOpenPhoto = () => useContext(ViewerContext);

/** registers what "Assess" does with the photo shown (round 4: make it the photo on the card); none = no button */
export function useAssessPhoto(fn: ((profileId: string) => void) | null) {
  const set = useContext(AssessContext);
  useEffect(() => {
    set(fn);
    return () => set(null);
  }, [set, fn]);
}

export type CalibrationPhotoViewerProps = {
  /** a profile's photo, null when it has none (a vignette) */
  photoOf: (profileId: string) => ViewerPhoto | null;
  children: ReactNode;
};

type Shown = { photo: ViewerPhoto; ids: string[]; at: number; label?: string };
const NAV = "absolute top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white/80 transition-colors hover:bg-black/70 hover:text-white focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-0";

// The calibration's own photo viewer (2026-12-22): a double-click on any photo of the calibration opens it full screen,
// zoom and pan as in the library lightbox (double-click / pinch, the full resolution loads when zoomed). It only reads —
// no rating, tag or mark controls, so the calibration stays apart from the live rating. While it is open no key reaches
// the page behind it (Backspace would undo a placement, x swap two values); Esc closes only the viewer.
// Since 2026-12-24 it browses: the place that opens it hands over the row the photo stands in (the bucket as filtered,
// a category's photos, the reference photos of the categories …); ←/→, the ‹ › buttons or a swipe go through it (not
// while zoomed), stopping at the ends. "Assess" (Enter) hands the photo shown to the card and closes.
export function CalibrationPhotoViewer({ photoOf, children }: CalibrationPhotoViewerProps) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [assess, setAssessState] = useState<{ fn: (profileId: string) => void } | null>(null);
  const setAssess = useCallback<SetAssess>((fn) => setAssessState(fn ? { fn } : null), []);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const open = useCallback<OpenPhoto>((t, row) => {
    if (typeof t !== "string") { setZoomed(false); setShown({ photo: t, ids: [], at: -1 }); return; }
    const p = photoOf(t);
    if (!p) return;
    // vignettes have no photo — they drop out of the row
    const ids = (row?.ids ?? []).filter((id) => id === t || photoOf(id));
    const at = ids.indexOf(t);
    setZoomed(false);
    setShown(at >= 0 ? { photo: p, ids, at, label: row?.label } : { photo: p, ids: [t], at: 0 });
  }, [photoOf]);

  const go = useCallback((d: number) => {
    setShown((s) => {
      if (!s || s.at < 0) return s;
      const at = s.at + d;
      const p = at >= 0 && at < s.ids.length ? photoOf(s.ids[at]) : null;
      return p ? { ...s, photo: p, at } : s;
    });
    setZoomed(false);
  }, [photoOf]);
  const current = shown && shown.at >= 0 ? shown.ids[shown.at] : null;
  const doAssess = useCallback(() => {
    if (!assess || !current) return;
    setShown(null);
    assess.fn(current);
  }, [assess, current]);

  useEffect(() => {
    if (!shown) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return;
      e.stopPropagation();
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "BUTTON" || t.tagName === "A") && (e.key === "Enter" || e.key === " ")) return;
      if (!zoomed && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); go(e.key === "ArrowLeft" ? -1 : 1); }
      else if (e.key === "Enter" && assess && current) { e.preventDefault(); doAssess(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [shown, zoomed, go, doAssess, assess, current]);

  // the neighbours load ahead, so browsing does not wait
  useEffect(() => {
    if (!shown || shown.at < 0) return;
    for (const d of [-1, 1]) {
      const id = shown.ids[shown.at + d];
      const p = id ? photoOf(id) : null;
      if (p) new Image().src = p.viewUrl;
    }
  }, [shown, photoOf]);

  const many = !!shown && shown.ids.length > 1;
  const value = useMemo(() => open, [open]);
  return (
    <ViewerContext.Provider value={value}>
      <AssessContext.Provider value={setAssess}>
        {children}
        <Dialog open={shown != null} onOpenChange={(o) => { if (!o) setShown(null); }}>
          <DialogContent showCloseButton={false} data-testid="calibration-viewer" data-photo={current ?? undefined}
            className="top-0 left-0 flex h-[100dvh] w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-2 rounded-none border-0 bg-black/95 p-2 sm:max-w-none sm:p-3 data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 motion-reduce:animate-none">
            <div className="flex items-center gap-3 text-white">
              <DialogTitle className="min-w-0 flex-1 truncate text-sm font-normal">
                {shown?.photo.label}
                {many && <span className="ml-2 text-white/60 tabular-nums" data-testid="calibration-viewer-position">{shown.at + 1} / {shown.ids.length}{shown.label ? ` · ${shown.label}` : ""}</span>}
              </DialogTitle>
              <DialogDescription className="sr-only">The photo full screen — ←/→ browse, double-click or pinch to zoom, Enter assesses, Esc closes.</DialogDescription>
              <span className="hidden text-xs text-white/60 lg:inline">{many ? "←/→ browse · " : ""}double-click zooms · Esc closes</span>
              {assess && current && (
                <button type="button" onClick={doAssess} data-testid="calibration-viewer-assess" title="Assess this photo on the card (Enter)"
                  className="inline-flex items-center gap-1.5 rounded-md bg-rose-500/80 px-2.5 py-1 text-xs text-white transition-colors hover:bg-rose-500 focus-visible:ring-2 focus-visible:ring-rose-300 focus-visible:outline-none">
                  <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" /> Assess <span className="font-mono opacity-70" aria-hidden="true">⏎</span>
                </button>
              )}
              <button type="button" onClick={() => setShown(null)} aria-label="Close the photo" data-testid="calibration-viewer-close"
                className="rounded-md p-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
                <X className="h-5 w-5" />
              </button>
            </div>
            {/* a click beside the photo (not on it, not while zoomed) closes; a swipe browses */}
            <div className="relative min-h-0 flex-1"
              onClick={(e) => { if (!zoomed && (e.target as HTMLElement).tagName !== "IMG") setShown(null); }}
              onTouchStart={(e) => { const p = e.touches[0]; touch.current = e.touches.length === 1 && p ? { x: p.clientX, y: p.clientY } : null; }}
              onTouchEnd={(e) => {
                const s = touch.current, p = e.changedTouches[0];
                touch.current = null;
                if (!s || !p || zoomed) return;
                const dx = p.clientX - s.x, dy = p.clientY - s.y;
                if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) go(dx < 0 ? 1 : -1);
              }}>
              {shown && <ZoomableImage key={shown.photo.viewUrl} fitUrl={shown.photo.viewUrl} zoomUrl={shown.photo.zoomUrl} alt={shown.photo.label} onZoomChange={setZoomed} />}
              {many && !zoomed && (
                <>
                  <button type="button" onClick={(e) => { e.stopPropagation(); go(-1); }} disabled={shown.at <= 0} aria-label="Previous photo" data-testid="calibration-viewer-prev" className={cn(NAV, "left-1")}>
                    <ChevronLeft className="h-6 w-6" />
                  </button>
                  <button type="button" onClick={(e) => { e.stopPropagation(); go(1); }} disabled={shown.at >= shown.ids.length - 1} aria-label="Next photo" data-testid="calibration-viewer-next" className={cn(NAV, "right-1")}>
                    <ChevronRight className="h-6 w-6" />
                  </button>
                </>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </AssessContext.Provider>
    </ViewerContext.Provider>
  );
}
