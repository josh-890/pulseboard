"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";
import type { TemplatePhoto } from "@/lib/services/description-template-service";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export type TemplatePhotoViewerProps = {
  photos: TemplatePhoto[];
  /** the index shown, null = closed */
  index: number | null;
  onIndex: (i: number | null) => void;
};

// A template's photo large (2026-12-16): the medium size (1200 px, not the full resolution), ←/→ through its photos,
// "Open in session" to the photo in its session's lightbox.
export function TemplatePhotoViewer({ photos, index, onIndex }: TemplatePhotoViewerProps) {
  const p = index == null ? null : photos[index] ?? null;
  useEffect(() => {
    if (index == null) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") onIndex((index + 1) % photos.length);
      if (e.key === "ArrowLeft") onIndex((index - 1 + photos.length) % photos.length);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [index, photos.length, onIndex]);
  return (
    <Dialog open={!!p} onOpenChange={(o) => { if (!o) onIndex(null); }}>
      <DialogContent className="max-w-[min(96vw,1300px)] border-white/10 bg-zinc-950/95 p-2 sm:max-w-[min(96vw,1300px)]" showCloseButton={false}>
        <DialogTitle className="sr-only">{p?.fileName ?? "Photo"}</DialogTitle>
        {p && (
          <div className="space-y-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- MinIO medium variant */}
            <img src={p.viewUrl} alt={p.fileName} className="mx-auto max-h-[82vh] w-auto max-w-full rounded object-contain" data-testid="template-photo-large" />
            <div className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
              <button type="button" onClick={() => onIndex((index! - 1 + photos.length) % photos.length)} aria-label="Previous photo" className="rounded p-1 hover:bg-white/10"><ChevronLeft size={16} /></button>
              <span className="tabular-nums">{index! + 1} / {photos.length}</span>
              <button type="button" onClick={() => onIndex((index! + 1) % photos.length)} aria-label="Next photo" className="rounded p-1 hover:bg-white/10"><ChevronRight size={16} /></button>
              <span className="truncate">{p.fileName}{p.favorite ? " · ★ favourite" : ""}</span>
              {p.sessionId && (
                <Link href={`/sessions/${p.sessionId}?photo=${p.mediaItemId}`} className="ml-auto inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-white/10 hover:text-foreground">
                  <ExternalLink size={13} /> Open in session
                </Link>
              )}
              <button type="button" onClick={() => onIndex(null)} aria-label="Close" className={p.sessionId ? "rounded p-1 hover:bg-white/10" : "ml-auto rounded p-1 hover:bg-white/10"}><X size={16} /></button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
