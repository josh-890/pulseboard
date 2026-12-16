"use client";

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { cn } from "@/lib/utils";
import { IntensityValue } from "@/components/intensity/intensity-value";
import type { GraphPerson, GraphPort } from "./description-graph";

export type PersonNodeData = { person: GraphPerson; dot: string; head: string; max: number; ghost: boolean };
export type PersonFlowNode = Node<PersonNodeData, "person">;

const BADGE: Record<string, string> = {
  mood: "border-violet-300/50 text-violet-100",
  abuse: "border-red-400/60 text-red-200",
  mark: "border-amber-300/50 text-amber-100",
  pose: "border-white/25 text-white/70",
};

/** A port's handle: one per port, reachable from either end (the canvas runs in loose connection mode) */
function PortHandle({ port, position }: { port: GraphPort; position: Position }) {
  return (
    <Handle id={port.id} type="source" position={position} isConnectable={false}
      className={cn("!h-2.5 !w-2.5 !rounded-[2px] !border !border-white/70", port.shown ? "!bg-white" : "!bg-zinc-800")} />
  );
}

function PortLabel({ port, align }: { port: GraphPort; align: "left" | "right" }) {
  return (
    <span className={cn("truncate", align === "right" && "text-right", port.focus && "rounded px-1 ring-2 ring-sky-300")} title={port.focus ? `${port.name} — the photo's focus` : port.name}>
      {port.name}
    </span>
  );
}

// A person as a block (S6b, 2026-12-16 — the user's sketch, a Simulink subsystem): her name and colour on top, her flags
// lit (aroused) and badges (mood, abuse, marks, pose); inside, what she shows (a state of her port, with its modifiers)
// and her personal blocks; her ports on their fixed sides — receiving left, giving right, dual below; the derived acts
// as the status line (Node-RED).
export function DescriptionGraphPersonNode({ data }: NodeProps<PersonFlowNode>) {
  const { person: p, dot, head, max, ghost } = data;
  const left = p.ports.filter((x) => x.side === "LEFT");
  const right = p.ports.filter((x) => x.side === "RIGHT");
  const bottom = p.ports.filter((x) => x.side === "BOTTOM");
  // a row per port on the taller side; none when all its ports sit below (a man with only his penis in use)
  const rows = Math.max(left.length, right.length, bottom.length ? 0 : 1);
  return (
    <div className={cn("w-[236px] rounded-md border bg-zinc-900/95 text-[11px] text-white shadow-lg", p.kind === "someone" ? "border-dashed border-white/40" : "border-white/25", ghost && "opacity-70")}
      data-testid={`graph-person-${p.key}`}>
      <div className={cn("flex items-center gap-1.5 rounded-t-md border-b px-2 py-1.5", head)}>
        <span className={cn("h-2 w-2 shrink-0 rounded-full", dot)} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-[12px] font-semibold">{p.kind === "someone" ? "someone (not in the picture)" : p.label}</span>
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
      {rows > 0 && <div className="grid grid-cols-2 py-1">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="contents">
            <div className="relative flex h-6 items-center pl-3 pr-1 text-white/85">{left[i] && <><PortHandle port={left[i]!} position={Position.Left} /><PortLabel port={left[i]!} align="left" /></>}</div>
            <div className="relative flex h-6 items-center justify-end pl-1 pr-3 text-white/85">{right[i] && <><PortLabel port={right[i]!} align="right" /><PortHandle port={right[i]!} position={Position.Right} /></>}</div>
          </div>
        ))}
      </div>}
      {p.status.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 border-t border-white/10 px-2 py-1 text-[10px] text-white/70" title="what it derives">
          {p.status.map((s, i) => <span key={i} className="inline-flex items-center gap-1">{s.strand}{s.step ? ` ${s.step}` : ""} <IntensityValue value={s.value} max={max} className="text-[10px]" /></span>)}
        </div>
      )}
      {bottom.length > 0 && (
        <div className="flex justify-center gap-6 border-t border-white/10 pt-1">
          {bottom.map((b) => <div key={b.id} className="relative flex h-6 flex-col items-center text-white/85"><PortLabel port={b} align="left" /><PortHandle port={b} position={Position.Bottom} /></div>)}
        </div>
      )}
    </div>
  );
}
