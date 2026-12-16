"use client";

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { GraphPerson, GraphPort } from "./description-graph";
import { PORT_GROUPS, usePortGroups, type Closeness } from "./description-port-groups";
import { DescriptionPortGroupToggles } from "./description-port-group-toggles";

export type PersonNodeData = {
  person: GraphPerson; dot: string; head: string; max: number; ghost: boolean;
  /** while dragging: the ports that can take (or give) it */
  lit: Set<string>;
  /** a connection is being dragged — the rest dims */
  dragging: boolean;
  /** while dragging: this block can take (or give) it — drop on it to pick the port */
  target: boolean;
  selected: boolean;
  selectedPort: string | null;
  /** the ports "+" can pin on the block (not on it yet) */
  addable: { id: string; name: string; side: GraphPort["side"]; closeness: Closeness }[];
  onSelect: () => void;
  onSelectPort: (id: string) => void;
  onAddPort: (id: string) => void;
};
export type PersonFlowNode = Node<PersonNodeData, "person">;

const BADGE: Record<string, string> = {
  mood: "border-violet-300/50 text-violet-100",
  abuse: "border-red-400/60 text-red-200",
  mark: "border-amber-300/50 text-amber-100",
  pose: "border-white/25 text-white/70",
};
const SIDE: Record<GraphPort["side"], string> = { LEFT: "receives", RIGHT: "gives", BOTTOM: "both" };

