"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Crop as CropIcon, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ExampleCropDialog } from "@/components/composer/example-crop-dialog";
import { TagExampleImage } from "@/components/composer/tag-example-image";
import { LibraryImagePicker } from "@/components/media/library-image-picker";
import {
  addObjectExampleAction,
  getObjectExamplesAction,
  moveObjectExampleAction,
  removeObjectExampleAction,
} from "@/lib/actions/intensity-object-example-actions";
import type { ObjectExamples } from "@/lib/services/intensity-object-example-service";
import type { Box } from "@/lib/tag-example";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresObjectExamplesProps = { objectId: string; objectName: string };

const MAX = 3;
const ICON_BTN =
  "inline-flex h-6 w-6 items-center justify-center rounded bg-background/80 text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";

type Photo = { mediaItemId: string; viewUrl: string; width: number; height: number; box?: Box | null };

// An object's examples (2026-12-08): up to three crops of the user's own photos, the first is the catalogue's
// picture. "+" proposes photos whose act carries the object, or opens the library; a box around the object makes
// the crop, as the Tag examples do.
export function SpheresObjectExamples({ objectId, objectName }: SpheresObjectExamplesProps) {
  const { save } = useSpheresEdit();
  const [data, setData] = useState<ObjectExamples | null>(null);
  const [crop, setCrop] = useState<Photo | null>(null);
  const [library, setLibrary] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => getObjectExamplesAction(objectId).then(setData), [objectId]);
  useEffect(() => {
    void load();
  }, [load]);

  const act = async (fn: () => ReturnType<typeof removeObjectExampleAction>) => {
    setBusy(true);
    try {
      await save(fn);
      await load();
    } catch {
      // toasted
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return <div className="flex h-20 items-center text-xs text-muted-foreground"><Loader2 size={14} className="mr-1.5 animate-spin" /> Examples…</div>;
  }
  const { examples, proposals } = data;

  return (
    <div className="flex flex-wrap items-start gap-2" data-testid="object-examples">
      {examples.map((e, i) => (
        <figure key={e.id} className="group relative w-20">
          <TagExampleImage url={e.thumbUrl} crop={e.crop} className="aspect-square w-20 rounded-md ring-1 ring-border" />
          {i === 0 && <span className="absolute left-1 top-1 rounded bg-background/80 px-1 text-[9px] font-semibold">picture</span>}
          <span className="absolute inset-x-1 bottom-1 flex justify-between opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100">
            <button type="button" className={ICON_BTN} disabled={busy || i === 0} aria-label={`Move example ${i + 1} of ${objectName} earlier`} onClick={() => act(() => moveObjectExampleAction(e.id, -1))}><ArrowLeft size={12} /></button>
            <button type="button" className={ICON_BTN} disabled={busy} aria-label={`Crop example ${i + 1} of ${objectName}`}
              onClick={() => setCrop({ mediaItemId: e.mediaItemId, viewUrl: e.viewUrl, width: e.width, height: e.height, box: e.box })}><CropIcon size={12} /></button>
            <button type="button" className={ICON_BTN} disabled={busy} aria-label={`Remove example ${i + 1} of ${objectName}`} onClick={() => act(() => removeObjectExampleAction(e.id))}><Trash2 size={12} /></button>
            <button type="button" className={ICON_BTN} disabled={busy || i === examples.length - 1} aria-label={`Move example ${i + 1} of ${objectName} later`} onClick={() => act(() => moveObjectExampleAction(e.id, 1))}><ArrowRight size={12} /></button>
          </span>
        </figure>
      ))}
      {examples.length < MAX && (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Add an example of ${objectName}`}
              className="flex aspect-square w-20 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-muted-foreground/40 text-[10px] text-muted-foreground transition-colors duration-150 hover:border-primary/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ImagePlus size={16} aria-hidden="true" />
              {proposals.length ? `${proposals.length} proposed` : "example"}
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 space-y-2 p-3">
            {proposals.length > 0 ? (
              <>
                <p className="text-xs font-semibold">Photos rated with {objectName}</p>
                <ul className="grid grid-cols-4 gap-1">
                  {proposals.map((p) => (
                    <li key={p.mediaItemId}>
                      <button type="button" onClick={() => setCrop(p)} aria-label="Take as example"
                        className="block aspect-square w-full overflow-hidden rounded bg-muted ring-primary hover:ring-2 focus-visible:outline-none focus-visible:ring-2">
                        {/* eslint-disable-next-line @next/next/no-img-element -- MinIO URL */}
                        <img src={p.thumbUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">No photo is rated with {objectName} yet.</p>
            )}
            <button type="button" onClick={() => setLibrary(true)}
              className="w-full rounded-md border border-white/15 px-2 py-1.5 text-xs font-medium transition-colors duration-150 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              From the library…
            </button>
          </PopoverContent>
        </Popover>
      )}

      {library && (
        <LibraryImagePicker
          title={`An example of ${objectName}`}
          onClose={() => setLibrary(false)}
          onSelect={(item) => {
            setLibrary(false);
            setCrop({ mediaItemId: item.id, viewUrl: item.previewUrl, width: item.width ?? 1, height: item.height ?? 1 });
          }}
        />
      )}
      {crop && (
        <ExampleCropDialog
          open
          onOpenChange={(o) => !o && setCrop(null)}
          tagName={objectName}
          description="Draw a box tightly around the object. The square picture is cut from it."
          photo={crop}
          tileAspect="1:1"
          framing={{ fill: 0.9 }}
          initialBox={crop.box}
          busy={busy}
          onSave={(box) => {
            const photo = crop;
            void act(() => addObjectExampleAction(objectId, photo.mediaItemId, box)).then(() => setCrop(null));
          }}
        />
      )}
    </div>
  );
}
