"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export type DescriptionGraphVerbPickerProps = {
  /** where the connection was dropped, in the canvas's pixels */
  at: { x: number; y: number };
  /** "Penis → Pussy" */
  title: string;
  verbs: { id: string; name: string }[];
  onPick: (actionId: string) => void;
  onCancel: () => void;
};

// After a connection is dropped (S6c, 2026-12-16 — decided: only the verbs possible between the two ports): a small menu
// at the drop point; ↑↓ ⏎ or a click picks, Esc or a click elsewhere cancels.
export function DescriptionGraphVerbPicker({ at, title, verbs, onPick, onCancel }: DescriptionGraphVerbPickerProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onCancel(); };
    window.addEventListener("pointerdown", away);
    return () => window.removeEventListener("pointerdown", away);
  }, [onCancel]);
  return (
    <div ref={ref} role="menu" aria-label={`Verb for ${title}`} data-testid="graph-verb-picker"
      className="absolute z-20 min-w-36 rounded-md border border-white/20 bg-zinc-900 p-1 text-[12px] text-white shadow-xl"
      style={{ left: at.x, top: at.y }}
      onKeyDown={(e) => {
        const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCancel(); }
        if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
        if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
      }}>
      <p className="px-2 pb-1 pt-0.5 text-[10px] uppercase tracking-wide text-white/50">{title}</p>
      {verbs.map((v) => (
        <button key={v.id} type="button" role="menuitem" onClick={() => onPick(v.id)}
          className={cn("block w-full rounded px-2 py-1 text-left hover:bg-sky-500/30 focus:bg-sky-500/30 focus:outline-none")}>{v.name}</button>
      ))}
    </div>
  );
}