// A person as a block (S6b/c, 2026-12-16 — the user's sketch, a Simulink subsystem): her name and colour on top, her flags
// lit (aroused) and badges (mood, abuse, marks, pose); inside, what she shows and her personal blocks; her ports on their
// fixed sides — receiving left, giving right, dual below; the derived acts as the status line (Node-RED). A port is a
// handle: drag from it to another (only the ones that fit light up); click a port or the header to edit it on the left.
export function DescriptionGraphPersonNode({ data }: NodeProps<PersonFlowNode>) {
  const { person: p, dot, head, max, ghost, lit, dragging, target, selected, selectedPort, addable, onSelect, onSelectPort, onAddPort } = data;
  const left = p.ports.filter((x) => x.side === "LEFT");
  const right = p.ports.filter((x) => x.side === "RIGHT");
  const bottom = p.ports.filter((x) => x.side === "BOTTOM");
  // a row per port on the taller side; none when all its ports sit below (a man with only his penis in use)
  const rows = Math.max(left.length, right.length, bottom.length ? 0 : 1);
  // which groups "Add a port" lists — remembered per browser, the same in every menu
  const { shown, toggle: toggleGroup } = usePortGroups();

  const handle = (port: GraphPort, position: Position) => (
    <Handle id={port.id} type="source" position={position}
      className={cn("!h-3 !w-3 !rounded-[3px] !border transition-colors duration-150",
        lit.has(port.id) ? "!border-sky-200 !bg-sky-400 ring-2 ring-sky-300/70" : port.shown ? "!border-white/70 !bg-white" : "!border-white/70 !bg-zinc-800")} />
  );
  const label = (port: GraphPort, align: "left" | "right" | "center") => (
    <button type="button" onClick={(e) => { e.stopPropagation(); onSelectPort(port.id); }}
      className={cn("nodrag max-w-full truncate rounded px-1 hover:bg-white/10", align === "right" && "text-right",
        port.focus && "ring-2 ring-sky-300", selectedPort === port.id && "bg-sky-500/35 text-white", lit.has(port.id) && "font-semibold text-sky-200",
        dragging && !lit.has(port.id) && "opacity-40")}
      title={`${port.name}${port.focus ? " — the photo's focus" : ""} · click: its properties · drag its handle to connect`} data-testid={`graph-port-${port.name}`}>
      {port.name}
    </button>
  );

  return (
    <div className={cn("w-[236px] rounded-md border bg-zinc-900/95 text-[11px] text-white shadow-lg", p.kind === "someone" ? "border-dashed border-white/40" : "border-white/25",
      selected && "ring-2 ring-sky-300", ghost && "opacity-70",
      // while dragging: a block that can take it glows — drop on it, then pick the port
      dragging && (target ? "ring-2 ring-sky-400 shadow-[0_0_18px_rgba(56,189,248,0.45)]" : "opacity-45"))} data-testid={`graph-person-${p.key}`} data-target={target || undefined}>
      <div className={cn("flex items-center gap-1.5 rounded-t-md border-b px-2 py-1.5", head)}>
        <button type="button" onClick={(e) => { e.stopPropagation(); onSelect(); }} className="nodrag flex min-w-0 flex-1 items-center gap-1.5 text-left" title="Her flags, badges and states — on the left">
          <span className={cn("h-2 w-2 shrink-0 rounded-full", dot)} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-[12px] font-semibold">{p.kind === "someone" ? "someone (not in the picture)" : p.label}</span>
        </button>
        {addable.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="nodrag rounded p-0.5 text-white/70 hover:bg-white/15 hover:text-white" aria-label={`Add a port to ${p.label}`} title="Add a port — then drag from it">
                <Plus size={13} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="dark z-[120] max-h-72 overflow-y-auto border-white/15 bg-zinc-900 text-white">
              <DropdownMenuLabel className="flex items-center gap-1.5 text-xs">
                Add a port
                <DescriptionPortGroupToggles shown={shown} onToggle={toggleGroup} />
              </DropdownMenuLabel>
              {PORT_GROUPS.filter((g) => shown.has(g.id)).flatMap((g) => addable.filter((a) => a.closeness === g.id).map((a) => (
                <DropdownMenuItem key={a.id} onSelect={() => onAddPort(a.id)} className="text-xs">{a.name} <span className="ml-auto text-white/50">{SIDE[a.side]}</span></DropdownMenuItem>
              )))}
              {!addable.some((a) => shown.has(a.closeness)) && <p className="px-2 py-1 text-[11px] text-white/50">No port in the groups shown — switch one on above</p>}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {(p.flags.length > 0 || p.badges.length > 0) && (
        <div className="flex flex-wrap gap-1 border-b border-white/10 px-2 py-1">
          {p.flags.map((f) => <span key={f} className="rounded bg-rose-500/70 px-1.5 text-[10px] font-semibold" title={`${f} — on`}>{f}</span>)}
          {p.badges.map((b, i) => <span key={i} className={cn("rounded border px-1.5 text-[10px]", BADGE[b.kind])} title={b.kind}>{b.text}</span>)}
        </div>
      )}
      {p.rows.length > 0 && (
        <ul className="space-y-0.5 border-b border-white/10 px-2 py-1">
          {p.rows.map((r, i) => r.kind === "block"
            ? <li key={`b${i}`} className="truncate text-[10px] font-semibold uppercase tracking-wide text-white/60" title="a block of hers">▾ {r.name}</li>
            : (
              <li key={`s${i}`} className={cn("truncate rounded px-1", r.changed ? "bg-amber-400/20 text-amber-100" : "text-white/90")} title={[r.port, r.grade, ...r.mods].filter(Boolean).join(" · ")}>
                <b className="font-semibold">{r.port}</b> {r.grade}{r.mods.length ? <span className="text-white/60"> · {r.mods.join(" · ")}</span> : null}
              </li>
            ))}
        </ul>
      )}
      {rows > 0 && (
        <div className="grid grid-cols-2 py-1">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="contents">
              <div className="relative flex h-6 min-w-0 items-center pl-2.5 pr-1 text-white/85">{left[i] && <>{handle(left[i]!, Position.Left)}{label(left[i]!, "left")}</>}</div>
              <div className="relative flex h-6 min-w-0 items-center justify-end pl-1 pr-2.5 text-white/85">{right[i] && <>{label(right[i]!, "right")}{handle(right[i]!, Position.Right)}</>}</div>
            </div>
          ))}
        </div>
      )}
      {p.status.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 border-t border-white/10 px-2 py-1 text-[10px] text-white/70" title="what it derives">
          {p.status.map((s, i) => <span key={i} className="inline-flex items-center gap-1">{s.strand}{s.step ? ` ${s.step}` : ""} <IntensityValue value={s.value} max={max} className="text-[10px]" /></span>)}
        </div>
      )}
      {bottom.length > 0 && (
        <div className="flex justify-center gap-6 border-t border-white/10 pt-1">
          {bottom.map((b) => <div key={b.id} className="relative flex h-7 flex-col items-center text-white/85">{label(b, "center")}{handle(b, Position.Bottom)}</div>)}
        </div>
      )}
    </div>
  );
}
