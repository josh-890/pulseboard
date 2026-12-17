import type { DerivedView, DescriptionDraft, EditorData, EditorPort, Ref, SentenceDraft } from "@/lib/services/description-editor-service";
import { actionName, blockHome, extrasFor, gradesFor, isShowState, isW, nameOf, personLabel, poseOf, sameRef } from "./description-model";

// The node view's model (S6a, 2026-12-16 — the user's sketch, Simulink as the model): a description as blocks and lines.
// A person is a BLOCK (a subsystem) with its ports on fixed sides (the catalogue: receiving left, giving right, dual
// below), its status inside (the ports she shows, her personal blocks), its flags and badges in the header (aroused,
// mood, abuse, marks, pose) and the derived acts as a status line under it (Node-RED). A sentence between two ports is
// a LINE with the VERB AS A SMALL BLOCK on it; port modifiers sit at its ends (size, object at the giving port; depth,
// extras at the receiving one), connection modifiers on the verb block (grade, manners, result, fluid). A sentence on
// herself is a loop around her own block. A block that spans people (a template like Spitroast) is a MASKED block —
// one node on the lines with its parameters. Pure: no React, no layout — the canvas (S6b) draws it.

export type PortSide = EditorPort["side"];

/** A person's key on the canvas: "w:<id>", "m:<n>", "someone" */
export const personKey = (r: Ref): string => (isW(r) ? `w:${r.w}` : "m" in r ? `m:${r.m}` : "men" in r ? `men:${r.men}` : "someone");

export type GraphPort = {
  id: string; name: string; side: PortSide;
  /** shown as a state of hers ("D7 Open") — the port's input is filled */
  shown: string | null;
  /** the photo's focus is on it */
  focus: boolean;
};

export type GraphBadge = { kind: "mood" | "abuse" | "mark" | "pose"; text: string };

/** A row inside a person's block: a port she shows, or a personal block (named group of her own sentences) */
export type GraphRow =
  | { kind: "shown"; index: number; port: string; grade: string | null; mods: string[]; changed: boolean }
  | { kind: "block"; key: string; name: string; templateId: string | null; indexes: number[] };

export type GraphPerson = {
  key: string; ref: Ref; kind: "woman" | "man" | "someone"; label: string;
  ports: GraphPort[];
  /** lit flags: aroused, visible signs */
  flags: string[];
  badges: GraphBadge[];
  rows: GraphRow[];
  /** the derived acts on her: "Openings O2 · 6.3" */
  status: { strand: string; step: string | null; value: number }[];
};

export type GraphEnd = { person: string; port: string | null };

/** A sentence that is not a state: a line with its verb as a block on it */
export type GraphVerb = {
  key: string; index: number;
  verb: string;
  /** the derived name when one matches ("Vaginal sex") */
  name: string | null;
  /** null: nothing gives it (an object that sits) */
  from: GraphEnd | null;
  to: GraphEnd;
  /** a loop around her own block */
  self: boolean;
  /** who leads: the dot at that end */
  leads: SentenceDraft["leads"];
  /** port modifiers at the giving end (size, object) and the receiving end (depth, the port's extras) */
  fromMods: string[]; toMods: string[];
  /** connection modifiers on the verb block (grade, manners, result, fluid) */
  mods: string[];
  /** a fluid flows (cum, urine …): its own line style */
  fluid: boolean;
  sits: boolean;
  changed: boolean;
  /** the masked block it belongs to (a block between people), else null */
  template: string | null;
};

/** A block that spans people, collapsed to one masked node (Simulink) — its verbs stay reachable by diving in */
export type GraphTemplate = {
  key: string; name: string; templateId: string | null; indexes: number[];
  /** its key parameters (the grades, sizes, depth …), as the block line in the list shows them */
  params: string[];
  inputs: GraphEnd[]; outputs: GraphEnd[];
};

export type DescriptionGraph = { persons: GraphPerson[]; verbs: GraphVerb[]; templates: GraphTemplate[] };

const uniq = <T,>(xs: T[]) => [...new Set(xs)];

function optionNames(data: EditorData, s: SentenceDraft): string[] {
  const groups = extrasFor(data, s);
  return s.extraOptionIds.flatMap((id) => groups.flatMap((g) => g.options.filter((o) => o.id === id).map((o) => o.name)));
}

const gradeCode = (data: EditorData, s: SentenceDraft) => (s.gradeStepId ? gradesFor(data, s.actionId).find((g) => g.id === s.gradeStepId) ?? null : null);

