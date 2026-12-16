"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { Background, ConnectionMode, Controls, MarkerType, ReactFlow, ReactFlowProvider, type Edge, type Node, type OnConnectEnd, type OnConnectStart } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { DerivedView, DescriptionDraft, EditorData, Ref, SentenceDraft } from "@/lib/services/description-editor-service";
import { connectable, giversTo, layoutGraph, personKey, refOfKey, sentenceOf, toGraph, withPorts, type CanvasSelection } from "./description-graph";
import { actionName, personLabel, personTone, portsOf } from "./description-model";
import { DescriptionGraphPersonNode, type PersonFlowNode } from "./description-graph-person-node";
import { DescriptionGraphTemplateNode, type TemplateFlowNode } from "./description-graph-template-node";
import { DescriptionGraphObjectNode, type ObjectFlowNode } from "./description-graph-object-node";
import { DescriptionGraphVerbEdge, type VerbFlowEdge } from "./description-graph-verb-edge";
import { DescriptionGraphVerbPicker, type PickerEntry } from "./description-graph-verb-picker";

export type DescriptionCanvasProps = {
  data: EditorData;
  draft: DescriptionDraft;
  view: DerivedView | null;
  /** the sentences changed since the save (amber) */
  changed: Set<number>;
  /** a suggestion not taken yet: everything faint */
  ghost: boolean;
  selected: CanvasSelection | null;
  onSelect: (s: CanvasSelection | null) => void;
  /** a connection made on the canvas */
  onAdd: (s: SentenceDraft) => void;
  /** Del on a selected line / masked block */
  onRemove: (s: CanvasSelection) => void;
};

type End = { person: string; port: string };
/** A connection being dragged: from where, and per person the ports that light up (with the verbs between) */
type Drag = { from: End; giving: boolean; lit: Map<string, Map<string, string[]>> };

/** The ports pinned with "+", per session (2026-12-16): they stay while paging through its photos — the same people
 * need the same ports again; kept for this tab only */
const pinnedBySession = new Map<string, Map<string, Set<string>>>();

const nodeTypes = { person: DescriptionGraphPersonNode, template: DescriptionGraphTemplateNode, object: DescriptionGraphObjectNode };
const edgeTypes = { verb: DescriptionGraphVerbEdge };

