"use client";

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { cn } from "@/lib/utils";

export type ObjectNodeData = { label: string; sits: boolean; ghost: boolean };
export type ObjectFlowNode = Node<ObjectNodeData, "object">;

// What acts with nobody giving it (S6, 2026-12-16): an object that sits (clamps on her nipples, a plug) or something
// unnamed — a small node beside its target, its line into the port like any other.
export function DescriptionGraphObjectNode({ data }: NodeProps<ObjectFlowNode>) {
  return (
    <div className={cn("relative rounded-full border border-dashed border-white/40 bg-zinc-900/95 px-2 py-0.5 text-[11px] text-white/85 shadow", data.ghost && "opacity-70")}
      data-testid="graph-object" title={data.sits ? "sits — on every photo of the Szene" : "nobody gives it — an object"}>
      {data.sits && <span aria-hidden="true">📌 </span>}{data.label}
      <Handle id="out" type="source" position={Position.Right} isConnectable={false} className="!h-2 !w-2 !rounded-full !border !border-white/60 !bg-zinc-700" />
    </div>
  );
}
