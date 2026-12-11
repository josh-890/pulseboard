// The rating card's summary (2026-12-10): every setting of an act in a few lines — what is chosen, never the choices
// left out — so the whole rating can be read at a glance. Each line names the card zone where it is changed. Pure.
import { DETAILS_SIZES, EXPOSURE_GRADES } from "@/lib/intensity-presentation";
import type { SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { describeContact, isDisplaySentence, sideOf, sphereName, strandById, type CardContact, type CardState } from "./rating-card-model";

export type SummaryZone = "who" | "base" | "modifiers" | "woman" | "frame";
export type SummaryRow = { key: string; zone: SummaryZone; label: string; text: string };

const ROLE: Record<string, string> = { SELF: "herself", RECEIVES: "receives", GIVES: "gives", BOTH: "both" };
const fmt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };

export function summaryRows(cat: SpheresCatalog, s: CardState, labelOf: (contributionId: string) => string): SummaryRow[] {
  const strand = strandById(cat, s.strandId);
  if (!strand) return [];
  const rows: SummaryRow[] = [];
  const optionName = (id: string) => {
    for (const m of strand.modifiers) { const o = m.options.find((x) => x.id === id); if (o) return o.name === m.name ? m.name : `${m.name}: ${o.name}`; }
    return null;
  };

  const who = s.women.map((c) => `${labelOf(c)} ${ROLE[sideOf(cat, s, c)] ?? ""}`.trim());
  rows.push({ key: "who", zone: "who", label: "Who", text: [...who, ...s.men.map((m) => `M${m}`)].join(" · ") || "—" });

  const step = strand.steps.find((x) => x.id === s.stepId);
  rows.push({ key: "act", zone: "base", label: "Act", text: `${sphereName(strand.sphere)} · ${strand.name}${step && strand.kind !== "OPENINGS" ? ` · ${step.code} ${step.name}` : ""}` });

  const options = s.options.map(optionName).filter((x): x is string => !!x);
  if (options.length) rows.push({ key: "options", zone: "modifiers", label: "Options", text: options.join(" · ") });

  for (const c of s.women) {
    const own = (s.personOptions[c] ?? []).map(optionName).filter((x): x is string => !!x);
    const place = s.places[c] ? strand.steps.find((x) => x.id === s.places[c])?.name : null;
    if (own.length || place) rows.push({ key: `woman-${c}`, zone: "woman", label: labelOf(c), text: [place, ...own].filter(Boolean).join(" · ") });
  }

  if (strand.matrix) {
    const e = s.exposure ?? strand.matrixDefault.exposure, d = s.details ?? strand.matrixDefault.details;
    const isDefault = s.exposure == null && s.details == null;
    rows.push({ key: "presentation", zone: "modifiers", label: "Presentation", text: `${EXPOSURE_GRADES[e] ?? e} × ${DETAILS_SIZES[d] ?? d}${isDefault ? " (default)" : ""}` });
  }

  if (s.objectId) rows.push({ key: "object", zone: "modifiers", label: "Object", text: cat.objects.find((o) => o.id === s.objectId)?.name ?? "object" });
  if (!strand.usesContacts && s.fills.length) {
    const what = (f: CardState["fills"][number]) => (f.manPosition != null ? `M${f.manPosition}` : f.objectId ? (cat.objects.find((o) => o.id === f.objectId)?.name ?? "object") : cat.fillings.find((x) => x.id === f.fillingId)?.name ?? "—");
    rows.push({ key: "fills", zone: "modifiers", label: "Filled", text: s.fills.map((f) => `${f.opening.toLowerCase()} ${what(f)}`).join(" · ") });
  }

  (s.contacts ?? []).forEach((c, i) => rows.push({ key: `sentence-${i}`, zone: "modifiers", label: i === 0 ? "Sentences" : "", text: describeContact(cat, c, labelOf) }));
  if (s.inTurn) rows.push({ key: "inTurn", zone: "modifiers", label: "In turn", text: `${s.inTurn} one after another` });

  if (s.abuseOn) {
    const frame = cat.strands.filter((x) => x.sphere === "ABUSE").flatMap((x) => x.steps.map((t) => ({ strand: x, step: t }))).find((x) => x.step.id === s.abuseStepId);
    rows.push({
      key: "frame", zone: "frame", label: "Frame",
      text: frame ? `${frame.strand.name} · ${frame.step.name}${s.dehumanising ? " · dehumanising" : ""}${frame.step.frameSurcharge ? ` · on top +${fmt(frame.step.frameSurcharge)}` : ""}` : "on — no step chosen",
    });
  }
  return rows;
}

/** The rows whose text differs from the saved act — a row that appeared or went counts too */
export function changedRows(now: SummaryRow[], saved: SummaryRow[] | null): Set<string> {
  if (!saved) return new Set();
  const before = new Map(saved.map((r) => [r.key, r.text]));
  const out = new Set<string>();
  for (const r of now) if (before.get(r.key) !== r.text) out.add(r.key);
  for (const r of saved) if (!now.some((x) => x.key === r.key)) out.add(r.key);
  return out;
}

/** A change made on one act carried onto another (several photos, 2026-12-10): only the fields that changed between
 * `saved` and `edited` are taken; everything else of `target` — its own sentences, people, options — stays */
export function carryChanges(target: CardState, saved: CardState, edited: CardState): CardState {
  const out: CardState = { ...target };
  for (const k of Object.keys(edited) as (keyof CardState)[]) {
    if (JSON.stringify(saved[k] ?? null) !== JSON.stringify(edited[k] ?? null)) (out as Record<string, unknown>)[k] = edited[k];
  }
  return out;
}

