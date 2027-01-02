"use client";

import { useState, type DragEvent } from "react";
import { acceptsSortDrag, draggedId } from "@/components/atlas/calibration-sort-thumb";
import type { ScaleAttributeView } from "@/lib/scale-calibration";
import { PORT_STRAIN } from "@/lib/scale-strain";
import { cn } from "@/lib/utils";

export type BeyondPick = { id: string; port: "VP" | "VA"; strain: number; portLevel: number | null };

export type CalibrationSortBeyondProps = {
  attributes: ScaleAttributeView[];
  /** the photo the picker is for (dropped here, or the chosen one via the button / N) */
  target: { id: string; levels: Record<string, number> } | null;
  open: boolean;
  onOpen: (id: string | null) => void;
  onClose: () => void;
  onPick: (pick: BeyondPick) => void;
  busy: boolean;
};

const chipCls =
  "rounded-md border border-border px-1.5 py-0.5 font-mono text-[11px] transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none disabled:opacity-40";

// "n.a. — strain 2+" (2027-01-02, with the user): Z is not graded from strain 2 at either opening, but a photo only
// leaves Z's reserve once that strain is set. Dropping it here asks for the reason — which opening and how strong —
// and saves the real strain (and the opening's level when it is still missing), so nothing new is stored.
export function CalibrationSortBeyond({ attributes, target, open, onOpen, onClose, onPick, busy }: CalibrationSortBeyondProps) {
  const [over, setOver] = useState(false);
  const [portLevel, setPortLevel] = useState<{ port: "VP" | "VA"; level: number } | null>(null);
  const attr = (k: string) => attributes.find((a) => a.key === k);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const id = draggedId(e);
    if (id) { setPortLevel(null); onOpen(id); }
  };

  return (
    <div
      data-testid="axis-sort-beyond"
      onDragOver={(e) => { if (!acceptsSortDrag(e)) return; e.preventDefault(); setOver(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={drop}
      className={cn("shrink-0 space-y-1 rounded-lg border border-dashed px-2 py-1.5 text-xs transition-colors motion-reduce:transition-none",
        over ? "border-rose-400/70 bg-rose-500/10" : "border-border")}
    >
      <div className="flex items-baseline gap-1.5">
        <span className="font-mono font-semibold">n.a.</span>
        <span className="min-w-0 flex-1 font-medium">strain 2+ — Z not graded</span>
        {!open && (
          <button type="button" disabled={!target || busy} onClick={() => { setPortLevel(null); onOpen(target?.id ?? null); }} className={chipCls} title="Set the strain of the chosen photo (N)" data-testid="axis-sort-beyond-open">
            N
          </button>
        )}
      </div>
      {!open ? (
        <p className="text-muted-foreground text-[11px] leading-snug">Drop a photo here (or N) when the opening is clearly pulled or something is in her (strain 2+) — set that strain and it leaves Z. A light pull or pose alone (strain 0–1) keeps Z: sort it into a level.</p>
      ) : target ? (
        <div className="space-y-1" role="group" aria-label="Which opening, how strong">
          {(["VP", "VA"] as const).map((port) => {
            const strainKey = PORT_STRAIN[port];
            const has = target.levels[port] !== undefined && target.levels[port] > 0;
            const chosenPort = portLevel?.port === port ? portLevel.level : null;
            const portLevels = (attr(port)?.levels ?? []).filter((l) => l.ordinal > 0);
            return (
              <div key={port} className="flex flex-wrap items-center gap-1" data-testid={`axis-sort-beyond-${port}`}>
                <span className="w-7 font-mono">{strainKey}</span>
                {has || chosenPort != null ? (
                  (attr(strainKey)?.levels ?? []).filter((l) => l.ordinal >= 2).map(({ ordinal: s, name }) => {
                    return (
                      <button key={s} type="button" disabled={busy} className={chipCls} title={`${strainKey} ${s} ${name}`} data-testid={`axis-sort-beyond-${strainKey}-${s}`}
                        onClick={() => onPick({ id: target.id, port, strain: s, portLevel: has ? null : chosenPort })}>
                        {s} <span className="font-sans text-muted-foreground">{name}</span>
                      </button>
                    );
                  })
                ) : (
                  <>
                    <span className="text-muted-foreground text-[11px]">{port} first:</span>
                    {portLevels.map((l) => (
                      <button key={l.ordinal} type="button" disabled={busy} className={chipCls} title={`${port} ${l.ordinal} ${l.name}`} data-testid={`axis-sort-beyond-${port}-${l.ordinal}`}
                        onClick={() => setPortLevel({ port, level: l.ordinal })}>
                        {l.ordinal}
                      </button>
                    ))}
                  </>
                )}
              </div>
            );
          })}
          <button type="button" onClick={() => { setPortLevel(null); onClose(); }} className="text-muted-foreground text-[11px] underline-offset-2 hover:underline">
            Cancel (Esc)
          </button>
        </div>
      ) : null}
    </div>
  );
}
