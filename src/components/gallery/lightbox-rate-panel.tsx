"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Gauge, X } from "lucide-react";
import { PhotoActPicker } from "@/components/intensity/photo-act-picker";
import { RatingCard } from "@/components/intensity/rating-card/rating-card";
import { DescriptionEditor } from "@/components/intensity/description-editor";
import type { PhotoIntensity } from "@/components/intensity/use-photo-intensity";
import type { GalleryItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export type LightboxRatePanelProps = {
  intensity: PhotoIntensity;
  item: GalleryItem;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  /** Bumped by A while the panel is open: the search takes the keys again */
  focusSignal: number;
  /** Filled by the rating card: leaving the photo asks it first while it holds unsaved changes (2026-12-10) */
  navGuard?: { current: ((go: () => void) => void) | null };
  /** Marked photos (S4c): the transfer's targets, the viewer's order (the suggestion looks back in it) */
  marks?: { ids: string[]; order: string[]; toggle: () => void; clear: () => void };
  className?: string;
};

// Rating acts beside the photo (2026-11-28), as Lightroom's keywording or a
// labelling tool's side column: a docked panel, the photo re-fitted next to
// it — never covered. It stays while the viewer pages; Esc (or A's pill)
// closes it. Click the photo and the viewer's keys work again; A comes back.
export function LightboxRatePanel({ intensity, item, onPrev, onNext, onClose, focusSignal, navGuard, marks, className }: LightboxRatePanelProps) {
  const ref = useRef<HTMLElement>(null);
  const router = useRouter();
  // The new rating card (ADR-0036 round 6, S3) beside the current picker until the migration — remembered per browser
  // Default: the tenant's model (Settings); a choice made here wins in this browser
  const [newCard, setNewCard] = useState(() => {
    try { const v = localStorage.getItem("rating-card-new"); if (v != null) return v === "1"; } catch { /* private window */ }
    return intensity.catalog.model === "spheres";
  });
  const toggleCard = () => { const next = !newCard; setNewCard(next); try { localStorage.setItem("rating-card-new", next ? "1" : "0"); } catch { /* private window */ } };
  // The description editor (scene-description S4a, 2026-12-14): the tenant's model "description" (the switch day, S4e) —
  // then it is the only way to rate here; before it, in development behind the "Describe" toggle
  const described = intensity.catalog.model === "description";
  const devEditor = process.env.NODE_ENV === "development" && !described;
  const [describe, setDescribe] = useState(() => {
    try { return devEditor && localStorage.getItem("rating-description") === "1"; } catch { return false; }
  });
  const toggleDescribe = () => { const next = !describe; setDescribe(next); try { localStorage.setItem("rating-description", next ? "1" : "0"); } catch { /* private window */ } };
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[data-picker-focus]")?.focus();
  }, [focusSignal]);
  // The page behind is read again once, when the panel closes — not after every save: the card keeps its own acts and
  // values, and a refetch of the session page takes seconds (2026-12-10)
  const stale = useRef(false);
  useEffect(() => () => { if (stale.current) router.refresh(); }, [router]);

  return (
    <aside
      ref={ref}
      aria-label="Rate an act"
      data-testid="lightbox-rate-panel"
      className={cn("dark flex-col overflow-y-auto bg-black/60 p-3 text-white backdrop-blur-md", className, (newCard || describe || described) && "lg:w-[400px] p-0")}
      onKeyDown={(e) => {
        // Esc in the panel closes the panel only — never the viewer
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className={cn("mb-2 flex items-center gap-1.5", newCard && "mb-0 border-b border-white/10 px-3 py-2")}>
        <Gauge size={14} aria-hidden="true" className="text-white/60" />
        <h2 className="text-[11px] font-semibold uppercase tracking-wide text-white/60">Rate this photo</h2>
        {!described && <button
          type="button"
          onClick={toggleCard}
          aria-pressed={newCard}
          title={newCard ? "Back to the current picker" : "Try the new rating card (spheres) — it saves into the new model; the current ratings stay where they are until the migration"}
          className="rounded-full border border-white/20 px-2 py-0.5 text-[10px] text-white/70 transition-colors duration-150 hover:border-white/50 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          {newCard ? "New card ✓" : "New card"}
        </button>}
        {devEditor && (
          <button type="button" onClick={toggleDescribe} aria-pressed={describe}
            title="The description editor (scene description, in development): describe the photo; its acts replace the photo's on Save"
            className="rounded-full border border-amber-300/40 px-2 py-0.5 text-[10px] text-amber-100/80 transition-colors duration-150 hover:border-amber-300/80 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60">
            {describe ? "Describe ✓" : "Describe"}
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the rating panel"
          title="Close (Esc)"
          className="ml-auto rounded-full p-1 text-white/60 transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      {described || (devEditor && describe) ? <DescriptionEditor key={item.id} mediaItemId={item.id} onSaved={(info) => { stale.current = true; if (info) { intensity.setTemplates(item.id, info.templates); intensity.setSphereActs(item.id, info.acts); } }} onPrev={onPrev} onNext={onNext} navGuard={navGuard} marks={marks} /> : newCard ? <RatingCard items={[item]} intensity={intensity} onNext={onNext} onPrev={onPrev} onSaved={() => { stale.current = true; }} navGuard={navGuard} quiet /> : <PhotoActPicker intensity={intensity} items={[item]} dark onPrev={onPrev} onNext={onNext} />}
    </aside>
  );
}