// The node view (S6b/c, 2026-12-16 — the user's sketch, Simulink as the model; Unreal Blueprint's compatible pins): the
// description as blocks and lines, laid out by a fixed rule and never stored. Drag from a port: only the ports that fit
// light up (on every block, also ones not on it yet); drop, then pick one of the verbs possible between the two. Click a
// header, a port, a verb or a masked block: its properties open on the left (the Property Editor). Del removes the
// selected line or block, Esc lets go. The same draft as the sentence list.
export function DescriptionCanvas({ data, draft, view, changed, ghost, selected, onSelect, onAdd, onRemove }: DescriptionCanvasProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const [pinned, setPinnedState] = useState<Map<string, Set<string>>>(() => pinnedBySession.get(data.sessionId) ?? new Map());
  const session = data.sessionId;
  const setPinned = useCallback((f: (m: Map<string, Set<string>>) => Map<string, Set<string>>) => setPinnedState((m) => { const n = f(m); pinnedBySession.set(session, n); return n; }), [session]);
  const [drag, setDrag] = useState<Drag | null>(null);
  // inside a masked block (S6d — Simulink's "look under mask", Blender's Tab into a group): its key, null = the photo
  const [insideRaw, setInside] = useState<string | null>(null);
  const insideBlock = insideRaw ? (draft.blocks ?? []).find((b) => b.key === insideRaw && draft.sentences.some((x) => x.block === b.key)) ?? null : null;
  const inside = insideBlock?.key ?? null;
  // the menu after a drop: from where, onto whom, the choices (a port fixed, or every fitting port of the block)
  const [picker, setPicker] = useState<{ at: { x: number; y: number }; from: End; onto: string; title: string; entries: PickerEntry[]; choosePort: boolean } | null>(null);
  // the blocks with the ports pinned with "+"; laid out without the drag's ports — a drag keeps the blocks where they are
  const base = useMemo(() => withPorts(data, toGraph(data, draft, view, changed, { inside: inside ?? undefined }), pinned), [data, draft, view, changed, pinned, inside]);
  const pos = useMemo(() => layoutGraph(base), [base]);

  const { nodes, edges } = useMemo(() => {
    // while dragging the blocks stay as they are (Blender / Houdini): a block that can take it glows, its visible
    // fitting ports light up; dropped on the block, a menu picks the port
    const g = base;
    const nodes: (PersonFlowNode | TemplateFlowNode | ObjectFlowNode)[] = [
      ...g.persons.map((p): PersonFlowNode => {
        const tone = personTone(data, p.ref);
        const on = new Set(p.ports.map((x) => x.id));
        return {
          id: p.key, type: "person", position: pos.get(p.key) ?? { x: 0, y: 0 },
          data: {
            person: p, dot: tone.dot, head: tone.head, max: data.max, ghost,
            lit: new Set(drag?.lit.get(p.key)?.keys() ?? []), dragging: !!drag, target: !!drag?.lit.has(p.key),
            selected: selected?.kind === "person" && selected.key === p.key,
            selectedPort: selected?.kind === "port" && selected.key === p.key ? selected.port : null,
            // a port that takes nothing and gives nothing (Delta: a focus only) has no place on a block
            addable: portsOf(data, p.ref).filter((x) => !on.has(x.id) && (x.takes.length > 0 || x.means.length > 0)).map((x) => ({ id: x.id, name: x.name, side: x.side, closeness: x.closeness })),
            onSelect: () => onSelect({ kind: "person", key: p.key }),
            onSelectPort: (port) => onSelect({ kind: "port", key: p.key, port }),
            // a port pinned with "+" is selected at once: the Property Editor shows it (nothing at it yet, + shows …)
            onAddPort: (port) => { setPinned((m) => new Map(m).set(p.key, new Set([...(m.get(p.key) ?? []), port]))); onSelect({ kind: "port", key: p.key, port }); },
          },
        };
      }),
      ...g.templates.map((t): TemplateFlowNode => ({
        id: `t:${t.key}`, type: "template", position: pos.get(`t:${t.key}`) ?? { x: 0, y: 0 }, connectable: false,
        data: { template: t, ghost, selected: selected?.kind === "template" && selected.key === t.key, onSelect: () => onSelect({ kind: "template", key: t.key }), onRemove: () => onRemove({ kind: "template", key: t.key }), onDive: () => { setInside(t.key); onSelect(null); } },
      })),
    ];
    const edges: Edge[] = [];
    const objects = new Map<string, number>();
    for (const v of g.verbs) {
      if (v.template) continue; // drawn through its masked block
      if (!v.from || !v.from.port) {
        // nobody gives it (an object that sits, something unnamed): a small node left of its target
        const at = pos.get(v.to.person);
        const k = objects.get(v.to.person) ?? 0;
        objects.set(v.to.person, k + 1);
        nodes.push({ id: `o:${v.index}`, type: "object", connectable: false, position: { x: (at?.x ?? 0) - 150, y: (at?.y ?? 0) + 8 + k * 34 },
          data: { label: v.fromMods[0] ?? "something", sits: v.sits, ghost } });
        edges.push({
          id: v.key, type: "verb", source: `o:${v.index}`, sourceHandle: "out", target: v.to.person, targetHandle: v.to.port,
          markerEnd: { type: MarkerType.Arrow, width: 16, height: 16, color: v.changed ? "#fcd34d" : "#e4e4e7" },
          data: { verb: { ...v, fromMods: [] }, ghost, selected: selected?.kind === "verb" && selected.index === v.index, onSelect: () => onSelect({ kind: "verb", index: v.index }), onRemove: () => onRemove({ kind: "verb", index: v.index }) },
        } satisfies VerbFlowEdge);
        continue;
      }
      const arrow = v.leads === "TARGET" || v.leads === "BOTH" ? MarkerType.ArrowClosed : MarkerType.Arrow;
      edges.push({
        id: v.key, type: "verb", source: v.from.person, sourceHandle: v.from.port, target: v.to.person, targetHandle: v.to.port,
        markerEnd: { type: arrow, width: 16, height: 16, color: v.changed ? "#fcd34d" : v.fluid ? "#7dd3fc" : "#e4e4e7" },
        data: { verb: v, ghost, selected: selected?.kind === "verb" && selected.index === v.index, onSelect: () => onSelect({ kind: "verb", index: v.index }), onRemove: () => onRemove({ kind: "verb", index: v.index }) },
      } satisfies VerbFlowEdge);
    }
    for (const t of g.templates) {
      t.inputs.forEach((e, i) => { if (e.port) edges.push({ id: `t:${t.key}:in:${i}`, source: e.person, sourceHandle: e.port, target: `t:${t.key}`, targetHandle: "in", type: "smoothstep", className: "[&_path]:!stroke-violet-300/70" }); });
      t.outputs.forEach((e, i) => { if (e.port) edges.push({ id: `t:${t.key}:out:${i}`, source: `t:${t.key}`, sourceHandle: "out", target: e.person, targetHandle: e.port, type: "smoothstep", markerEnd: { type: MarkerType.Arrow, color: "#c4b5fd" }, className: "[&_path]:!stroke-violet-300/70" }); });
    }
    return { nodes: nodes as Node[], edges };
  }, [data, base, pos, ghost, drag, selected, onSelect, onRemove, setPinned]);
  // which blocks there are: when one comes or goes, the view fits itself again (a remount runs fitView)
  const shape = nodes.map((n) => n.id).sort().join(",");
  const add = (s: SentenceDraft) => onAdd(inside ? { ...s, block: inside } : s);

  // everyone a connection can reach: the people on the photo, and someone unseen once a sentence has them
  const persons = useMemo<Ref[]>(() => [...data.people.map((p) => p.ref as Ref), ...(draft.sentences.some((s) => s.from && "someone" in s.from) ? [{ someone: true as const }] : [])], [data.people, draft.sentences]);
  const onConnectStart: OnConnectStart = useCallback((_, { nodeId, handleId }) => {
    if (!nodeId || !handleId || nodeId.startsWith("t:")) return;
    const port = data.ports.find((p) => p.id === handleId);
    if (!port) return;
    // from a port that can give: what can take it; from one that only takes: what can give to it
    const giving = port.means.length > 0;
    const lit = new Map<string, Map<string, string[]>>();
    for (const r of persons) {
      const key = personKey(r);
      const m = giving ? connectable(data, handleId, r) : giversTo(data, handleId, r);
      if (key === nodeId) m.delete(handleId); // a port does nothing to itself
      if (m.size) lit.set(key, m);
    }
    setPicker(null);
    setDrag({ from: { person: nodeId, port: handleId }, giving, lit });
  }, [data, persons]);

  const onConnectEnd: OnConnectEnd = useCallback((event, state) => {
    const d = drag;
    setDrag(null);
    if (!d) return;
    // dropped on a visible port, or anywhere on a block that can take it
    const onPort = state.isValid && state.toNode && state.toHandle?.id ? { person: state.toNode.id, port: state.toHandle.id } : null;
    const target = event.target instanceof Element ? event.target.closest(".react-flow__node")?.getAttribute("data-id") ?? null : null;
    const person = onPort?.person ?? target;
    const fits = person ? d.lit.get(person) : undefined;
    if (!person || !fits) return;
    const entries: PickerEntry[] = [...fits].filter(([port]) => !onPort || port === onPort.port).flatMap(([port, verbs]) => {
      const p = data.ports.find((x) => x.id === port);
      return p ? verbs.map((a) => ({ port, portName: p.name, closeness: p.closeness, actionId: a, verb: actionName(data, a) })) : [];
    });
    if (!entries.length) return;
    const box = wrap.current?.getBoundingClientRect();
    const pointer = state.pointer ?? (box && "clientX" in event ? { x: event.clientX - box.left, y: event.clientY - box.top } : null);
    const at = pointer && box ? { x: Math.max(8, Math.min(pointer.x, box.width - 200)), y: Math.max(8, Math.min(pointer.y, box.height - 60 - Math.min(entries.length, 10) * 28)) } : { x: 40, y: 40 };
    const fromName = data.ports.find((x) => x.id === d.from.port)?.name ?? "?";
    const title = onPort ? `${fromName} → ${entries[0]!.portName}` : `${fromName} → ${personLabel(data, refOfKey(person), true)}`;
    setPicker({ at, from: d.from, onto: person, title, entries, choosePort: !onPort });
  }, [drag, data]);

  const pick = (e: PickerEntry) => {
    if (!picker) return;
    const other: End = { person: picker.onto, port: e.port };
    // the giving end first (the anatomical direction)
    const giving = !!data.ports.find((x) => x.id === picker.from.port)?.means.length;
    const s = giving ? sentenceOf(picker.from, other, e.actionId) : sentenceOf(other, picker.from, e.actionId);
    setPicker(null);
    add(s);
  };

  return (
    <div ref={wrap} tabIndex={-1} className="relative h-full w-full bg-zinc-950 outline-none" data-testid="description-canvas"
      onKeyDown={(e) => {
        if ((e.key === "Delete" || e.key === "Backspace") && selected && (selected.kind === "verb" || selected.kind === "template")) { e.preventDefault(); onRemove(selected); }
        if (e.key === "Escape" && (selected || picker)) { e.preventDefault(); e.stopPropagation(); setPicker(null); onSelect(null); return; }
        // Esc with nothing selected leaves a block; Tab dives into the selected one or leaves
        if (e.key === "Escape" && inside) { e.preventDefault(); e.stopPropagation(); setInside(null); }
        if (e.key === "Tab" && !e.shiftKey && (inside || selected?.kind === "template")) { e.preventDefault(); if (inside) setInside(null); else if (selected?.kind === "template") { setInside(selected.key); onSelect(null); } }
      }}>
      <ReactFlowProvider>
        <ReactFlow key={`${data.mediaItemId}|${inside ?? ""}|${shape}`} nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} colorMode="dark"
          connectionMode={ConnectionMode.Loose} elementsSelectable={false} deleteKeyCode={null} zoomOnDoubleClick={false} nodesDraggable={false} fitView fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
          isValidConnection={(c) => !!drag?.lit.get(c.target)?.has(c.targetHandle ?? "")}
          onConnectStart={onConnectStart} onConnectEnd={onConnectEnd}
          onPaneClick={() => { onSelect(null); setPicker(null); wrap.current?.focus({ preventScroll: true }); }}
          onNodeClick={() => wrap.current?.focus({ preventScroll: true })}
          onNodeDoubleClick={(_, node) => { if (node.type === "template") { setInside(node.id.slice(2)); onSelect(null); } }}
          onEdgeClick={(_, edge) => { const d = edge.data as { verb?: { index: number } } | undefined; if (d?.verb) onSelect({ kind: "verb", index: d.verb.index }); wrap.current?.focus({ preventScroll: true }); }}
          connectionLineStyle={{ stroke: "#7dd3fc", strokeWidth: 2 }}
          minZoom={0.3} maxZoom={2} proOptions={{ hideAttribution: true }}>
          <Background gap={24} size={1} className="!bg-zinc-950" />
          <Controls showInteractive={false} className="[&_button]:!border-white/10 [&_button]:!bg-zinc-800 [&_button]:!fill-white" />
        </ReactFlow>
      </ReactFlowProvider>
      {picker && (
        <DescriptionGraphVerbPicker at={picker.at} title={picker.title} entries={picker.entries} choosePort={picker.choosePort} onPick={pick} onCancel={() => setPicker(null)} />
      )}
      {insideBlock && (
        <nav aria-label="Where you are" className="absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-md border border-violet-300/60 bg-violet-950/90 px-2 py-1 text-[12px] text-white shadow-lg" data-testid="graph-breadcrumb">
          <button type="button" onClick={() => setInside(null)} className="rounded px-1 text-white/75 hover:bg-white/10 hover:text-white">Photo</button>
          <span className="text-white/40">›</span>
          <span className="font-semibold">{insideBlock.name}</span>
          <span className="ml-1 text-[10px] text-white/50">Esc / Tab back · new connections join it</span>
        </nav>
      )}
      {!draft.sentences.length && (
        <p className="pointer-events-none absolute inset-x-0 top-3 text-center text-[12px] text-white/50">Drag from a port to another — + on a block adds ports. Click anything to edit it on the left.</p>
      )}
    </div>
  );
}
