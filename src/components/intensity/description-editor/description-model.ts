import type { DescriptionDraft, EditorData, EditorName, EditorPort, EditorPose, EditorTemplate, PersonDraft, Ref, SentenceDraft } from "@/lib/services/description-editor-service";

// The description editor's pure rules (scene-description S4a, 2026-12-14): who and what a step of the chain offers,
// labels, the search that completes a whole sentence. Each step offers only what the previous allows.

export const emptyDraft = (): DescriptionDraft => ({ persons: [], sentences: [], focus: null, exposure: null, details: null, exposureChecked: true, publicId: null, sitsOff: [] });

export const isW = (r: Ref | null): r is { w: string } => !!r && "w" in r;
export const isM = (r: Ref | null): r is { m: number } => !!r && "m" in r;
/** A group of nameless men — "men × n" (2026-12-16) */
export const isGroup = (r: Ref | null): r is { men: number } => !!r && "men" in r;
export const sameRef = (a: Ref | null, b: Ref | null) => (isW(a) && isW(b) && a.w === b.w) || (isM(a) && isM(b) && a.m === b.m) || (!!a && !!b && "someone" in a && "someone" in b) || (isGroup(a) && isGroup(b) && a.men === b.men);

/** A person's colour (layout L4, 2026-12-15 — identity by colour, as Kumu / ComfyUI): the same in every sentence and in
 * the People zone. Full class strings so Tailwind keeps them. */
const PERSON_TONES = [
  { head: "bg-sky-500/30 border-sky-400/60", dot: "bg-sky-400" },
  { head: "bg-teal-500/30 border-teal-400/60", dot: "bg-teal-400" },
  { head: "bg-fuchsia-500/30 border-fuchsia-400/60", dot: "bg-fuchsia-400" },
  { head: "bg-lime-500/25 border-lime-400/60", dot: "bg-lime-400" },
  { head: "bg-amber-500/30 border-amber-400/60", dot: "bg-amber-400" },
  { head: "bg-orange-500/30 border-orange-400/60", dot: "bg-orange-400" },
  { head: "bg-rose-500/30 border-rose-400/60", dot: "bg-rose-400" },
] as const;
const NOBODY = { head: "bg-white/10 border-white/20", dot: "bg-white/40" };
export function personTone(data: EditorData, r: Ref | null) {
  if (!r || "someone" in r) return NOBODY;
  if (isGroup(r)) return PERSON_TONES[PERSON_TONES.length - 1]!;
  const i = data.people.findIndex((p) => sameRef(p.ref, r));
  if (i < 0) return NOBODY;
  // women from the start of the palette, men from its end — a man never takes a woman's colour in a small session
  const p = data.people[i]!;
  const k = p.kind === "woman" ? data.people.filter((x) => x.kind === "woman").indexOf(p) : PERSON_TONES.length - 1 - data.people.filter((x) => x.kind === "man").indexOf(p);
  return PERSON_TONES[((k % PERSON_TONES.length) + PERSON_TONES.length) % PERSON_TONES.length]!;
}

/** The second line of a person's header: a woman's family name and ICG-ID, a man's note */
export function personSub(data: EditorData, r: Ref | null): string | null {
  if (!r || "someone" in r || isGroup(r)) return null;
  const p = data.people.find((x) => sameRef(x.ref, r));
  if (!p) return null;
  const rest = p.label.split(" ").slice(1).join(" ");
  return rest || null;
}

/** `Name (ICG-ID)`, `M1 the blond one`, `someone`, `—` */
export function personLabel(data: EditorData, r: Ref | null, short = false): string {
  if (!r) return "—";
  if ("someone" in r) return "someone";
  if (isGroup(r)) return `men ×${r.men}`;
  const p = data.people.find((x) => sameRef(x.ref, r));
  if (!p) return "?";
  // short: a woman's first name, a man's M-number — the full label is the pill's tooltip
  if (short) return p.kind === "woman" ? p.label.replace(/\s*\(.*\)$/, "").split(" ")[0]! : p.label.split(" ")[0]!;
  return p.label;
}

/** The ports of whom: a woman's (WOMAN / BOTH), a man's (MAN / BOTH), anyone's for someone unseen */
export function portsOf(data: EditorData, r: Ref | null): EditorPort[] {
  if (!r || "someone" in r) return data.ports;
  return data.ports.filter((p) => p.owner === "BOTH" || p.owner === (isW(r) ? "WOMAN" : "MAN")); // a group of men: a man's ports
}

