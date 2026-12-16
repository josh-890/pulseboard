"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { PORT_GROUPS, usePortGroups, type Closeness } from "./description-port-groups";
import { DescriptionPortGroupToggles } from "./description-port-group-toggles";

/** One choice: a port (when the drop was on a block) and a verb */
export type PickerEntry = { port: string; portName: string; closeness: Closeness; actionId: string; verb: string };

export type DescriptionGraphVerbPickerProps = {
  /** where the connection was dropped, in the canvas's pixels */
  at: { x: number; y: number };
  /** "Penis → Lina" or "Penis → Pussy" */
  title: string;
  entries: PickerEntry[];
  /** dropped on a block: the port is chosen here too (grouped g · i · ni); on a port: only the verb */
  choosePort: boolean;
  onPick: (e: PickerEntry) => void;
  onCancel: () => void;
};

// After a connection is dropped (S6c, 2026-12-16 — Blender's lazy connect / Houdini's input menu, decided with the user):
// on a port, the verbs possible between the two; on a block, "port · verb" for every port of it that fits, filtered by
// the port groups (g · i · ni). ↑↓ ⏎ or a click picks, Esc or a click elsewhere cancels.
export function DescriptionGraphVerbPicker({ at, title, entries, choosePort, onPick, onCancel }: DescriptionGraphVerbPickerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { shown, toggle } = usePortGroups();
  const visible = choosePort ? PORT_GROUPS.filter((g) => shown.has(g.id)).flatMap((g) => entries.filter((e) => e.closeness === g.id)) : entries;
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus();
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onCancel(); };
    window.addEventListener("pointerdown", away);
    return () => window.removeEventListener("pointerdown", away);
  }, [onCancel]);
  return (
    <div ref={ref} role="menu" aria-label={`Connect ${title}`} data-testid="graph-verb-picker"
      className="absolute z-20 max-h-80 min-w-44 overflow-y-auto rounded-md border border-white/20 bg-zinc-900 p-1 text-[12px] text-white shadow-xl"
      style={{ left: at.x, top: at.y }}
      onKeyDown={(e) => {
        const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? [])];
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCancel(); }
        if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
        if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
      }}>
      <p className="flex items-center gap-2 px-2 pb-1 pt-0.5 text-[10px] uppercase tracking-wide text-white/50">
        {title}
        {choosePort && <DescriptionPortGroupToggles shown={shown} onToggle={toggle} />}
      </p>
      {visible.map((e) => (
        <button key={`${e.port}|${e.actionId}`} type="button" role="menuitem" onClick={() => onPick(e)}
          className={cn("flex w-full gap-2 rounded px-2 py-1 text-left hover:bg-sky-500/30 focus:bg-sky-500/30 focus:outline-none")}>
          {choosePort && <span className="font-semibold">{e.portName}</span>}
          <span className={cn(choosePort && "text-white/70")}>{choosePort ? `· ${e.verb}` : e.verb}</span>
        </button>
      ))}
      {!visible.length && <p className="px-2 py-1 text-[11px] text-white/50">No port in the groups shown — switch one on above</p>}
    </div>
  );
}