/** The graph of a description (the canvas's model): persons, verbs, masked blocks */
export function toGraph(data: EditorData, draft: DescriptionDraft, derived: DerivedView | null, changed: Set<number> = new Set(), opts: { inside?: string } = {}): DescriptionGraph {
  // inside a block (S6d — Simulink's "look under mask"): only its sentences and the people they touch, drawn open
  const inside = opts.inside ?? null;
  const persons = new Map<string, GraphPerson>();
  const person = (r: Ref): GraphPerson => {
    const k = personKey(r);
    let p = persons.get(k);
    if (!p) {
      const kind = "someone" in r ? "someone" : isW(r) ? "woman" : "man";
      p = { key: k, ref: r, kind, label: personLabel(data, r, true), ports: [], flags: [], badges: [], rows: [], status: [] };
      persons.set(k, p);
    }
    return p;
  };
  const addPort = (p: GraphPerson, siteId: string | null) => {
    if (!siteId || p.ports.some((x) => x.id === siteId)) return;
    const port = data.ports.find((x) => x.id === siteId);
    if (port) p.ports.push({ id: port.id, name: port.name, side: port.side, shown: null, focus: false });
  };

  // everyone on the photo has a block, in the editor's order (women, then men) — inside a block only those it touches
  if (!inside) for (const pp of data.people) person(pp.ref);

  // the masked blocks: blocks whose sentences span people (personal ones are rows in her block)
  const blocks = draft.blocks ?? [];
  const masked = new Set(blocks.filter((b) => b.key !== inside && blockHome(draft, b.key) == null && draft.sentences.some((s) => s.block === b.key)).map((b) => b.key));

  const verbs: GraphVerb[] = [];
  draft.sentences.forEach((s, index) => {
    if (inside && s.block !== inside) return;
    if (isShowState(data, s)) {
      const p = person(s.to);
      addPort(p, s.toSiteId);
      const g = gradeCode(data, s);
      const port = p.ports.find((x) => x.id === s.toSiteId)!;
      port.shown = g ? `${g.code} ${g.name}` : "shown";
      const row: GraphRow = { kind: "shown", index, port: port.name, grade: g?.code ?? null, mods: optionNames(data, s), changed: changed.has(index) };
      const home = s.block && !masked.has(s.block) ? s.block : null;
      if (home) {
        const b = blocks.find((x) => x.key === home)!;
        let r = p.rows.find((x): x is Extract<GraphRow, { kind: "block" }> => x.kind === "block" && x.key === home);
        if (!r) { r = { kind: "block", key: home, name: b.name, templateId: b.templateId ?? null, indexes: [] }; p.rows.push(r); }
        r.indexes.push(index);
      }
      p.rows.push(row);
      return;
    }
    const to = person(s.to);
    addPort(to, s.toSiteId);
    let from: GraphEnd | null = null;
    if (s.from) {
      const f = person(s.from);
      addPort(f, s.fromSiteId);
      from = { person: f.key, port: s.fromSiteId };
    }
    const g = gradeCode(data, s);
    const a = data.actions.find((x) => x.id === s.actionId);
    const obj = s.objectId ? data.objects.find((o) => o.id === s.objectId)?.name ?? null : null;
    const toPort = data.ports.find((x) => x.id === s.toSiteId);
    verbs.push({
      key: `s:${index}`, index, verb: actionName(data, s.actionId), name: nameOf(data, s)?.name ?? null,
      from, to: { person: to.key, port: s.toSiteId },
      self: !!s.from && sameRef(s.from, s.to),
      leads: s.leads,
      fromMods: uniq([s.size, obj].filter((x): x is string => !!x)),
      toMods: uniq([s.depth && toPort ? s.depth : null, ...optionNames(data, s)].filter((x): x is string => !!x)),
      mods: uniq([g?.code ?? null, ...s.manners, s.result, s.fluid].filter((x): x is string => !!x)),
      fluid: a?.rule === "FLUID" || !!s.fluid,
      sits: !!s.sits,
      changed: changed.has(index),
      template: s.block && masked.has(s.block) ? s.block : null,
    });
    // a personal block of hers (not a state): a row naming it, the sentences stay lines
    if (s.block && !masked.has(s.block)) {
      const home = blockHome(draft, s.block);
      const p = home ? persons.get(`w:${home}`) : null;
      const b = blocks.find((x) => x.key === s.block);
      if (p && b) {
        let r = p.rows.find((x): x is Extract<GraphRow, { kind: "block" }> => x.kind === "block" && x.key === b.key);
        if (!r) { r = { kind: "block", key: b.key, name: b.name, templateId: b.templateId ?? null, indexes: [] }; p.rows.push(r); }
        r.indexes.push(index);
      }
    }
  });

  // the people's flags and badges
  for (const pd of draft.persons) {
    if (inside && !persons.has(personKey(pd.ref))) continue;
    const p = person(pd.ref);
    if (pd.aroused) p.flags.push("aroused");
    if (pd.visibleSigns) p.flags.push("visible signs");
    if (pd.moodId) p.badges.push({ kind: "mood", text: data.moods.find((m) => m.id === pd.moodId)?.name ?? "mood" });
    if (pd.abuseStepId) p.badges.push({ kind: "abuse", text: data.abuseSteps.find((x) => x.id === pd.abuseStepId)?.code ?? "abuse" });
    for (const id of pd.markIds ?? []) p.badges.push({ kind: "mark", text: data.marks.find((m) => m.id === id)?.name ?? "mark" });
  }
  for (const p of persons.values()) {
    if (p.kind !== "woman" || !isW(p.ref)) continue;
    const pose = poseOf(data, p.ref.w);
    if (pose) p.badges.push({ kind: "pose", text: pose.name });
  }
  // the focus: a ring on her port
  if (draft.focus) {
    const p = persons.get(`w:${draft.focus.w}`);
    if (p) { addPort(p, draft.focus.siteId); const port = p.ports.find((x) => x.id === draft.focus!.siteId); if (port) port.focus = true; }
  }
  // the ports in the catalogue's order — the same place on every photo
  const order = new Map(data.ports.map((x, i) => [x.id, i]));
  for (const p of persons.values()) p.ports.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  // the derived acts as each woman's status line
  for (const a of derived?.acts ?? []) for (const w of a.women) persons.get(`w:${w.w}`)?.status.push({ strand: a.strand, step: a.step, value: w.value });

  // the masked blocks with their ends
  const templates: GraphTemplate[] = blocks.filter((b) => masked.has(b.key)).map((b) => {
    const mine = verbs.filter((v) => v.template === b.key);
    const params = uniq(mine.flatMap((v) => [...v.mods.slice(0, 1), ...v.fromMods, ...v.toMods]));
    return {
      key: b.key, name: b.name, templateId: b.templateId ?? null, indexes: mine.map((v) => v.index), params,
      inputs: mine.flatMap((v) => (v.from ? [v.from] : [])), outputs: mine.map((v) => v.to),
    };
  });

  return { persons: [...persons.values()], verbs, templates };
}