/** The means ports of whom: what they can do something with */
export const meansPortsOf = (data: EditorData, r: Ref | null) => portsOf(data, r).filter((p) => p.means.length > 0);

/** What can be done: by the means port's capabilities; without a means (she shows, he watches, an object sits) every action */
export function actionsFor(data: EditorData, fromSiteId: string | null) {
  const port = data.ports.find((p) => p.id === fromSiteId);
  if (!port) return data.actions.filter((a) => a.rule != null);
  const can = new Set(port.means.map((m) => m.actionId));
  return data.actions.filter((a) => can.has(a.id));
}

/** Where it can happen: the ports of whom that take the action */
export const targetsFor = (data: EditorData, to: Ref, actionId: string) => portsOf(data, to).filter((p) => p.takes.includes(actionId));

export const portName = (data: EditorData, id: string | null) => data.ports.find((p) => p.id === id)?.name ?? "—";
export const actionName = (data: EditorData, id: string) => data.actions.find((a) => a.id === id)?.name ?? "?";

// ── inverse verbs and names (S4b, 2026-12-15) ─────────────────────────────────

/**
 * A sentence told from the other side ("Anna · Mouth ─suck→ M1 · Penis") in its canonical form: when the verb is an
 * inverse at this target port, the ends swap, the verb becomes the canonical one and the side that acted leads.
 */
/** Extra groups that only make sense while another group's option is not chosen (2026-12-16): the inner labia's own
 * state is invisible while their position is "hidden" */
const HIDDEN_WHEN: { group: string; option: string; hides: string }[] = [{ group: "Inner labia position", option: "hidden", hides: "Inner labia" }];

/** The groups a sentence's chosen options hide */
function hiddenGroups(data: EditorData, s: SentenceDraft): Set<string> {
  const a = data.actions.find((x) => x.id === s.actionId);
  const out = new Set<string>();
  for (const r of HIDDEN_WHEN) {
    const g = a?.extras.find((x) => x.name === r.group);
    const o = g?.options.find((x) => x.name === r.option);
    if (o && s.extraOptionIds.includes(o.id)) out.add(r.hides);
  }
  return out;
}

export function canonical(data: EditorData, s0: SentenceDraft): SentenceDraft {
  // a hidden group's choice goes (the inner labia at a hidden position)
  const hidden = hiddenGroups(data, s0);
  const gone = hidden.size ? new Set((data.actions.find((x) => x.id === s0.actionId)?.extras ?? []).filter((g) => hidden.has(g.name)).flatMap((g) => g.options.map((o) => o.id))) : null;
  const s = gone ? { ...s0, extraOptionIds: s0.extraOptionIds.filter((x) => !gone.has(x)) } : s0;
  const a = data.actions.find((x) => x.id === s.actionId);
  if (!a?.inverseOfId || !a.inverseAtSiteIds.includes(s.toSiteId) || !s.from || !s.fromSiteId) return s;
  return {
    ...s, from: s.to, fromSiteId: s.toSiteId, to: s.from, toSiteId: s.fromSiteId, actionId: a.inverseOfId,
    leads: "TARGET", depth: a.inverseDepth ?? s.depth, gradeStepId: null, extraOptionIds: [],
  };
}

const objectKind = (s: SentenceDraft): "none" | "held" | "worn" => (!s.objectId ? "none" : s.manners.includes("worn") ? "worn" : "held");

/** How well a name matches: the number of its conditions (more = more specific), or -1 when one fails */
export function nameScore(n: EditorName, s: SentenceDraft): number {
  if (n.actionId !== s.actionId) return -1;
  let score = 1;
  const check = (set: boolean, ok: boolean) => { if (!set) return true; if (!ok) return false; score++; return true; };
  const other = !sameRef(s.from, s.to);
  if (!check(n.fromSiteIds.length > 0, !!s.fromSiteId && n.fromSiteIds.includes(s.fromSiteId))) return -1;
  if (!check(n.sizes.length > 0, !!s.size && n.sizes.includes(s.size))) return -1;
  if (!check(n.object != null, objectKind(s) === n.object)) return -1;
  if (!check(n.toSiteIds.length > 0, n.toSiteIds.includes(s.toSiteId))) return -1;
  if (!check(n.leads != null, s.leads === n.leads)) return -1;
  if (!check(n.otherPerson != null, other === n.otherPerson)) return -1;
  if (!check(n.depth != null, s.depth === n.depth)) return -1;
  if (!check(n.gradeStepIds.length > 0, !!s.gradeStepId && n.gradeStepIds.includes(s.gradeStepId))) return -1;
  return score;
}

