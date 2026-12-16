"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeftRight, ChevronLeft, Flag, MoreHorizontal, Star } from "lucide-react";
import type { TemplateGalleryRow, TemplatePhoto } from "@/lib/services/description-template-service";
import {
  deleteTemplateAction, duplicateTemplateAction, setTemplateCoverAction, templateUseCountAction, toggleTemplateFavoriteAction, updateTemplateMetaAction,
} from "@/lib/actions/description-editor-actions";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { TemplateEditorPanel } from "@/components/intensity/description-editor/template-editor-panel";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { TemplatePhotoViewer } from "./template-photo-viewer";
import { TemplateTextCover } from "./template-text-cover";
import { compareHref, useTemplateCompare } from "./use-template-compare";

export type TemplateDetailProps = { row: TemplateGalleryRow; max: number };

const OVERVIEW = "/settings/catalogs/intensity/templates";
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

// A template's page (2026-12-16 — iNaturalist's taxon page / Notion): on top its name, description, values and its
// photos — the favourites large (the first is the cover), every linked photo below; beside it the template mode.
export function TemplateDetail({ row: initial, max }: TemplateDetailProps) {
  const router = useRouter();
  const { first, setFirst } = useTemplateCompare();
  const [row, setRow] = useState(initial);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(initial.name);
  const [describing, setDescribing] = useState(false);
  const [description, setDescription] = useState(initial.description ?? "");
  const [viewer, setViewer] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const photos: TemplatePhoto[] = [...row.favorites, ...row.linked];

  const saveMeta = async (patch: { name?: string; description?: string | null }) => {
    const r = await updateTemplateMetaAction(row.id, patch);
    if (!r.success) { toast.error(r.error); return false; }
    setRow((x) => ({ ...x, ...(patch.name !== undefined ? { name: patch.name.trim() } : {}), ...(patch.description !== undefined ? { description: patch.description?.trim() || null } : {}) }));
    router.refresh();
    return true;
  };
  const toggleFav = async (p: TemplatePhoto) => {
    const r = await toggleTemplateFavoriteAction(row.id, p.mediaItemId);
    if (!r.success) { toast.error(r.error); return; }
    setRow((x) => {
      const all = [...x.favorites, ...x.linked];
      const fav = r.data.favorite ? [...x.favorites, { ...p, favorite: true }] : x.favorites.filter((f) => f.mediaItemId !== p.mediaItemId);
      return { ...x, favorites: fav, linked: all.filter((y) => !fav.some((f) => f.mediaItemId === y.mediaItemId)).map((y) => ({ ...y, favorite: false })) };
    });
  };
  const cover = async (p: TemplatePhoto) => {
    const r = await setTemplateCoverAction(row.id, p.mediaItemId);
    if (!r.success) { toast.error(r.error); return; }
    setRow((x) => ({ ...x, favorites: [p, ...x.favorites.filter((f) => f.mediaItemId !== p.mediaItemId)] }));
  };
  const duplicate = async () => {
    const r = await duplicateTemplateAction(row.id);
    if (!r.success) { toast.error(r.error); return; }
    toast.success("Copied — now editing the copy");
    router.push(`${OVERVIEW}/${r.data.id}`);
  };
  const askDelete = async () => {
    const r = await templateUseCountAction(row.id);
    setDeleting(r.success ? r.data : 0);
  };
  const doDelete = async () => {
    const r = await deleteTemplateAction(row.id);
    if (!r.success) { toast.error(r.error); return; }
    toast.success(`${row.name} deleted`);
    router.push(OVERVIEW);
  };
  const compare = () => {
    if (first && first.id !== row.id) { setFirst(null); router.push(compareHref(first.id, row.id)); return; }
    setFirst({ id: row.id, name: row.name });
    router.push(OVERVIEW);
  };

  const drift = row.now != null && row.target != null ? row.now - row.target : 0;
  return (
    <div className="space-y-4" data-testid="template-detail">
      <header className="space-y-2">
        <Link href={OVERVIEW} className="inline-flex items-center gap-0.5 text-xs text-muted-foreground hover:text-foreground"><ChevronLeft size={14} /> Templates{row.strand ? ` · ${row.strand}` : ""}</Link>
        <div className="flex flex-wrap items-center gap-2">
          {renaming ? (
            <form onSubmit={(e) => { e.preventDefault(); void saveMeta({ name }).then((ok) => ok && setRenaming(false)); }} className="flex items-center gap-1">
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-label="Template name" onKeyDown={(e) => { if (e.key === "Escape") { setName(row.name); setRenaming(false); } }}
                className="h-9 w-72 rounded-md border border-white/15 bg-muted/30 px-2 text-lg font-semibold focus:outline-none focus:ring-1 focus:ring-ring" />
              <button type="submit" className="h-8 rounded-md bg-primary px-2.5 text-xs font-semibold text-primary-foreground">Save</button>
            </form>
          ) : (
            <h1 className="text-xl font-semibold">{row.name}</h1>
          )}
          <IntensityValue value={row.now} max={max} className="text-sm" />
          {row.target != null && (
            <span className={cn("text-xs tabular-nums", Math.abs(drift) >= 0.1 ? "text-amber-600 dark:text-amber-300" : "text-muted-foreground")}>
              target {fmt(row.target)}{Math.abs(drift) >= 0.1 ? ` · ${drift > 0 ? "▲" : "▼"}${fmt(Math.abs(drift))}` : ""}
            </span>
          )}
          {row.values.length > 1 && <span className="text-xs text-muted-foreground">{row.values.map((v) => `${v.person} ${v.strand} ${fmt(v.value)}`).join(" · ")}</span>}
          <div className="ml-auto flex items-center gap-1">
            <button type="button" onClick={compare} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/15 px-2.5 text-xs hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title={first && first.id !== row.id ? `Compare with ${first.name}` : "Pick a second template to compare with"}>
              <ArrowLeftRight size={13} /> {first && first.id !== row.id ? `Compare with ${first.name}` : "Compare"}
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label="More" className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 hover:bg-white/10"><MoreHorizontal size={15} /></button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setRenaming(true)}>Rename</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void duplicate()}>Duplicate</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void askDelete()} className="text-red-400 focus:text-red-300">Delete…</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {describing ? (
          <form onSubmit={(e) => { e.preventDefault(); void saveMeta({ description }).then((ok) => ok && setDescribing(false)); }} className="max-w-2xl space-y-1">
            <textarea autoFocus value={description} onChange={(e) => setDescription(e.target.value)} rows={3} aria-label="Description"
              className="w-full rounded-md border border-white/15 bg-muted/30 p-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
            <div className="flex gap-1">
              <button type="submit" className="h-7 rounded-md bg-primary px-2.5 text-xs font-semibold text-primary-foreground">Save</button>
              <button type="button" onClick={() => { setDescription(row.description ?? ""); setDescribing(false); }} className="h-7 rounded-md px-2 text-xs text-muted-foreground hover:bg-white/10">Cancel</button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => setDescribing(true)} className="block max-w-2xl text-left text-sm text-muted-foreground hover:text-foreground" title="Edit the description">
            {row.description || <span className="italic">+ description</span>}
          </button>
        )}
      </header>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1 space-y-4">
          <section aria-label="Favourites" className="space-y-1.5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Favourites <span className="font-normal normal-case">· good examples, at most three — the first is the cover</span></h2>
            {row.favorites.length ? (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {row.favorites.map((p, i) => (
                  <li key={p.mediaItemId} className="group relative overflow-hidden rounded-lg bg-black/30">
                    <button type="button" onClick={() => setViewer(i)} className="block w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Show ${p.fileName} large`}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- MinIO medium variant */}
                      <img src={p.viewUrl} alt={p.fileName} className="aspect-[4/5] w-full object-cover" loading="lazy" />
                    </button>
                    <div className="absolute right-1 top-1 flex gap-1">
                      {i > 0 && (
                        <button type="button" onClick={() => void cover(p)} aria-label={`Make ${p.fileName} the cover`} title="Make cover"
                          className="rounded bg-black/60 p-1 text-white/80 hover:text-white"><Flag size={13} /></button>
                      )}
                      <button type="button" onClick={() => void toggleFav(p)} aria-label={`Take ${p.fileName} off the favourites`} title="Favourite — click: take off"
                        className="rounded bg-black/60 p-1 text-amber-300"><Star size={13} fill="currentColor" /></button>
                    </div>
                    {i === 0 && <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 text-[10px] text-white/85">cover</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <>
                <p className="text-sm italic text-muted-foreground">{photos.length ? "No favourite yet — mark one with ☆ below." : "No photo linked yet — insert this template on a photo, or save a block as it."}</p>
                {!photos.length && <TemplateTextCover strand={row.strand} lines={row.lines} big className="min-h-48 rounded-lg" />}
              </>
            )}
          </section>
          {row.linked.length > 0 && (
            <section aria-label="All photos" className="space-y-1.5">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">All photos <span className="font-normal">({row.total})</span></h2>
              <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 md:grid-cols-6">
                {row.linked.map((p, i) => (
                  <li key={p.mediaItemId} className="relative overflow-hidden rounded bg-black/30">
                    <button type="button" onClick={() => setViewer(row.favorites.length + i)} className="block w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Show ${p.fileName} large`}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- MinIO thumbnails */}
                      <img src={p.url} alt={p.fileName} className="aspect-square w-full object-cover" loading="lazy" />
                    </button>
                    <button type="button" onClick={() => void toggleFav(p)} disabled={row.favorites.length >= 3}
                      aria-label={`Mark ${p.fileName} as a favourite`} title={row.favorites.length >= 3 ? "Three favourites already — take one off first" : "Mark as a favourite"}
                      className="absolute right-1 top-1 rounded bg-black/60 p-1 text-white/70 hover:text-white disabled:opacity-40"><Star size={12} /></button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <TemplateEditorPanel templateId={row.id} />
      </div>

      <TemplatePhotoViewer photos={photos} index={viewer} onIndex={setViewer} />
      <AlertDialog open={deleting != null} onOpenChange={(o) => { if (!o) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {row.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting ? `${deleting} photo${deleting === 1 ? "" : "s"} keep their block — only the link to this template goes. ` : ""}No photo value changes. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void doDelete()} className="bg-red-600 text-white hover:bg-red-500">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