/** Which of a person's ports can take something from a giving port — the ports that light up while dragging
 * (Unreal Blueprint: only compatible pins accept). Returns, per receiving port, the verbs possible between the two. */
export function connectable(data: EditorData, fromSiteId: string, to: Ref): Map<string, string[]> {
  const from = data.ports.find((p) => p.id === fromSiteId);
  const out = new Map<string, string[]>();
  if (!from) return out;
  const can = new Set(from.means.map((m) => m.actionId));
  const theirs = data.ports.filter((p) => "someone" in to || p.owner === "BOTH" || p.owner === (isW(to) ? "WOMAN" : "MAN"));
  for (const p of theirs) {
    const verbs = p.takes.filter((a) => can.has(a));
    if (verbs.length) out.set(p.id, verbs);
  }
  return out;
}

// ── the layout (S6b, 2026-12-16 — decided: automatic, never stored) ──────────────────────────────────────────────────
// Men in the left column (they mostly give), the masked blocks between, women in the middle, someone unseen at the right
// edge; each column stacked and centred on the tallest. Sizes are estimated from what a block holds, so the layout is a
// pure function of the description — the same description looks the same on every photo.

export const NODE_W = 236;
export const TEMPLATE_W = 170;
const GAP_X = 190;
const GAP_Y = 64;

/** A person block's height: header, badges, rows, the taller port side, status line, bottom ports */
export function personHeight(p: GraphPerson): number {
  const left = p.ports.filter((x) => x.side === "LEFT").length;
  const right = p.ports.filter((x) => x.side === "RIGHT").length;
  const bottom = p.ports.some((x) => x.side === "BOTTOM");
  return 40 + (p.flags.length || p.badges.length ? 22 : 0) + p.rows.length * 20 + Math.max(left, right, bottom ? 0 : 1) * 24 + (p.status.length ? 24 : 0) + (bottom ? 30 : 0) + 8;
}
export const templateHeight = (t: GraphTemplate) => 46 + (t.params.length ? 22 : 0);