/** The most specific name of a sentence; ties by list order */
export function nameOf(data: EditorData, s: SentenceDraft): EditorName | null {
  let best: EditorName | null = null, top = 0;
  for (const n of data.names) { const sc = nameScore(n, s); if (sc > top) { top = sc; best = n; } }
  return best;
}

/** The row's title: its name, else verb · port */
export const sentenceTitle = (data: EditorData, s: SentenceDraft) => nameOf(data, s)?.name ?? `${actionName(data, s.actionId)} · ${portName(data, s.toSiteId)}`;

/** A sentence from a name, with the photo's people: the means end's owner picks who acts (a man for his ports) */
export function sentenceFromName(data: EditorData, n: EditorName): SentenceDraft | null {
  const women = data.people.filter((p) => p.kind === "woman").map((p) => p.ref);
  const men = data.people.filter((p) => p.kind === "man").map((p) => p.ref);
  const port = (ids: string[]) => data.ports.find((p) => ids.includes(p.id)) ?? null;
  const fromPort = port(n.fromSiteIds), toPort = port(n.toSiteIds) ?? data.ports.find((p) => p.takes.includes(n.actionId)) ?? null;
  if (!toPort) return null;
  const pick = (owner: string | undefined, not?: Ref | null): Ref | null =>
    owner === "MAN" ? (men[0] ?? null) : (women.find((w) => !not || !sameRef(w, not) || n.otherPerson === false) ?? women[0] ?? (owner === "BOTH" ? (men[0] ?? null) : null));
  const to = pick(toPort.owner);
  const from = n.otherPerson === false ? to : pick(fromPort?.owner ?? (n.object === "worn" ? "WOMAN" : undefined), to) ?? to;
  if (!to) return null;
  return {
    from, fromSiteId: fromPort?.id ?? null, objectId: null, size: n.sizes[0] ?? null, fluid: null, to, toSiteId: toPort.id, actionId: n.actionId,
    leads: n.leads, depth: n.depth, manners: n.object === "worn" ? ["worn"] : [], result: null, gradeStepId: n.gradeStepIds[0] ?? null, extraOptionIds: [],
  };
}

/** Her pose (2026-12-15): the pose whose tags her photo carries — one of within a tag group, all its groups; the most
 *  groups met wins, ties by list order. Tags marked on other women only do not count for her. */
export function poseOf(data: EditorData, w: string): EditorPose | null {
  const hers = data.photoTags.filter((t) => !t.women || t.women.includes(w));
  const have = new Set(hers.map((t) => t.id));
  let best: EditorPose | null = null, top = 0;
  for (const p of data.poses) {
    if (!p.tags.length) continue;
    const groups = new Map<string, boolean>();
    for (const t of p.tags) groups.set(t.group, (groups.get(t.group) ?? false) || have.has(t.id));
    if ([...groups.values()].every(Boolean) && groups.size > top) { top = groups.size; best = p; }
  }
  return best;
}

/** Her side to the camera (2026-12-15): the Facing tags on the photo, for her */
export const viewOf = (data: EditorData, w: string) => data.photoTags.filter((t) => t.group === "Facing" && (!t.women || t.women.includes(w))).map((t) => t.name);

/** The grades the verb's rule offers (show D1–D9, insert O1–O3, manipulate A1–A4) */
export function gradesFor(data: EditorData, actionId: string) {
  const rule = data.actions.find((a) => a.id === actionId)?.rule;
  return data.grades.find((g) => g.rule === rule)?.steps ?? [];
}

/** The extras offered on a sentence: the action's groups at this port and grade */
export function extrasFor(data: EditorData, s: SentenceDraft) {
  const a = data.actions.find((x) => x.id === s.actionId);
  // the Depth extras retire (2026-12-15): depth is the port's grade under the receiving end
  const hidden = hiddenGroups(data, s);
  return (a?.extras ?? []).filter((g) => !/^Depth\b/.test(g.name) && !hidden.has(g.name)).filter((g) => (!g.siteIds.length || g.siteIds.includes(s.toSiteId)) && (!g.stepIds.length || (!!s.gradeStepId && g.stepIds.includes(s.gradeStepId))));
}

