"use client";

import { useRef } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { Link2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GraphTemplate } from "./description-graph";

export type TemplateNodeData = { template: GraphTemplate; ghost: boolean; selected: boolean; onSelect: () => void; onRemove: () => void; onDive: () => void };
export type TemplateFlowNode = Node<TemplateNodeData, "template">;

// A block that spans people, masked (S6b, 2026-12-16 — Simulink's masked subsystem): one node on the lines with its name,
// 🔗 when it comes from a template, and its key parameters; the giving ports run into it, it runs into the receiving ones.
// Diving in to its verbs comes with S6d.
export function DescriptionGraphTemplateNode({ data }: NodeProps<TemplateFlowNode>) {
  const t = data.template;
  // a double click is two clicks within 400 ms on it, by the time the browser took them in (event.timeStamp) — not when
  // the handler runs: the first click's re-render may hold the second back (over a second in development, 2026-12-16)
  const last = useRef(-Infinity);
  const click = (at: number) => {
    if (at - last.current < 400) { last.current = -Infinity; data.onDive(); return; }
    last.current = at;
    data.onSelect();
  };

  return (
    <div className={cn("relative w-[170px] cursor-pointer rounded-md border-2 border-violet-300/70 bg-violet-950/90 px-2 py-1.5 text-[11px] text-white shadow-lg", data.ghost && "opacity-70", data.selected && "ring-2 ring-sky-300")}
      data-testid={`graph-template-${t.name}`} onClick={(e) => { e.stopPropagation(); click(e.timeStamp); }} onDoubleClick={(e) => { e.stopPropagation(); last.current = -Infinity; data.onDive(); }}
      title="Click: its parameters on the left · double-click or Tab: inside it · Del removes it">
      <Handle id="in" type="source" position={Position.Left} isConnectable={false} className="!h-2.5 !w-2.5 !rounded-[2px] !border !border-white/70 !bg-zinc-800" />
      <div className="flex items-center gap-1 font-semibold">
        {t.templateId && <Link2 size={12} className="shrink-0 text-violet-200" aria-label="from a template" />}
        <span className="truncate">{t.name}</span>
        <span className="ml-auto text-[10px] font-normal text-white/55">{t.indexes.length}×</span>
        <button type="button" onClick={(e) => { e.stopPropagation(); data.onRemove(); }} aria-label={`Remove ${t.name}`} title="Remove the block and its sentences"
          className="nodrag rounded p-0.5 text-white/50 hover:bg-red-500/30 hover:text-white"><X size={11} /></button>
      </div>
      {t.params.length > 0 && <div className="mt-0.5 truncate text-[10px] text-violet-100/80" title={t.params.join(" · ")}>{t.params.join(" · ")}</div>}
      <Handle id="out" type="source" position={Position.Right} isConnectable={false} className="!h-2.5 !w-2.5 !rounded-[2px] !border !border-white/70 !bg-zinc-800" />
    </div>
  );
}
