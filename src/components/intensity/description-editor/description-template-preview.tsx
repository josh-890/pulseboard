"use client";

import { useState } from "react";
import { Images } from "lucide-react";
import { getTemplatePreviewsAction } from "@/lib/actions/description-editor-actions";

export type DescriptionTemplatePreviewProps = {
  templateId: string;
  /** how many photos it is linked to */
  uses: number;
};

type Preview = { total: number; photos: { mediaItemId: string; url: string; fileName: string; favorite: boolean }[] };
/** loaded once per template while the page lives */
const cache = new Map<string, Promise<Preview | null>>();

// The photos a template is linked to (2026-12-16): an icon on its search hit; hovering shows up to three of them, the
// favourites first, then the newest — the blocks inserted from it or saved as it, and the presets' old links.
export function DescriptionTemplatePreview({ templateId, uses }: DescriptionTemplatePreviewProps) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Preview | null>(null);
  const show = () => {
    setOpen(true);
    if (!cache.has(templateId)) cache.set(templateId, getTemplatePreviewsAction(templateId).then((r) => (r.success ? r.data : null)));
    void cache.get(templateId)!.then(setData);
  };
  return (
    <span className="relative inline-flex shrink-0" onMouseEnter={show} onMouseLeave={() => setOpen(false)} data-testid="template-preview">
      <span className="inline-flex items-center gap-0.5 rounded px-1 text-[10px] text-sky-200/80" aria-label={`${uses} photos`} title={`${uses} ${uses === 1 ? "photo" : "photos"} with this template`}>
        <Images size={12} aria-hidden="true" /> {uses}
      </span>
      {open && (
        <span className="absolute right-0 top-full z-50 mt-1 flex gap-1 rounded-md border border-white/15 bg-zinc-900 p-1 shadow-xl" data-testid="template-preview-photos">
          {!data ? <span className="px-2 py-1 text-[11px] text-white/50">…</span> : data.photos.map((p) => (
            <span key={p.mediaItemId} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- MinIO thumbnails, like the gallery's */}
              <img src={p.url} alt={p.fileName} title={p.favorite ? `${p.fileName} · favourite` : p.fileName} className="h-20 w-20 rounded object-cover" />
              {p.favorite && <span className="absolute right-0.5 top-0.5 text-[11px] text-amber-300 drop-shadow" aria-label="favourite">★</span>}
            </span>
          ))}
          {data && data.total > data.photos.length && <span className="self-end px-1 text-[10px] text-white/50">+{data.total - data.photos.length}</span>}
        </span>
      )}
    </span>
  );
}