/** A depth grade with what it means here and its points: "maxed out — throat (+1)" */
export function depthLabel(port: EditorPort, grade: string): string {
  const i = port.depthReach.indexOf(grade);
  const pts = port.depthPoints[i] ?? 0;
  const anchor = i === port.depthReach.length - 1 && port.depthAnchor ? ` — ${port.depthAnchor}` : "";
  return `${grade}${anchor}${pts ? ` (+${pts})` : ""}`;
}

/** The depth chip, short: "maxed out +1" (the anchor is its tooltip) */
export function depthChip(port: EditorPort, grade: string): string {
  const pts = port.depthPoints[port.depthReach.indexOf(grade)] ?? 0;
  return `${grade}${pts ? ` +${pts}` : ""}`;
}

/** A port she shows (2026-12-16 — Simulink parameters / scene-graph attributes): "show" from herself to herself, no
 * means port, no object — a state of her port, drawn in her person card, not as an arrow */
export function isShowState(data: EditorData, s: SentenceDraft): s is SentenceDraft & { to: { w: string } } {
  const a = data.actions.find((x) => x.id === s.actionId);
  return !!a && a.name === "show" && !s.fromSiteId && !s.objectId && !!s.from && "w" in s.from && "w" in s.to && s.from.w === s.to.w;
}

/** A sentence that stays with one woman (2026-12-16 — the person as a subsystem): it lands on her and comes from herself,
 * from nobody (an object that sits) or from someone not in the picture. Returns her id; null = it connects two people. */
export function personalOf(s: SentenceDraft): string | null {
  if (!("w" in s.to)) return null;
  if (!s.from || "someone" in s.from) return s.to.w;
  return "w" in s.from && s.from.w === s.to.w ? s.to.w : null;
}

/** Where a block lives: in her card when all its sentences stay with one woman, else between people */
export function blockHome(d: DescriptionDraft, key: string): string | null {
  const homes = new Set(d.sentences.filter((s) => s.block === key).map(personalOf));
  return homes.size === 1 ? [...homes][0]! : null;
}

