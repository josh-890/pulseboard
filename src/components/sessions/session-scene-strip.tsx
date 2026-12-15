"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Clapperboard, Plus } from "lucide-react";
import { assignPhotosToSceneAction, getSessionScenesAction } from "@/lib/actions/session-scene-actions";
import { intensityColor } from "@/lib/intensity";
import { cn } from "@/lib/utils";
import { SessionSceneInspector } from "./session-scene-inspector";

type Scenes = Extract<Awaited<ReturnType<typeof getSessionScenesAction>>, { success: true }>["data"];

export type SessionSceneStripProps = {
  sessionId: string;
  /** The photos selected in the gallery — "→ Szene" moves them */
  selectedIds: Set<string>;
  /** The gallery shows only these photos (a Szene chosen), or all (null) */
  onFilter: (mediaItemIds: string[] | null) => void;
  onAssigned?: () => void;
  /** The tenant's scale top — the peak colours */
  max?: number;
};

const fmt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };

// The Szenen of a session (scene-description S4d, decided 2026-12-14/15): a chip per Szene above the gallery — number ·
// name · photos · who · the peak per woman; a chip filters the gallery and opens its inspector; selected photos go
// "→ Szene n" or "→ new Szene". Only Szene 1 and nothing set: a quiet "+ Szene".
export function SessionSceneStrip({ sessionId, selectedIds, onFilter, onAssigned, max = 10 }: SessionSceneStripProps) {
  const [data, setData] = useState<Scenes | null>(null);
  // the Szene open, by its number (Szene 1 gets its id when first opened)
  const [open, setOpen] = useState<number | null>(null);
  const load = useCallback(() => getSessionScenesAction(sessionId).then((r) => { if (r.success) setData(r.data); }), [sessionId]);
  useEffect(() => { void load(); }, [load]);

  if (!data) return null;
  const only = data.scenes.length === 1;
  const first = data.scenes[0]!;
  const quiet = only && !first.absent.length && !first.publicId && !first.played.length && !Object.keys(first.moods).length && !Object.keys(first.marks).length && !first.hasDescription;
  const label = (w: string) => data.women.find((x) => x.id === w)?.label.replace(/\s*\(.*\)$/, "") ?? "?";

  const choose = (n: number | null) => {
    setOpen(n);
    const s = data.scenes.find((x) => x.number === n);
    onFilter(s && !only ? s.mediaItemIds : null);
  };
  const assign = async (sceneId: string) => {
    if (!selectedIds.size) return;
    const name = sceneId === "new" ? prompt("Name of the new Szene (optional)") ?? undefined : undefined;
    const r = await assignPhotosToSceneAction(sessionId, [...selectedIds], sceneId, name);
    if (!r.success) { toast.error(r.error); return; }
    toast.success(`${selectedIds.size} photo${selectedIds.size === 1 ? "" : "s"} → ${sceneId === "new" ? "a new Szene" : `Szene ${data.scenes.find((s) => s.id === sceneId)?.number}`}`);
    await load();
    onAssigned?.();
  };

  return (
    <div className="mb-3 flex flex-wrap items-center gap-1.5" data-testid="scene-strip">
      <Clapperboard size={14} className="text-muted-foreground" aria-hidden="true" />
      {quiet && !selectedIds.size ? (
        <button type="button" onClick={() => choose(1)} title="Szenen: parts of the session with their own frames — mark photos and move them into a new Szene"
          className="rounded-full border border-dashed border-white/20 px-2.5 py-0.5 text-xs text-muted-foreground hover:border-white/40 hover:text-foreground">
          + Szene
        </button>
      ) : (
        data.scenes.map((s) => {
          const isOpen = open === s.number;
          const who = [...data.women.filter((w) => !s.absent.some((a) => "w" in a && a.w === w.id)).map((w) => label(w.id)),
            ...data.men.filter((m) => !s.absent.some((a) => "m" in a && a.m === m.position)).map((m) => `M${m.position}`)];
          return (
            <button key={s.id} type="button" aria-pressed={isOpen} onClick={() => choose(isOpen ? null : s.number)} data-testid={`scene-chip-${s.number}`}
              title={`Szene ${s.number}${s.name ? ` · ${s.name}` : ""} — ${s.photos} photos · ${who.join(", ")}`}
              className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isOpen ? "border-primary/60 bg-primary/15 text-foreground" : "border-white/15 text-muted-foreground hover:bg-white/10 hover:text-foreground")}>
              <span className="font-semibold">Szene {s.number}</span>
              {s.name && <span className="max-w-28 truncate">{s.name}</span>}
              <span className="tabular-nums opacity-70">· {s.photos}</span>
              <span className="max-w-40 truncate opacity-70">· {who.join("+")}</span>
              {Object.entries(s.peaks).map(([w, v]) => (
                <span key={w} className="rounded px-1 font-mono text-[10px] text-black" style={{ background: intensityColor(v, max) }} title={`${label(w)} ${fmt(v)}`}>{fmt(v)}</span>
              ))}
            </button>
          );
        })
      )}
      {selectedIds.size > 0 && (
        <span className="ml-2 inline-flex items-center gap-1 text-xs">
          <span className="text-muted-foreground">{selectedIds.size} selected →</span>
          {data.scenes.map((s) => (
            <button key={s.id} type="button" onClick={() => assign(s.id)} className="rounded border border-white/15 px-1.5 py-0.5 hover:bg-white/10">Szene {s.number}</button>
          ))}
          <button type="button" onClick={() => assign("new")} className="inline-flex items-center gap-0.5 rounded border border-primary/40 px-1.5 py-0.5 text-primary hover:bg-primary/10">
            <Plus size={11} /> new Szene
          </button>
        </span>
      )}
      {open != null && data.scenes.some((s) => s.number === open) && (
        <SessionSceneInspector sessionId={sessionId} scenes={data} sceneId={data.scenes.find((s) => s.number === open)!.id} max={max}
          onClose={() => choose(null)} onChanged={async (deleted) => { await load(); if (deleted) choose(null); onAssigned?.(); }} />
      )}
    </div>
  );
}
