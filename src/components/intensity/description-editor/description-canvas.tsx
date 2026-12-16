"use client";

import { useMemo } from "react";
import { Background, ConnectionMode, Controls, MarkerType, ReactFlow, ReactFlowProvider, type Edge, type Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { DerivedView, DescriptionDraft, EditorData } from "@/lib/services/description-editor-service";
import { layoutGraph, toGraph } from "./description-graph";
import { personTone } from "./description-model";
import { DescriptionGraphPersonNode, type PersonFlowNode } from "./description-graph-person-node";
import { DescriptionGraphTemplateNode, type TemplateFlowNode } from "./description-graph-template-node";
import { DescriptionGraphVerbEdge, type VerbFlowEdge } from "./description-graph-verb-edge";

export type DescriptionCanvasProps = {
  data: EditorData;
  draft: DescriptionDraft;
  view: DerivedView | null;
  /** the sentences changed since the save (amber) */
  changed: Set<number>;
  /** a suggestion not taken yet: everything faint */
  ghost: boolean;
};

const nodeTypes = { person: DescriptionGraphPersonNode, template: DescriptionGraphTemplateNode };
const edgeTypes = { verb: DescriptionGraphVerbEdge };

// The node view (S6b, 2026-12-16 — the user's sketch, Simulink as the model): the description as blocks and lines,
// laid out by a fixed rule (men left, masked blocks between, women in the middle, someone at the edge) and never stored.
// It shows what the sentence list holds — the same draft; editing on the canvas follows (S6c).
export function DescriptionCanvas({ data, draft, view, changed, ghost }: DescriptionCanvasProps) {
  const { nodes, edges } = useMemo(() => {
    const g = toGraph(data, draft, view, changed);
    const pos = layoutGraph(g);
    const nodes: (PersonFlowNode | TemplateFlowNode)[] = [
      ...g.persons.map((p): PersonFlowNode => {
        const tone = personTone(data, p.ref);
        return { id: p.key, type: "person", position: pos.get(p.key) ?? { x: 0, y: 0 }, data: { person: p, dot: tone.dot, head: tone.head, max: data.max, ghost }, connectable: false };
      }),
      ...g.templates.map((t): TemplateFlowNode => ({ id: `t:${t.key}`, type: "template", position: pos.get(`t:${t.key}`) ?? { x: 0, y: 0 }, data: { template: t, ghost }, connectable: false })),
    ];
    const edges: Edge[] = [];
    for (const v of g.verbs) {
      if (v.template) continue; // drawn through its masked block
      if (!v.from || !v.from.port) continue; // nothing gives it (an object that sits) — shown in the list; S6c draws its source
      const arrow = v.leads === "TARGET" || v.leads === "BOTH" ? MarkerType.ArrowClosed : MarkerType.Arrow;
      edges.push({
        id: v.key, type: "verb", source: v.from.person, sourceHandle: v.from.port, target: v.to.person, targetHandle: v.to.port,
        markerEnd: { type: arrow, width: 16, height: 16, color: v.changed ? "#fcd34d" : v.fluid ? "#7dd3fc" : "#e4e4e7" },
        data: { verb: v, ghost },
      } satisfies VerbFlowEdge);
    }
    for (const t of g.templates) {
      t.inputs.forEach((e, i) => { if (e.port) edges.push({ id: `t:${t.key}:in:${i}`, source: e.person, sourceHandle: e.port, target: `t:${t.key}`, targetHandle: "in", type: "smoothstep", className: "[&_path]:!stroke-violet-300/70" }); });
      t.outputs.forEach((e, i) => { if (e.port) edges.push({ id: `t:${t.key}:out:${i}`, source: `t:${t.key}`, sourceHandle: "out", target: e.person, targetHandle: e.port, type: "smoothstep", markerEnd: { type: MarkerType.Arrow, color: "#c4b5fd" }, className: "[&_path]:!stroke-violet-300/70" }); });
    }
    return { nodes: nodes as Node[], edges };
  }, [data, draft, view, changed, ghost]);

  return (
    <div className="relative h-full w-full bg-zinc-950" data-testid="description-canvas">
      <ReactFlowProvider>
        <ReactFlow key={`${data.mediaItemId}`} nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} colorMode="dark"
          connectionMode={ConnectionMode.Loose} nodesConnectable={false} elementsSelectable={false} fitView fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
          minZoom={0.3} maxZoom={2} proOptions={{ hideAttribution: true }}>
          <Background gap={24} size={1} className="!bg-zinc-950" />
          <Controls showInteractive={false} className="[&_button]:!border-white/10 [&_button]:!bg-zinc-800 [&_button]:!fill-white" />
        </ReactFlow>
      </ReactFlowProvider>
      {!draft.sentences.length && !draft.persons.length && (
        <p className="pointer-events-none absolute inset-x-0 top-3 text-center text-[12px] text-white/50">Nothing described yet — the people on the photo are its blocks.</p>
      )}
    </div>
  );
}
