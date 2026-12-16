"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, ChevronLeft, ExternalLink, Star } from "lucide-react";
import type { TemplateGalleryRow, TemplatePhoto } from "@/lib/services/description-template-service";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { cn } from "@/lib/utils";
import { TemplateTextCover } from "./template-text-cover";
import { compareHref } from "./use-template-compare";

export type TemplateCompareProps = {
  a: TemplateGalleryRow | null;
  b: TemplateGalleryRow | null;
  index: { id: string; name: string; strand: string | null }[];
  max: number;
};

const OVERVIEW = "/settings/catalogs/intensity/templates";
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

// Two templates side by side (2026-12-16 — the user: "judge the differences on the photos directly, so I need them
// large at once"): on top each one's name, description and definition (lines the other lacks in amber), its values;
// below each one photo LARGE (the medium size, 1200 px — not full resolution, not a thumbnail), the cover first, a
// filmstrip under it. ←/→ steps the left, Shift+←/→ the right; ⇆ swaps the sides; a picker swaps either template.
export function TemplateCompare({ a, b, index, max }: TemplateCompareProps) {
  const router = useRouter();
  const [ia, setIa] = useState(0);
  const [ib, setIb] = useState(0);
  const pa = useMemo(() => (a ? [...a.favorites, ...a.linked] : []), [a]);
  const pb = useMemo(() => (b ? [...b.favorites, ...b.linked] : []), [b]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const step = e.key === "ArrowRight" ? 1 : -1;
      if (e.shiftKey) { if (pb.length) setIb((i) => (i + step + pb.length) % pb.length); }
      else if (pa.length) setIa((i) => (i + step + pa.length) % pa.length);
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [pa.length, pb.length]);

  const pick = (side: "a" | "b", id: string) => {
    if (side === "a") setIa(0); else setIb(0);
    router.replace(compareHref(side === "a" ? id : a?.id ?? "", side === "b" ? id : b?.id ?? ""));
  };
  const strands = useMemo(() => {
    const g = new Map<string, { id: string; name: string }[]>();
    for (const t of index) { const k = t.strand ?? "Without a strand"; g.set(k, [...(g.get(k) ?? []), t]); }
    for (const l of g.values()) l.sort((x, y) => x.name.localeCompare(y.name));
    return [...g];
  }, [index]);

  const side = (row: TemplateGalleryRow | null, other: TemplateGalleryRow | null, photos: TemplatePhoto[], i: number, setI: (n: number) => void, s: "a" | "b") => {
    const otherLines = new Set(other?.lines ?? []);
    const p = photos[i] ?? null;
    return (
      <section className="flex min-w-0 flex-col gap-2" aria-label={row ? row.name : "No template"} data-testid={`template-compare-${s}`}>
        <div className="space-y-1.5 rounded-xl border border-white/10 bg-card/40 p-3">
          <div className="flex items-center gap-2">
            <select value={row?.id ?? ""} onChange={(e) => pick(s, e.target.value)} aria-label={s === "a" ? "Left template" : "Right template"}
              className="h-9 min-w-0 flex-1 rounded-md border border-white/15 bg-muted/30 px-2 text-base font-semibold">
              {!row && <option value="">— pick a template —</option>}
              {strands.map(([st, list]) => <optgroup key={st} label={st}>{list.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>)}
            </select>
            {row && <IntensityValue value={row.now} max={max} className="text-sm" />}
          </div>
          {row && (
            <>
              <p className="text-xs text-muted-foreground">
                {row.strand ?? "—"}{row.target != null ? ` · target ${fmt(row.target)}` : ""}{row.values.length > 1 ? ` · ${row.values.map((v) => `${v.person} ${fmt(v.value)}`).join(" · ")}` : ""}
                <Link href={`${OVERVIEW}/${row.id}`} className="ml-2 underline hover:text-foreground">open</Link>
              </p>
              {row.description && <p className="text-sm text-foreground/85">{row.description}</p>}
              <ul className="space-y-0.5 font-mono text-xs" aria-label="Definition">
                {row.lines.length ? row.lines.map((l, k) => (
                  <li key={k} className={cn("rounded px-1", other && !otherLines.has(l) ? "bg-amber-400/25 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200" : "text-foreground/80")}
                    title={other && !otherLines.has(l) ? `not in ${other.name}` : undefined}>{l}</li>
                )) : <li className="italic text-muted-foreground">empty</li>}
              </ul>
            </>
          )}
        </div>
        <div className="flex h-[70vh] items-center justify-center overflow-hidden rounded-xl bg-muted/50">
          {p ? (
            // eslint-disable-next-line @next/next/no-img-element -- MinIO medium variant (1200 px)
            <img src={p.viewUrl} alt={p.fileName} className="max-h-full max-w-full object-contain" data-testid={`template-compare-photo-${s}`} />
          ) : row ? (
            <TemplateTextCover strand={row.strand} lines={row.lines} big className="items-start justify-center" />
          ) : null}
        </div>
        {photos.length > 0 && (
          <div className="flex items-center gap-1.5">
            <ul className="flex min-w-0 flex-1 gap-1 overflow-x-auto pb-1">
              {photos.map((ph, k) => (
                <li key={ph.mediaItemId} className="relative shrink-0">
                  <button type="button" onClick={() => setI(k)} aria-label={`Show ${ph.fileName}`} aria-current={k === i ? "true" : undefined}
                    className={cn("block overflow-hidden rounded border-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", k === i ? "border-sky-400" : "border-transparent opacity-70 hover:opacity-100")}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- MinIO thumbnails */}
                    <img src={ph.url} alt="" className="h-14 w-14 object-cover" loading="lazy" />
                  </button>
                  {ph.favorite && <Star size={10} className="absolute right-0.5 top-0.5 text-amber-300 drop-shadow" fill="currentColor" aria-label="favourite" />}
                </li>
              ))}
            </ul>
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{i + 1}/{photos.length}</span>
            {p?.sessionId && (
              <Link href={`/sessions/${p.sessionId}?photo=${p.mediaItemId}`} title="Open in session" aria-label="Open in session" className="shrink-0 rounded p-1 text-muted-foreground hover:bg-white/10 hover:text-foreground">
                <ExternalLink size={14} />
              </Link>
            )}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-3" data-testid="template-compare">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={OVERVIEW} className="inline-flex items-center gap-0.5 text-xs text-muted-foreground hover:text-foreground"><ChevronLeft size={14} /> Templates</Link>
        <h1 className="text-lg font-semibold">Compare</h1>
        <span className="text-xs text-muted-foreground">←/→ left photo · Shift+←/→ right photo · amber = not in the other</span>
        <button type="button" onClick={() => { if (a && b) { setIa(ib); setIb(ia); router.replace(compareHref(b.id, a.id)); } }} disabled={!a || !b}
          className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-md border border-white/15 px-2.5 text-xs hover:bg-white/10 disabled:opacity-40">
          <ArrowLeftRight size={13} /> Swap sides
        </button>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {side(a, b, pa, ia, setIa, "a")}
        {side(b, a, pb, ib, setIb, "b")}
      </div>
    </div>
  );
}