// ── Where she shows herself (2026-12-10): the sites of her own display sentences, changed in one click ────────────
/** The sites of her own show / spread sentences, in their order */
export function displaySites(cat: SpheresCatalog, s: CardState, woman: string): string[] {
  return [...new Set((s.contacts ?? []).filter((c) => isDisplaySentence(cat, c, woman)).map((c) => c.siteId))];
}
/** What Delta covers (2026-12-11): the triangle holds pussy, anus and perineum — with Delta chosen they are said
 * already; labia and clitoris stay details of their own */
export const DELTA_COVERS = ["Pussy", "Anus", "Perineum"];
/** A site toggled in a Where choice: Delta and the sites it covers exclude each other, so nothing counts twice */
export function toggleSite(cat: SpheresCatalog, ids: string[], id: string): string[] {
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  const name = (x: string) => cat.contacts.sites.find((s) => s.id === x)?.name ?? "";
  const n = name(id);
  const keep = ids.filter((x) => (n === "Delta" ? !DELTA_COVERS.includes(name(x)) : !(DELTA_COVERS.includes(n) && name(x) === "Delta")));
  return [...keep, id];
}

/** Two sites that say the same place: the same site, or Delta and a site it covers */
export function siteClash(cat: SpheresCatalog, a: string, b: string): boolean {
  if (a === b) return true;
  const name = (x: string) => cat.contacts.sites.find((s) => s.id === x)?.name ?? "";
  const [na, nb] = [name(a), name(b)];
  return (na === "Delta" && DELTA_COVERS.includes(nb)) || (nb === "Delta" && DELTA_COVERS.includes(na));
}

/** Her display sentences replaced by one per site — same action, instrument and extras as her first one (else show);
 * her other sentences stay */
export function setWhere(cat: SpheresCatalog, s: CardState, woman: string, siteIds: string[]): CardState {
  const all = s.contacts ?? [];
  const mine = all.filter((c) => isDisplaySentence(cat, c, woman));
  const show = cat.contacts.actions.find((a) => a.name === "show");
  const tpl: CardContact | null = mine[0] ?? (show ? { actor: { contributionId: woman }, target: { contributionId: woman }, siteId: "", actionId: show.id, objectId: null, instrument: null, extraOptionIds: [] } : null);
  if (!tpl) return s;
  const rest = all.filter((c) => !isDisplaySentence(cat, c, woman));
  return { ...s, contacts: [...rest, ...siteIds.map((siteId) => ({ ...tpl, siteId }))] };
}

// ── Quick picks told apart (2026-12-10): short parts; what all picks share goes into one line above them ──────────
const SHORT_EXPOSURE = ["Restr", "Clear", "Emph", "Max"];
/** A pick as short parts: who · sphere · strand, step code, presentation, where, options, frame, other sentences */
export function pickParts(cat: SpheresCatalog, s: CardState, labelOf: (contributionId: string) => string): string[] {
  const strand = strandById(cat, s.strandId);
  if (!strand) return [];
  const parts: string[] = [[...s.women.map(labelOf), ...s.men.map((m) => `M${m}`)].join(" + "), `${sphereName(strand.sphere)} · ${strand.name}`];
  const step = strand.steps.find((x) => x.id === s.stepId);
  if (step && strand.kind !== "OPENINGS") parts.push(`${step.code} ${step.name}`);
  if (strand.matrix) {
    const e = s.exposure ?? strand.matrixDefault.exposure, d = s.details ?? strand.matrixDefault.details;
    parts.push(`${SHORT_EXPOSURE[e] ?? e}×${DETAILS_SIZES[d] ?? d}`);
  }
  const siteName = (id: string) => cat.contacts.sites.find((x) => x.id === id)?.name ?? "?";
  for (const w of s.women) {
    const sites = displaySites(cat, s, w);
    if (sites.length) parts.push(`${s.women.length > 1 ? `${labelOf(w)}: ` : ""}${sites.map(siteName).join("+")}`);
  }
  for (const m of strand.modifiers) for (const o of m.options) if (s.options.includes(o.id)) parts.push(o.name === m.name ? m.name : `${m.name} ${o.name}`);
  for (const [c, ids] of Object.entries(s.personOptions)) for (const id of ids) {
    const o = strand.modifiers.flatMap((m) => m.options).find((x) => x.id === id);
    if (o) parts.push(`${s.women.length > 1 ? `${labelOf(c)}: ` : ""}${o.name}`);
  }
  (s.contacts ?? []).filter((c) => !s.women.some((w) => isDisplaySentence(cat, c, w))).forEach((c) => parts.push(describeContact(cat, c, labelOf)));
  if (s.abuseOn) {
    const f = cat.strands.filter((x) => x.sphere === "ABUSE").flatMap((x) => x.steps).find((x) => x.id === s.abuseStepId);
    parts.push(f ? `${f.code} ${f.name}${s.dehumanising ? " · dehum." : ""}` : "frame");
  }
  return parts;
}
/** The parts every pick has (shown once), and each pick's own */
export function commonParts(lists: string[][]): { common: string[]; own: string[][] } {
  if (lists.length < 2) return { common: [], own: lists };
  const common = lists[0]!.filter((p) => lists.every((l) => l.includes(p)));
  return { common, own: lists.map((l) => l.filter((p) => !common.includes(p))) };
}