/** A fresh block key (no crypto.randomUUID — prod is plain http) */
export const newBlockKey = () => `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Groups sentences (by their index in the draft) into a new block */
export function groupAsBlock(d: DescriptionDraft, indexes: number[], name: string): DescriptionDraft {
  const key = newBlockKey();
  return { ...d, blocks: [...(d.blocks ?? []), { key, name: name.trim() || "Block" }], sentences: d.sentences.map((s, i) => (indexes.includes(i) ? { ...s, block: key } : s)) };
}

/** Dissolves a block — its sentences stay, loose; remove: they go too */
export function dissolveBlock(d: DescriptionDraft, key: string, remove = false): DescriptionDraft {
  return {
    ...d,
    blocks: (d.blocks ?? []).filter((b) => b.key !== key),
    sentences: remove ? d.sentences.filter((s) => s.block !== key) : d.sentences.map((s) => (s.block === key ? { ...s, block: null } : s)),
  };
}

/** The editor's state (decided 2026-12-16 — VS Code ghost text, Prodigy, Label Studio predictions, git's modified marks):
 * empty · suggested (another photo's description shown, not saved) · unsaved (changed since saved) · saved */
export type EditState = "empty" | "suggested" | "unsaved" | "saved";
export function editState(o: { dirty: boolean; described: boolean; fromSuggestion: boolean; untouched: boolean }): EditState {
  if (o.fromSuggestion && o.untouched && !o.described) return "suggested";
  if (o.dirty) return "unsaved";
  return o.described ? "saved" : "empty";
}

/** A sentence in a fixed field order — to compare a draft with what is saved */
export const sentenceKey = (s: SentenceDraft): string => JSON.stringify([s.from, s.fromSiteId, s.objectId, s.size, s.fluid, s.to, s.toSiteId, s.actionId, s.leads, s.depth, [...s.manners].sort(), s.result, s.gradeStepId, [...s.extraOptionIds].sort(), !!s.sits]);

/** The indexes of the draft's sentences that are new or changed against the saved ones (a multiset compare) */
export function changedSentences(draft: DescriptionDraft, saved: DescriptionDraft): Set<number> {
  const left = new Map<string, number>();
  for (const s of saved.sentences) { const k = sentenceKey(s); left.set(k, (left.get(k) ?? 0) + 1); }
  const out = new Set<number>();
  draft.sentences.forEach((s, i) => { const k = sentenceKey(s); const n = left.get(k) ?? 0; if (n > 0) left.set(k, n - 1); else out.add(i); });
  return out;
}

/** How many saved sentences the draft no longer has */
export function removedCount(draft: DescriptionDraft, saved: DescriptionDraft): number {
  const left = new Map<string, number>();
  for (const s of draft.sentences) { const k = sentenceKey(s); left.set(k, (left.get(k) ?? 0) + 1); }
  let n = 0;
  for (const s of saved.sentences) { const k = sentenceKey(s); const m = left.get(k) ?? 0; if (m > 0) left.set(k, m - 1); else n++; }
  return n;
}

export const FLUID_RESULTS = ["lands", "swallowed", "passed on", "spat"];
/** What a sentence can leave: a fluid's fate, or on the body visible marks (welts, discolouring — brings B2, 2026-12-15) */
export const resultsFor = (rule: string | null | undefined): string[] => (rule === "FLUID" ? FLUID_RESULTS : ["marks"]);

export function personDraft(d: DescriptionDraft, r: { w: string } | { m: number }): PersonDraft {
  return d.persons.find((p) => sameRef(p.ref, r)) ?? { ref: r, aroused: false, visibleSigns: false, moodId: null, abuseStepId: null };
}

/** The draft with one person's interpretations replaced (an all-default person drops out) */
export function withPerson(d: DescriptionDraft, p: PersonDraft): DescriptionDraft {
  const rest = d.persons.filter((x) => !sameRef(x.ref, p.ref));
  const empty = !p.aroused && !p.visibleSigns && !p.moodId && !p.abuseStepId && !p.markIds?.length && !p.marksOff?.length;
  return { ...d, persons: empty ? rest : [...rest, p] };
}

// ── the search: words → a whole sentence ─────────────────────────────────────

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").trim();
const hits = (word: string, name: string) => norm(name).split(/\s+/).some((x) => x.startsWith(word)) || norm(name).startsWith(word);

/**
 * Reads words like "m1 penis anna mouth" or "anna fingers anus": the people in order (first = who, second = to whom;
 * one person = herself), a means port, a verb, a target port and a size. Returns a whole sentence when every part is
 * found and allowed, else what is missing.
 */
export function parseSentence(data: EditorData, text: string): { sentence: SentenceDraft | null; missing: string[]; label: string } {
  // a group of men (2026-12-16): "men 5", "men×5", "5 men" → one word "men5"
  const words = norm(text).replace(/\bmen\s*[x×]?\s*(\d+)\b/g, "men$1").replace(/\b(\d+)\s*men\b/g, "men$1").split(/\s+/).filter((w) => w.length >= 2);
  const people: Ref[] = [];
  let actionId: string | null = null, size: string | null = null;
  const portWords: string[] = [];
  for (const w of words) {
    const man = /^m(\d)$/.exec(w);
    if (man) { people.push({ m: Number(man[1]) }); continue; }
    const group = /^men(\d+)$/.exec(w);
    if (group) { people.push({ men: Math.max(2, Number(group[1])) }); continue; }
    const person = data.people.find((p) => p.kind === "woman" && hits(w, p.label));
    if (person) { people.push(person.ref); continue; }
    const action = data.actions.find((a) => a.rule && norm(a.name).startsWith(w));
    if (action && !actionId) { actionId = action.id; continue; }
    if (/finger|fist|hand/.test(w) && !size) { size = w.startsWith("fist") ? "fist" : w.startsWith("hand") ? null : "2 fingers"; portWords.push("hand"); continue; }
    portWords.push(w);
  }
  const from = people[0] ?? null;
  const to = people[1] ?? people[0] ?? null;
  const ports = portWords.map((w) => data.ports.find((p) => hits(w, p.name))).filter(Boolean) as EditorPort[];
  // the means port: one that can act; the target: one of the receiver's that takes the action
  let fromPort = ports.find((p) => p.means.length && portsOf(data, from).includes(p) && (!actionId || p.means.some((m) => m.actionId === actionId))) ?? null;
  if (!actionId && fromPort) actionId = fromPort.means[0]?.actionId ?? null;
  const target = to && actionId ? ports.find((p) => p !== fromPort && p.takes.includes(actionId!) && portsOf(data, to).includes(p)) ?? null : null;
  if (!fromPort && actionId && target && ports.length === 1) fromPort = null; // she shows, he watches: no means
  const missing = [!from && "who", !actionId && "what", !to && "to whom", !target && "where"].filter(Boolean) as string[];
  const sentence: SentenceDraft | null = missing.length ? null : {
    from, fromSiteId: fromPort?.id ?? null, objectId: null, size: fromPort && size && fromPort.means.find((m) => m.actionId === actionId)?.sizes.includes(size) ? size : null, fluid: null,
    to: to!, toSiteId: target!.id, actionId: actionId!, leads: null, depth: null, manners: [], result: null, gradeStepId: null, extraOptionIds: [],
  };
  const label = sentence
    ? `${personLabel(data, sentence.from, true)}${sentence.fromSiteId ? ` · ${portName(data, sentence.fromSiteId)}` : ""} → ${actionName(data, sentence.actionId)} → ${personLabel(data, sentence.to, true)} · ${portName(data, sentence.toSiteId)}`
    : `missing: ${missing.join(", ")}`;
  return { sentence, missing, label };
}

/** A template into the photo's draft (2026-12-15): its placeholders bound in order — W1, W2 … to the photo's women,
 *  M1 … to its men; its sentences added (canonical), its interpretations over hers where it sets them, its Exposure /
 *  Details where the draft has none, its style tags set on save. Too few people: says who is missing. */
export function applyTemplate(data: EditorData, d: DescriptionDraft, t: EditorTemplate): { draft: DescriptionDraft } | { missing: string } {
  const women = data.people.filter((p) => p.kind === "woman").map((p) => p.ref as { w: string });
  const men = data.people.filter((p) => p.kind === "man").map((p) => p.ref as { m: number });
  if (t.women.length > women.length) return { missing: `${t.name} needs ${t.women.length} women — the photo has ${women.length}` };
  if (t.men > men.length) return { missing: `${t.name} needs ${t.men} men — the photo has ${men.length}` };
  const wOf = new Map(t.women.map((w, i) => [w, women[i]!.w]));
  const bind = <R extends Ref | null>(r: R): R => (!r ? r : "w" in r ? ({ w: wOf.get(r.w) ?? r.w } as R) : "m" in r ? ({ m: men[r.m - 1]?.m ?? r.m } as R) : r);
  // blocks (2026-12-16): the template's own blocks come along with fresh keys; a template without blocks becomes one
  // block named after it
  // every insert is a block linked to the template (2026-12-16) — the template's preview shows its photos
  const keyOf = new Map((t.draft.blocks ?? []).map((b) => [b.key, newBlockKey()]));
  const own = t.draft.sentences.length > 0 && !keyOf.size ? newBlockKey() : null;
  const blocks = [...(t.draft.blocks ?? []).map((b) => ({ key: keyOf.get(b.key)!, name: b.name, templateId: t.id })), ...(own ? [{ key: own, name: t.name, templateId: t.id }] : [])];
  const sentences = t.draft.sentences.map((s) => canonical(data, { ...s, from: bind(s.from), to: bind(s.to), block: own ?? (s.block ? keyOf.get(s.block) ?? null : null) }));
  let next: DescriptionDraft = { ...d, sentences: [...d.sentences, ...sentences], blocks: [...(d.blocks ?? []), ...blocks] };
  for (const p of t.draft.persons ?? []) {
    const ref = bind(p.ref);
    const mine = personDraft(next, ref);
    next = withPerson(next, {
      ...mine, aroused: mine.aroused || p.aroused, visibleSigns: mine.visibleSigns || p.visibleSigns, moodId: p.moodId ?? mine.moodId, abuseStepId: p.abuseStepId ?? mine.abuseStepId,
      markIds: [...new Set([...(mine.markIds ?? []), ...(p.markIds ?? [])])],
    });
  }
  if (next.exposure == null && t.draft.exposure != null) next = { ...next, exposure: t.draft.exposure };
  if (next.details == null && t.draft.details != null) next = { ...next, details: t.draft.details };
  if (!next.focus && t.draft.focus) next = { ...next, focus: { ...t.draft.focus, w: wOf.get(t.draft.focus.w) ?? t.draft.focus.w } };
  if (t.tagIds.length) next = { ...next, addTagIds: [...new Set([...(next.addTagIds ?? []), ...t.tagIds])] };
  return { draft: next };
}

