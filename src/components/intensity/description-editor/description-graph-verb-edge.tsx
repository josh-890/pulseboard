"use client";

import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, Position, useInternalNode, type Edge, type EdgeProps } from "@xyflow/react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GraphVerb } from "./description-graph";

export type VerbEdgeData = { verb: GraphVerb; ghost: boolean; selected: boolean; onSelect: () => void; onRemove: () => void };
export type VerbFlowEdge = Edge<VerbEdgeData, "verb">;

const OUT = 18;
const step = (p: Position) => (p === Position.Left ? [-OUT, 0] : p === Position.Right ? [OUT, 0] : p === Position.Top ? [0, -OUT] : [0, OUT]);

/** A loop around her own block (a sentence on herself, the sketch's feedback line): out of the source, below the block,
 * into the target. Returns the path and the point its verb block sits on. */
function loopPath(sx: number, sy: number, sp: Position, tx: number, ty: number, tp: Position, bottom: number, lane: number): [string, number, number] {
  const [sdx, sdy] = step(sp);
  const [tdx, tdy] = step(tp);
  const y = bottom + 26 + lane * 26;
  const a = [sx + sdx, sy + sdy], b = [tx + tdx, ty + tdy];
  return [`M ${sx} ${sy} L ${a[0]} ${a[1]} L ${a[0]} ${y} L ${b[0]} ${y} L ${b[0]} ${b[1]} L ${tx} ${ty}`, (a[0]! + b[0]!) / 2, y];
}

const endLabel = (x: number, y: number, p: Position): string => {
  const [dx, dy] = step(p);
  return `translate(-50%, -100%) translate(${x + dx * 2.2}px, ${y + dy * 1.4 - 3}px)`;
};

// A sentence as a line (S6b, 2026-12-16 — the user's sketch): the verb as a small block on it (its derived name above,
// the connection modifiers inside: grade, manners, result, fluid), the port modifiers at its ends (size and object at
// the giving port, depth and the port's extras at the receiving one). ● at an end = that side leads; a filled arrow =
// the receiving side leads. A fluid flows dashed; a changed sentence is amber, a suggested one faint.
export function DescriptionGraphVerbEdge({ id, source, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, markerEnd }: EdgeProps<VerbFlowEdge>) {
  const node = useInternalNode(source);
  const v = data!.verb;
  let path: string, lx: number, ly: number;
  if (v.self && node) {
    const bottom = node.internals.positionAbsolute.y + (node.measured.height ?? 0);
    [path, lx, ly] = loopPath(sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, bottom, v.index % 3);
  } else {
    [path, lx, ly] = getSmoothStepPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, borderRadius: 8, offset: 16 });
  }
  const stroke = v.changed ? "stroke-amber-300" : v.fluid ? "stroke-sky-300" : v.sits ? "stroke-white/45" : "stroke-white/75";
  const sourceLeads = v.leads === "SOURCE" || v.leads === "BOTH";
  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} className={cn("!stroke-[1.6]", stroke, (v.fluid || data!.ghost) && "[stroke-dasharray:5_4]")} />
      {sourceLeads && <circle cx={sourceX} cy={sourceY} r={4} className="fill-white" aria-label="leads" />}
      <EdgeLabelRenderer>
        <div className={cn("nodrag nopan pointer-events-auto absolute flex flex-col items-center", data!.ghost && "opacity-60")}
          style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)` }} data-testid="graph-verb">
          {v.name && <span className="mb-0.5 whitespace-nowrap rounded bg-zinc-950/80 px-1 text-[10px] font-semibold text-white">{v.name}</span>}
          <span className={cn("flex items-center rounded border bg-zinc-900 text-[11px] text-white", v.changed ? "border-amber-300" : "border-white/40", data!.selected && "ring-2 ring-sky-300")}>
            <button type="button" onClick={(e) => { e.stopPropagation(); data!.onSelect(); }} title="Its properties — on the left"
              className="whitespace-nowrap rounded-l py-0.5 pl-1.5 pr-1 hover:bg-zinc-800">
              {v.sits && <span title="sits — on every photo of the Szene">📌 </span>}
              {v.verb}{v.mods.length ? <span className="text-white/65"> · {v.mods.join(" · ")}</span> : null}
            </button>
            <button type="button" onClick={(e) => { e.stopPropagation(); data!.onRemove(); }} aria-label={`Remove ${v.name ?? v.verb}`} title="Remove this connection"
              className="self-stretch rounded-r border-l border-white/20 px-1 text-white/50 hover:bg-red-500/30 hover:text-white" data-testid="graph-verb-remove">
              <X size={11} />
            </button>
          </span>
        </div>
        {v.fromMods.length > 0 && (
          <div className="nodrag nopan pointer-events-none absolute whitespace-nowrap rounded bg-zinc-950/80 px-1 text-[10px] text-sky-100"
            style={{ transform: endLabel(sourceX, sourceY, sourcePosition) }}>{v.fromMods.join(" · ")}</div>
        )}
        {v.toMods.length > 0 && (
          <div className="nodrag nopan pointer-events-none absolute whitespace-nowrap rounded bg-zinc-950/80 px-1 text-[10px] text-sky-100"
            style={{ transform: endLabel(targetX, targetY, targetPosition) }}>{v.toMods.join(" · ")}</div>
        )}
      </EdgeLabelRenderer>
    </>
  );
}