export type Placed = { x: number; y: number; w: number; h: number };

/** Where every block goes: person keys and "t:<block key>" → position and size */
export function layoutGraph(g: DescriptionGraph): Map<string, Placed> {
  const men = g.persons.filter((p) => p.kind === "man");
  const women = g.persons.filter((p) => p.kind === "woman");
  const someone = g.persons.filter((p) => p.kind === "someone");
  const columns: { items: { key: string; w: number; h: number }[] }[] = [];
  const add = (items: { key: string; w: number; h: number }[]) => { if (items.length) columns.push({ items }); };
  add(men.map((p) => ({ key: p.key, w: NODE_W, h: personHeight(p) })));
  add(g.templates.map((t) => ({ key: `t:${t.key}`, w: TEMPLATE_W, h: templateHeight(t) })));
  add(women.map((p) => ({ key: p.key, w: NODE_W, h: personHeight(p) })));
  add(someone.map((p) => ({ key: p.key, w: NODE_W, h: personHeight(p) })));
  const heights = columns.map((c) => c.items.reduce((s, i) => s + i.h, 0) + GAP_Y * (c.items.length - 1));
  const tallest = Math.max(0, ...heights);
  const out = new Map<string, Placed>();
  let x = 0;
  columns.forEach((c, i) => {
    let y = (tallest - heights[i]!) / 2;
    const w = Math.max(...c.items.map((it) => it.w));
    for (const it of c.items) { out.set(it.key, { x: x + (w - it.w) / 2, y, w: it.w, h: it.h }); y += it.h + GAP_Y; }
    x += w + GAP_X;
  });
  return out;
}

// ── editing on the canvas (S6c, 2026-12-16 — decided: connect on the canvas, properties in the Property Editor) ───────

/** What is selected on the canvas — the Property Editor shows its properties */
export type CanvasSelection =
  | { kind: "person"; key: string }
  | { kind: "port"; key: string; port: string }
  | { kind: "verb"; index: number }
  | { kind: "template"; key: string };

/** A person's key back to the reference */
export function refOfKey(key: string): Ref {
  if (key.startsWith("w:")) return { w: key.slice(2) };
  if (key.startsWith("m:")) return { m: Number(key.slice(2)) };
  if (key.startsWith("men:")) return { men: Number(key.slice(4)) };
  return { someone: true };
}

/** Dragging from a receiving port: the ports of `from` that can give it something, with the verbs between the two */
export function giversTo(data: EditorData, toSiteId: string, from: Ref): Map<string, string[]> {
  const to = data.ports.find((p) => p.id === toSiteId);
  const out = new Map<string, string[]>();
  if (!to) return out;
  const takes = new Set(to.takes);
  const theirs = data.ports.filter((p) => "someone" in from || p.owner === "BOTH" || p.owner === (isW(from) ? "WOMAN" : "MAN"));
  for (const p of theirs) {
    const verbs = p.means.map((m) => m.actionId).filter((a) => takes.has(a));
    if (verbs.length) out.set(p.id, uniq(verbs));
  }
  return out;
}

/** Adds ports to persons' blocks (a port pinned with "+", the ports that light up while dragging), in catalogue order */
export function withPorts(data: EditorData, g: DescriptionGraph, extra: Map<string, Set<string>>): DescriptionGraph {
  if (!extra.size) return g;
  const order = new Map(data.ports.map((x, i) => [x.id, i]));
  return {
    ...g,
    persons: g.persons.map((p) => {
      const add = [...(extra.get(p.key) ?? [])].filter((id) => !p.ports.some((x) => x.id === id));
      if (!add.length) return p;
      const more = add.flatMap((id) => { const port = data.ports.find((x) => x.id === id); return port ? [{ id, name: port.name, side: port.side, shown: null, focus: false }] : []; });
      return { ...p, ports: [...p.ports, ...more].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)) };
    }),
  };
}

/** A new sentence from a connection: the giving end first (the anatomical direction), no details yet */
export function sentenceOf(from: { person: string; port: string }, to: { person: string; port: string }, actionId: string): SentenceDraft {
  return {
    from: refOfKey(from.person), fromSiteId: from.port, objectId: null, size: null, fluid: null, to: refOfKey(to.person), toSiteId: to.port, actionId,
    leads: null, depth: null, manners: [], result: null, gradeStepId: null, extraOptionIds: [],
  };
}
