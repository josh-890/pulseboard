"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ZoomableImage } from "@/components/media/zoomable-image";

export type ViewerPhoto = { viewUrl: string; zoomUrl: string | null; label: string };

type OpenPhoto = (target: string | ViewerPhoto) => void;
const ViewerContext = createContext<OpenPhoto>(() => {});

/** opens a calibration photo full screen — by profile id or as a photo; a no-op outside the provider */
export const useOpenPhoto = () => useContext(ViewerContext);

export type CalibrationPhotoViewerProps = {
  /** a profile's photo, null when it has none (a vignette) */
  photoOf: (profileId: string) => ViewerPhoto | null;
  children: ReactNode;
};

// The calibration's own photo viewer (2026-12-22): a double-click on any photo of the calibration opens it full screen,
// zoom and pan as in the library lightbox (double-click / pinch, the full resolution loads when zoomed). It only reads —
// no rating, tag or mark controls, so the calibration stays apart from the live rating. While it is open no key reaches
// the page behind it (Backspace would undo a placement, x swap two values); Esc closes only the viewer.
export function CalibrationPhotoViewer({ photoOf, children }: CalibrationPhotoViewerProps) {
  const [photo, setPhoto] = useState<ViewerPhoto | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const open = useCallback<OpenPhoto>((t) => {
    const p = typeof t === "string" ? photoOf(t) : t;
    if (p) { setZoomed(false); setPhoto(p); }
  }, [photoOf]);

  useEffect(() => {
    if (!photo) return;
    const swallow = (e: KeyboardEvent) => { if (e.key !== "Escape") e.stopPropagation(); };
    window.addEventListener("keydown", swallow, true);
    return () => window.removeEventListener("keydown", swallow, true);
  }, [photo]);

  const value = useMemo(() => open, [open]);
  return (
    <ViewerContext.Provider value={value}>
      {children}
      <Dialog open={photo != null} onOpenChange={(o) => { if (!o) setPhoto(null); }}>
        <DialogContent showCloseButton={false} data-testid="calibration-viewer"
          className="top-0 left-0 flex h-[100dvh] w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-2 rounded-none border-0 bg-black/95 p-2 sm:max-w-none sm:p-3 data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 motion-reduce:animate-none">
          <div className="flex items-center gap-3 text-white">
            <DialogTitle className="min-w-0 flex-1 truncate text-sm font-normal">{photo?.label}</DialogTitle>
            <DialogDescription className="sr-only">The photo full screen — double-click or pinch to zoom, Esc closes.</DialogDescription>
            <span className="hidden text-xs text-white/60 sm:inline">double-click zooms · Esc closes</span>
            <button type="button" onClick={() => setPhoto(null)} aria-label="Close the photo" data-testid="calibration-viewer-close"
              className="rounded-md p-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
              <X className="h-5 w-5" />
            </button>
          </div>
          {/* a click beside the photo (not on it, not while zoomed) closes */}
          <div className="relative min-h-0 flex-1" onClick={(e) => { if (!zoomed && (e.target as HTMLElement).tagName !== "IMG") setPhoto(null); }}>
            {photo && <ZoomableImage fitUrl={photo.viewUrl} zoomUrl={photo.zoomUrl} alt={photo.label} onZoomChange={setZoomed} />}
          </div>
        </DialogContent>
      </Dialog>
    </ViewerContext.Provider>
  );
}
