"use client";

import { useState } from "react";
import { ChevronRight, Minus, Plus } from "lucide-react";
import { formatPoints } from "@/lib/intensity";
import type { SessionManInfo } from "@/lib/services/intensity-service";
import { cn } from "@/lib/utils";

export type MenOnCameraFieldProps = {
  /** As said — null: not said */
  value: number | null;
  /** Assumed while not said: one where an act with a man is ticked, else none */
  assumed?: number;
  onChange: (men: number | null) => void;
  /** The viewer is always dark */
  dark?: boolean;
  /**
   * Each man told apart (2026-12-03): with these the row unfolds — per man a
   * note ("the blond one") and his relation to the women
   */
  men?: SessionManInfo[];
  /** The Relation group's extras — a man's relation is one of them */
  relations?: { id: string; name: string; points: number }[];
  onMan?: (position: number, patch: { note?: string | null; relationExtraId?: string | null }) => void;
};

// Men on camera in a session (2026-12-01): men are not recorded as people, so
// the session says how many there are — it suggests the column (Partner,
// Group) and whom a partner act is with (Woman / Man). + from “not said” counts
// on from what is assumed; − below 0 clears it again.
export function MenOnCameraField({ value, assumed = 0, onChange, dark, men, relations, onMan }: MenOnCameraFieldProps) {
  const shown = value ?? assumed;
  const [open, setOpen] = useState(false);
  const unfolds = !!onMan && (value ?? 0) > 0;
  const button = cn(
    "flex h-5 w-5 items-center justify-center rounded transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 disabled:opacity-30",
    dark ? "text-white/60 hover:bg-white/10 hover:text-white focus-visible:ring-white/60" : "text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring",
  );
  const told = (men ?? []).filter((m) => m.note || m.relationExtraId).length;
  return (
    <div className="space-y-1" data-testid="men-on-camera">
    <div className={cn("inline-flex items-center gap-1.5 text-[11px]", dark ? "text-white/60" : "text-muted-foreground")}>
      {unfolds ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label="Men on camera — notes and relation"
          className="inline-flex items-center gap-0.5 rounded hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronRight size={12} aria-hidden className={cn("transition-transform duration-150", open && "rotate-90")} />
          Men on camera
        </button>
      ) : (
        <span>Men on camera</span>
      )}
      <span className={cn("inline-flex items-center rounded-md p-0.5", dark ? "bg-white/10" : "bg-muted")}>
        <button type="button" className={button} onClick={() => onChange(value === null ? null : value === 0 ? null : value - 1)} disabled={value === null} aria-label="One man fewer">
          <Minus size={11} aria-hidden />
        </button>
        <span
          className={cn("min-w-5 text-center tabular-nums", value === null ? "italic opacity-60" : dark ? "text-white" : "text-foreground")}
          aria-label={value === null ? `Men on camera not said — counted as ${assumed}` : `${value} men on camera`}
          title={value === null ? `Not said — counted as ${assumed}${assumed ? " (an act with a man is ticked)" : ""}` : undefined}
        >
          {value === null ? `${shown}?` : value}
        </span>
        <button type="button" className={button} onClick={() => onChange((value ?? assumed) + 1)} aria-label="One man more">
          <Plus size={11} aria-hidden />
        </button>
      </span>
      {unfolds && !open && told > 0 && (
        <span className="truncate opacity-80">
          {(men ?? [])
            .filter((m) => m.note || m.relationExtraId)
            .map((m) => `M${m.position}${m.note ? ` ${m.note}` : ""}${m.relationExtraId ? ` · ${relations?.find((r) => r.id === m.relationExtraId)?.name ?? "?"}` : ""}`)
            .join(", ")}
        </span>
      )}
    </div>
    {unfolds && open && (
      <ul className="space-y-1 pl-4" aria-label="Men on camera">
        {Array.from({ length: value ?? 0 }, (_, i) => i + 1).map((n) => {
          const m = men?.find((x) => x.position === n);
          return (
            <li key={n} className="space-y-1 text-[11px]" data-testid="session-man">
              <div className="flex items-center gap-1.5">
              <span className="w-6 shrink-0 font-medium">M{n}</span>
              <input
                key={`${n}-${m?.note ?? ""}`}
                defaultValue={m?.note ?? ""}
                maxLength={60}
                placeholder="note — e.g. the blond one"
                aria-label={`Note on M${n}`}
                onBlur={(e) => {
                  const note = e.currentTarget.value.trim() || null;
                  if (note !== (m?.note ?? null)) onMan?.(n, { note });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                className="bg-background/60 h-6 min-w-0 flex-1 rounded border border-white/15 px-1.5 focus:outline-none focus:ring-1 focus:ring-ring"
              />
              </div>
              <div role="radiogroup" aria-label={`Relation of M${n}`} className="flex flex-wrap gap-1 pl-7">
                {[{ id: null, name: "—", points: null as number | null }, ...(relations ?? [])].map((r) => {
                  const on = (m?.relationExtraId ?? null) === r.id;
                  return (
                    <button
                      key={r.id ?? "none"}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={`M${n} ${r.id ? r.name : "no relation"}`}
                      onClick={() => !on && onMan?.(n, { relationExtraId: r.id })}
                      className={cn(
                        "rounded-full border px-1.5 py-px transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        on ? "border-primary/60 bg-primary/20 text-foreground" : "border-white/15 hover:border-white/30 hover:text-foreground",
                      )}
                    >
                      {r.name}
                      {r.points !== null && <span className="ml-0.5 tabular-nums opacity-70">{formatPoints(r.points)}</span>}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    )}
    </div>
  );
}
