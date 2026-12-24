"use client";

import { useOpenPhoto, type ViewerRow } from "@/components/atlas/calibration-photo-viewer";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type ComparePhoto = { id: string; viewUrl: string | null; thumb: string | null; label: string; levels: Record<string, number>; details: number | null };

export type CalibrationComparePhotoProps = {
  photo: ComparePhoto | undefined;
  /** what stands above the photo: "★ Reference", "Candidate 2/5", the category name … */
  caption: ReactNode;
  /** the photo's value (category value moved by its Details), null = not placed */
  value: number | null;
  /** the photo's own earlier placement — only with History on */
  own?: number | null;
  reference?: boolean;
  testId: string;
  /** the photos the viewer browses from this one (the category's photos) */
  row?: ViewerRow;
};

// One side of the compare view: the photo as large as the space allows, never cropped, its caption and value above.
export function CalibrationComparePhoto({ photo, caption, value, own, reference, testId, row }: CalibrationComparePhotoProps) {
  const openPhoto = useOpenPhoto();
  return (
    <figure className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5" data-testid={testId} data-photo={photo?.id}>
      <figcaption className="flex items-baseline justify-between gap-2 text-sm">
        <span className="min-w-0 truncate">{reference && <span className="mr-1 text-amber-300" aria-hidden="true">★</span>}{caption}</span>
        <span className="shrink-0 tabular-nums">
          {own != null && <span className="text-muted-foreground mr-2 text-xs">own {own.toFixed(1)}</span>}
          <span className="font-medium">{value == null ? "—" : value.toFixed(1)}</span>
        </span>
      </figcaption>
      <div className={cn("bg-card/40 flex min-h-[12rem] flex-1 items-center justify-center overflow-hidden rounded-xl border", reference ? "border-amber-400/40" : "border-border")}>
        {photo?.viewUrl
          // eslint-disable-next-line @next/next/no-img-element -- local media, already sized variants
          ? <img src={photo.viewUrl} alt={photo.label} title="Double-click to view full screen" onDoubleClick={() => openPhoto(photo.id, row)} className="max-h-full max-w-full cursor-zoom-in object-contain" />
          : <p className="max-w-prose px-4 py-10 text-center text-base">{photo?.label ?? "—"}</p>}
      </div>
    </figure>
  );
}
