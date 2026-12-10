// The rating card's state (ADR-0036 round 6, S3) — pure, no React: one pass = one act. Ported from the prototype
// "Rating Card Prototype": the people chosen decide what is offered, the roles and whose value is whose.
import { rolesOpen, type Opening, type PhotoActRoleName, type PresetContact, type Sphere } from "@/lib/intensity-spheres";
import { counterRoleOf, photoActValue, valueContextOf, type ValueContext, type ValueStrand } from "@/lib/photo-act-value";
import type { SpheresCatalog, SpheresPreset, SpheresStep, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import type { PhotoActContactInput, PhotoActInput } from "@/lib/services/photo-act-service";
import { contactCatalogOf, type ContactLike } from "@/lib/contact-value";
import { matchesSearch, parseSearch } from "@/lib/search-query";
import { ACT_SEARCH_FIELDS } from "@/lib/search-fields";
import { describeLoad, objectLoad } from "@/lib/intensity-objects";

/** contributionId: a woman of the act penetrating with the object — a strap-on (2026-12-08) */
export type CardFill = { opening: Opening; manPosition: number | null; fillingId: string | null; objectId?: string | null; contributionId?: string | null };
export type CardState = {
  /** Contribution ids of the women in the act, in the order chosen */
  women: string[];
  /** M-positions of the men in the act */
  men: number[];
  sides: Record<string, PhotoActRoleName>;
  strandId: string;
  stepId: string | null;
  options: string[];
  personOptions: Record<string, string[]>;
  places: Record<string, string>;
  fills: CardFill[];
  /** The object used, on a strand whose means is a catalogue object */
  objectId?: string | null;
  exposure: number | null;
  details: number | null;
  abuseOn: boolean;
  abuseStepId: string | null;
  dehumanising: boolean;
  mouthDeep: boolean;
  /** The sentences on a strand that reads them (2026-12-09) */
  contacts?: CardContact[];
  /** Several partners one after another: how many */
  inTurn?: number | null;
  /** The preset it was set from (2026-12-10) — not part of what the act is (stateKey); kept while it still matches */
  presetId?: string | null;
};
/** A sentence: who · action · where (person + site) · with what — women by contribution id, men by M-position */
export type CardContact = PhotoActContactInput;
/** A card contact as the engine reads it */
export const contactLike = (c: CardContact): ContactLike => ({
  actor: "contributionId" in c.actor ? { woman: c.actor.contributionId } : { man: c.actor.manPosition },
  target: "contributionId" in c.target ? { woman: c.target.contributionId } : { man: c.target.manPosition },
  siteId: c.siteId, actionId: c.actionId, objectId: c.objectId ?? null, instrument: c.instrument ?? null, extraOptionIds: c.extraOptionIds ?? [],
});

export type People = { women: number; men: number; others: number };
export const peopleOf = (s: Pick<CardState, "women" | "men">): People => ({ women: s.women.length, men: s.men.length, others: Math.max(0, s.women.length + s.men.length - 1) });

export const strandById = (cat: SpheresCatalog, id: string) => cat.strands.find((s) => s.id === id);
export const strandsOf = (cat: SpheresCatalog, sphere: Sphere) => cat.strands.filter((s) => s.sphere === sphere);
export const sphereOf = (cat: SpheresCatalog, s: CardState): Sphere => strandById(cat, s.strandId)?.sphere ?? "DISPLAY";

const selfWithOthers = (strand: SpheresStrand) => strand.sphere === "DISPLAY" || strand.sphere === "ABUSE";

export function strandFits(strand: SpheresStrand, p: People): boolean {
  const l = strand.limits;
  if (l.minWomen != null && p.women < l.minWomen) return false;
  if (l.maxWomen != null && p.women > l.maxWomen) return false;
  if (l.minMen != null && p.men < l.minMen) return false;
  if (l.minOthers != null && p.others < l.minOthers) return false;
  return strand.kind === "OPENINGS" || strand.steps.some((st) => stepFits(strand, st, p));
}
export function stepFits(strand: SpheresStrand, step: SpheresStep, p: People): boolean {
  if (strand.kind === "OPENINGS") return true;
  return rolesOpen(step, p.others, { selfWithOthers: selfWithOthers(strand) }).length > 0;
}

export function rolesFor(strand: SpheresStrand, step: SpheresStep | null, p: People): PhotoActRoleName[] {
  if (strand.kind === "OPENINGS" || strand.kind === "PLACES") return ["RECEIVES"];
  if (!step) return [];
  return rolesOpen(step, p.others, { selfWithOthers: selfWithOthers(strand) });
}

/** Her role: as chosen when still open; else the default — one woman with men on Oral gives, else receives where possible */
export function sideOf(cat: SpheresCatalog, s: CardState, contributionId: string): PhotoActRoleName {
  const strand = strandById(cat, s.strandId);
  if (!strand) return "SELF";
  // a penetration: the woman with a strap-on gives, the others receive (2026-12-08)
  if (strand.kind === "OPENINGS" && strand.usesContacts) {
    // she gives when she acts on someone else (a strap-on), else she receives
    return (s.contacts ?? []).some((c) => "contributionId" in c.actor && c.actor.contributionId === contributionId && !("contributionId" in c.target && c.target.contributionId === contributionId)) ? "GIVES" : "RECEIVES";
  }
  if (strand.kind === "OPENINGS") return s.fills.some((f) => f.contributionId === contributionId) ? "GIVES" : "RECEIVES";
  const step = strand.steps.find((x) => x.id === s.stepId) ?? null;
  const p = peopleOf(s);
  const open = rolesFor(strand, step, p);
  const want = s.sides[contributionId] ?? (strand.name === "Oral" && p.women === 1 && p.men ? "GIVES" : open.includes("RECEIVES") && strand.sphere !== "DISPLAY" ? "RECEIVES" : open[0]);
  return want && open.includes(want) ? want : (open[0] ?? "SELF");
}

export const defaultOptions = (strand: SpheresStrand) => strand.modifiers.flatMap((m) => m.options.filter((o) => o.isDefault).map((o) => o.id));

/** Moves to a strand (and its first fitting step) with its default options */
export function toStrand(cat: SpheresCatalog, s: CardState, strandId: string, stepId?: string | null): CardState {
  const strand = strandById(cat, strandId)!;
  // A pair left at the old strand's default follows the new strand's default; one chosen stays
  const was = strandById(cat, s.strandId);
  const exposure = was && s.exposure === was.matrixDefault.exposure ? null : s.exposure;
  const details = was && s.details === was.matrixDefault.details ? null : s.details;
  const p = peopleOf(s);
  const first = strand.steps.find((st) => stepFits(strand, st, p));
  const fills: CardFill[] = strand.kind === "OPENINGS" && !strand.usesContacts && s.men.length ? [{ opening: "PUSSY", manPosition: s.men[0]!, fillingId: null }] : [];
  // the object stays where the new strand takes one (Openings ↔ Stimulation)
  return { ...s, exposure, details, strandId, stepId: strand.kind === "OPENINGS" ? null : (stepId ?? first?.id ?? null), options: defaultOptions(strand), personOptions: {}, places: {}, sides: {}, fills, mouthDeep: false, objectId: strand.objectPicker ? (s.objectId ?? null) : null };
}

/** Modifiers a sentence strand says in its sentences instead (2026-12-09) — the card does not offer them there */
export const REPLACED_BY_CONTACTS = new Set(["Region", "Means", "Throat", "Depth", "2nd opening", "Several objects", "Condom", "Rough", "In turn", "Expelling", "Target", "Deep", "From"]);
/** A Display region as the sites she shows (2026-12-10: the old Region option carried into sentences); Delta is a
 * site of its own — the triangle around the perineum, the anus its lower corner, the pelvic rim its base */
export const REGION_SITES: Record<string, string[]> = { Breasts: ["Breasts"], Pussy: ["Pussy"], Anus: ["Anus"], Delta: ["Delta"] };
/** Her own display sentence — she shows or spreads herself */
export const isDisplaySentence = (cat: SpheresCatalog, c: CardContact, woman: string) =>
  "contributionId" in c.actor && c.actor.contributionId === woman && "contributionId" in c.target && c.target.contributionId === woman
  && ["show", "spread"].includes(cat.contacts.actions.find((a) => a.id === c.actionId)?.name ?? "");

/** Keeps the state possible with the people chosen: strand, step, options, fills */
export function normalise(cat: SpheresCatalog, s: CardState): CardState {
  const p = peopleOf(s);
  let out = s;
  let strand = strandById(cat, s.strandId);
  if (!strand || !strandFits(strand, p)) {
    const sphere = strand?.sphere ?? "DISPLAY";
    const alt = strandsOf(cat, sphere).find((x) => strandFits(x, p)) ?? cat.strands.find((x) => strandFits(x, p));
    if (!alt) return out;
    out = toStrand(cat, out, alt.id);
    strand = alt;
  }
  if (strand.kind !== "OPENINGS") {
    const step = strand.steps.find((x) => x.id === out.stepId);
    if (!step || !stepFits(strand, step, p)) {
      const idx = step ? strand.steps.indexOf(step) : 0;
      const next = strand.steps.find((x, i) => i >= idx && stepFits(strand!, x, p)) ?? strand.steps.find((x) => stepFits(strand!, x, p));
      out = { ...out, stepId: next?.id ?? null };
    }
  }
  // a sentence strand never keeps an option its sentences replace — invisible there, it could not be changed
  // (2026-12-10); a Display region becomes her show sentence when she has none
  if (strand.usesContacts) {
    const hidden = strand.modifiers.filter((m) => REPLACED_BY_CONTACTS.has(m.name));
    const hiddenIds = new Set(hidden.flatMap((m) => m.options.map((o) => o.id)));
    if (out.options.some((o) => hiddenIds.has(o))) {
      const region = hidden.find((m) => m.name === "Region");
      const names = region ? region.options.filter((o) => out.options.includes(o.id)).flatMap((o) => REGION_SITES[o.name] ?? []) : [];
      const show = cat.contacts?.actions.find((a) => a.name === "show");
      let contacts = out.contacts ?? [];
      if (strand.sphere === "DISPLAY" && show && names.length) {
        for (const w of out.women) {
          if (contacts.some((c) => isDisplaySentence(cat, c, w))) continue;
          for (const n of [...new Set(names)]) {
            const site = cat.contacts.sites.find((x) => x.name === n);
            if (site) contacts = [...contacts, { actor: { contributionId: w }, target: { contributionId: w }, siteId: site.id, actionId: show.id, objectId: null, instrument: null, extraOptionIds: [] }];
          }
        }
      }
      out = { ...out, options: out.options.filter((o) => !hiddenIds.has(o)), contacts };
    }
  }
  const needsMen = new Set(strand.modifiers.flatMap((m) => m.options.filter((o) => o.needsMen).map((o) => o.id)));
  if (!p.men && out.options.some((o) => needsMen.has(o))) out = { ...out, options: out.options.filter((o) => !needsMen.has(o)) };
  const keptFills = out.fills.filter((f) => (f.manPosition == null || out.men.includes(f.manPosition)) && (!f.contributionId || out.women.includes(f.contributionId)));
  if (keptFills.length !== out.fills.length) out = { ...out, fills: keptFills };
  // a sentence about someone no longer in the act goes
  const inAct = (p: CardContact["actor"]) => ("contributionId" in p ? out.women.includes(p.contributionId) : out.men.includes(p.manPosition));
  if (out.contacts?.some((c) => !inAct(c.actor) || !inAct(c.target))) out = { ...out, contacts: out.contacts.filter((c) => inAct(c.actor) && inAct(c.target)) };
  if (strand.kind === "OPENINGS" && !strand.usesContacts && out.men.length && !out.fills.some((f) => (f.manPosition != null || f.contributionId) && f.opening !== "MOUTH")) {
    out = { ...out, fills: [{ opening: "PUSSY", manPosition: out.men[0]!, fillingId: null }, ...out.fills] };
  }
  // Exposure × Details always hold a pair where the strand has a matrix — left alone, its default (2026-12-08)
  const exposure = strand.matrix ? (out.exposure ?? strand.matrixDefault.exposure) : null;
  const details = strand.matrix ? (out.details ?? strand.matrixDefault.details) : null;
  if (exposure !== out.exposure || details !== out.details) out = { ...out, exposure, details };
  return out;
}

export function toInput(cat: SpheresCatalog, s: CardState, sessionId: string, mediaItemId: string | null): PhotoActInput {
  const strand = strandById(cat, s.strandId)!;
  return {
    sessionId,
    mediaItemId,
    strandId: s.strandId,
    stepId: strand.kind === "OPENINGS" ? null : s.stepId,
    participants: s.women.map((c) => ({
      contributionId: c,
      role: sideOf(cat, s, c),
      placeStepId: strand.kind === "PLACES" ? (s.places[c] ?? null) : null,
      optionIds: s.personOptions[c] ?? [],
    })),
    men: s.men,
    optionIds: s.options,
    fills: strand.kind === "OPENINGS" && !strand.usesContacts ? s.fills : [],
    contacts: strand.usesContacts ? (s.contacts ?? []) : [],
    inTurn: strand.usesContacts ? (s.inTurn ?? null) : null,
    presetId: s.presetId ?? null,
    objectId: strand.objectPicker ? (s.objectId ?? null) : null,
    exposure: s.exposure,
    details: s.details,
    abuseStepId: s.abuseOn ? s.abuseStepId : null,
    dehumanising: s.abuseOn && s.dehumanising,
    mouthDeep: s.mouthDeep,
  };
}

export type ActRowLike = {
  strandId: string;
  stepId: string | null;
  exposure: number | null;
  details: number | null;
  abuseStepId: string | null;
  dehumanising: boolean;
  mouthDeep: boolean;
  participants: { contributionId: string; role: PhotoActRoleName; placeStepId: string | null; options: { optionId: string }[] }[];
  men: { position: number }[];
  options: { optionId: string }[];
  fills: { opening: Opening; manPosition: number | null; fillingId: string | null; objectId?: string | null; contributionId?: string | null }[];
  objectId?: string | null;
  contacts?: {
    actorContributionId: string | null; actorManPosition: number | null; targetContributionId: string | null; targetManPosition: number | null;
    siteId: string; actionId: string; objectId: string | null; instrument: string | null; extraOptionIds: string[];
  }[];
  inTurn?: number | null;
  presetId?: string | null;
};
export function fromRow(row: ActRowLike): CardState {
  return {
    women: row.participants.map((p) => p.contributionId),
    men: row.men.map((m) => m.position),
    sides: Object.fromEntries(row.participants.map((p) => [p.contributionId, p.role])),
    strandId: row.strandId,
    stepId: row.stepId,
    options: row.options.map((o) => o.optionId),
    personOptions: Object.fromEntries(row.participants.map((p) => [p.contributionId, p.options.map((o) => o.optionId)])),
    places: Object.fromEntries(row.participants.flatMap((p) => (p.placeStepId ? [[p.contributionId, p.placeStepId]] : []))),
    fills: row.fills,
    contacts: (row.contacts ?? []).map((c) => ({
      actor: c.actorContributionId ? { contributionId: c.actorContributionId } : { manPosition: c.actorManPosition ?? 0 },
      target: c.targetContributionId ? { contributionId: c.targetContributionId } : { manPosition: c.targetManPosition ?? 0 },
      siteId: c.siteId, actionId: c.actionId, objectId: c.objectId, instrument: c.instrument, extraOptionIds: c.extraOptionIds,
    })),
    inTurn: row.inTurn ?? null,
    presetId: row.presetId ?? null,
    objectId: row.objectId ?? null,
    exposure: row.exposure,
    details: row.details,
    abuseOn: !!row.abuseStepId,
    abuseStepId: row.abuseStepId,
    dehumanising: row.dehumanising,
    mouthDeep: row.mouthDeep,
  };
}

/** The same act (for stable quick picks): everything but the photo */
export function stateKey(s: CardState): string {
  const sorted = <T>(o: Record<string, T>) => Object.keys(o).sort().map((k) => [k, o[k]] as const);
  const personOptions = sorted(s.personOptions).filter(([, v]) => (v as string[]).length).map(([k, v]) => [k, [...(v as string[])].sort()]);
  const fills = s.fills.map((f) => `${f.opening}:${f.manPosition ?? ""}:${f.fillingId ?? ""}:${f.objectId ?? ""}:${f.contributionId ?? ""}`).sort();
  return JSON.stringify([s.women, s.men, sorted(s.sides), s.strandId, s.stepId, [...s.options].sort(), personOptions, sorted(s.places), fills, s.exposure, s.details, s.abuseOn && s.abuseStepId, s.dehumanising, s.mouthDeep, s.objectId ?? null,
    (s.contacts ?? []).map((c) => JSON.stringify([c.actor, c.target, c.siteId, c.actionId, c.objectId ?? null, c.instrument ?? null, [...(c.extraOptionIds ?? [])].sort()])).sort(), s.inTurn ?? null]);
}

// ── Presets and search ────────────────────────────────────────────────────────
export function presetFits(pr: SpheresPreset, p: People): boolean {
  const l = pr.limits;
  return (l.minMen == null || p.men >= l.minMen) && (l.minWomen == null || p.women >= l.minWomen) && (l.exactWomen == null || p.women === l.exactWomen)
    && (l.minOthers == null || p.others >= l.minOthers) && (l.maxOthers == null || p.others <= l.maxOthers);
}

export function applyPreset(cat: SpheresCatalog, s: CardState, pr: SpheresPreset): CardState {
  const strand = strandById(cat, pr.strandId)!;
  const pl = pr.payload;
  let out = toStrand(cat, s, strand.id, pr.stepId);
  const options = new Set(out.options);
  // a modifier the preset names starts empty once — then every option it names is added ("several": Pussy + Anus)
  const cleared = new Set<string>();
  for (const [modName, optName] of pl.options) {
    const mod = strand.modifiers.find((m) => m.name === modName);
    const o = mod?.options.find((x) => x.name === optName);
    if (!mod || !o) continue;
    if (!cleared.has(mod.id)) {
      for (const x of mod.options) options.delete(x.id);
      cleared.add(mod.id);
    }
    if (mod.kind !== "MULTI") for (const x of mod.options) options.delete(x.id);
    options.add(o.id);
  }
  const sides: Record<string, PhotoActRoleName> = {};
  pl.roles.forEach((r, i) => { const c = s.women[i]; if (c) sides[c] = r; });
  const fills: CardFill[] = pl.fills.flatMap(([opening, f]): CardFill[] => {
    if (typeof f === "number") { const man = s.men[f]; return man ? [{ opening, manPosition: man, fillingId: null }] : []; }
    // a name: an object first, else an old filling
    const ob = cat.objects.find((x) => x.name === f);
    if (ob) return [{ opening, manPosition: null, fillingId: null, objectId: ob.id }];
    const fl = cat.fillings.find((x) => x.name === f); return fl ? [{ opening, manPosition: null, fillingId: fl.id }] : [];
  });
  // a strap-on: [opening, the woman's place in the order chosen, the object]
  for (const [opening, wi, objName] of pl.strapOns ?? []) {
    const c = s.women[wi], ob = cat.objects.find((x) => x.name === objName);
    if (c && ob) fills.push({ opening, manPosition: null, fillingId: null, objectId: ob.id, contributionId: c });
  }
  out = { ...out, options: [...options], sides, fills: strand.kind === "OPENINGS" ? fills : [], mouthDeep: pl.mouthDeep };
  if (pl.contacts && strand.usesContacts) out = { ...out, contacts: decodePresetContacts(cat, s, pl.contacts) };
  if (pl.object !== undefined) out = { ...out, objectId: strand.objectPicker && pl.object ? (cat.objects.find((x) => x.name === pl.object)?.id ?? null) : null };
  if (pl.exposure !== undefined) out = { ...out, exposure: pl.exposure };
  if (pl.details !== undefined) out = { ...out, details: pl.details };
  if (pl.abuse !== undefined) {
    const ab = pl.abuse && cat.strands.find((x) => x.sphere === "ABUSE" && x.name === pl.abuse!.strand)?.steps.find((x) => x.code === pl.abuse!.step);
    out = ab ? { ...out, abuseOn: true, abuseStepId: ab.id, dehumanising: pl.abuse!.dehumanising } : { ...out, abuseOn: false, abuseStepId: null, dehumanising: false };
  }
  if (pl.personOptions) {
    const personOptions: Record<string, string[]> = {};
    pl.personOptions.forEach((list, i) => {
      const c = s.women[i];
      if (!c) return;
      const ids = list.flatMap(([m, o]) => strand.modifiers.find((x) => x.name === m)?.options.filter((x) => x.name === o).map((x) => x.id) ?? []);
      if (ids.length) personOptions[c] = ids;
    });
    out = { ...out, personOptions };
  }
  if (pl.places) {
    const places: Record<string, string> = {};
    pl.places.forEach((code, i) => {
      const c = s.women[i];
      const st = code ? strand.steps.find((x) => x.code === code) : null;
      if (c && st) places[c] = st.id;
    });
    out = { ...out, places };
  }
  return normalise(cat, { ...out, presetId: pr.id });
}

/** The preset an act comes from (2026-12-10): the one it was set from, or — an older act — the one it matches */
export function presetOf(cat: SpheresCatalog, s: CardState): { preset: SpheresPreset; linked: boolean } | null {
  const linked = s.presetId ? cat.presets.find((p) => p.id === s.presetId) : undefined;
  if (linked) return { preset: linked, linked: true };
  const key = stateKey(s);
  const match = cat.presets.find((pr) => pr.strandId === s.strandId && stateKey(presetOnto(cat, s, pr)) === key);
  return match ? { preset: match, linked: false } : null;
}
/** The preset laid onto the act as it is — what the preset leaves open (presentation, frame, object) stays the act's */
export function presetOnto(cat: SpheresCatalog, s: CardState, pr: SpheresPreset): CardState {
  const t = applyPreset(cat, { ...s }, pr);
  return {
    ...t,
    ...(pr.payload.exposure === undefined && { exposure: s.exposure }),
    ...(pr.payload.details === undefined && { details: s.details }),
    ...(pr.payload.abuse === undefined && { abuseOn: s.abuseOn, abuseStepId: s.abuseStepId, dehumanising: s.dehumanising }),
    ...(pr.payload.object === undefined && { objectId: s.objectId }),
  };
}

export type SearchHit = { label: string; sub: string; sphere: string; ok: boolean; why: string; apply: (s: CardState) => CardState; /** a preset's meaning, in words */ description?: string | null };
export function searchActs(cat: SpheresCatalog, s: CardState, text: string): SearchHit[] {
  // the search syntax (2026-12-10): plain words as before; mar* *ez =x !x; name: / alias: / text: (the description)
  const terms = parseSearch(text, ACT_SEARCH_FIELDS);
  if (!terms.length) return [];
  const p = peopleOf(s), out: SearchHit[] = [];
  for (const pr of cat.presets) {
    if (!matchesSearch({ name: pr.name, alias: pr.aliases, text: pr.description }, terms)) continue;
    const strand = strandById(cat, pr.strandId)!;
    const ok = presetFits(pr, p) && strandFits(strand, p);
    out.push({ label: pr.name, sub: pr.aliases.join(", "), sphere: strand.sphere, ok, why: whyNot(pr, p), apply: (st) => applyPreset(cat, st, pr), description: pr.description });
  }
  for (const strand of cat.strands) for (const step of strand.steps) {
    if (!matchesSearch({ name: [step.name, step.code, strand.name], alias: [], text: step.description }, terms)) continue;
    const ok = strandFits(strand, p) && stepFits(strand, step, p);
    out.push({ label: step.name, sub: `${strand.name} · ${step.code}`, sphere: strand.sphere, ok, why: "does not go with the people chosen", apply: (st) => normalise(cat, toStrand(cat, st, strand.id, step.id)) });
  }
  return out.slice(0, 14);
}
function whyNot(pr: SpheresPreset, p: People): string {
  const l = pr.limits;
  if (l.minMen != null && p.men < l.minMen) return l.minMen === 1 ? "needs a man in ①" : `needs ${l.minMen} men in ①`;
  if (l.exactWomen != null && p.women !== l.exactWomen) return "for one woman";
  if (l.minOthers != null && p.others < l.minOthers) return "needs another person in ①";
  return "does not go with the people chosen";
}

// ── Values (preview) ──────────────────────────────────────────────────────────
export type PreviewContext = {
  cap: number;
  extrasOf: (contributionId: string, sphere: Sphere) => number;
  signsOf: (contributionId: string) => number;
  relationOf: (men: number[]) => number;
};
export function valueStrand(strand: SpheresStrand): ValueStrand {
  return { kind: strand.kind, matrix: strand.matrix, matrixDefault: strand.matrixDefault, steps: strand.steps, modifiers: strand.modifiers, objectPicker: strand.objectPicker, anusPoints: strand.anusPoints, usesContacts: strand.usesContacts };
}
/** The loads the card reads — the same as the value service, from the card's catalogue */
export function cardValueContext(cat: SpheresCatalog, cap: number): ValueContext {
  const objects = new Map(cat.objects.map((o) => [o.id, o]));
  return {
    ...valueContextOf(cap, { fillings: new Map(cat.fillings.map((f) => [f.id, f.loadPoints])), objects, scale: cat.objectScale }),
    contacts: contactCatalogOf(
      cat.contacts,
      (id, opening) => {
        const o = objects.get(id);
        if (!o) return { points: 0, label: "object" };
        const l = objectLoad(o, opening, cat.objectScale);
        return { points: l.points, label: `${o.name} (${describeLoad(o, opening, l, cat.objectScale)})` };
      },
      (id) => objects.get(id)?.name ?? "object",
    ),
  };
}
export function previewValues(cat: SpheresCatalog, s: CardState, ctx: PreviewContext) {
  const strand = strandById(cat, s.strandId);
  if (!strand) return [];
  const abuse = s.abuseOn && s.abuseStepId ? cat.strands.flatMap((x) => x.steps).find((x) => x.id === s.abuseStepId) ?? null : null;
  return s.women.map((c) => {
    const role = sideOf(cat, s, c);
    const others = s.women.filter((o) => o !== c).map((o) => sideOf(cat, s, o));
    const abuseValue = abuse ? (role === "SELF" ? abuse.valueSelf : abuse.valueReceives) : null;
    const v = photoActValue(valueStrand(strand), {
      stepId: strand.kind === "OPENINGS" ? null : s.stepId, men: s.men, optionIds: s.options, fills: s.fills, objectId: s.objectId ?? null,
      contacts: (s.contacts ?? []).map(contactLike), inTurn: s.inTurn ?? null,
      exposure: s.exposure, details: s.details, mouthDeep: s.mouthDeep,
      abuse: abuseValue != null ? { value: abuseValue, dehumanising: s.dehumanising, anusPoints: abuse?.anusPoints ?? null, surcharge: abuse?.frameSurcharge ?? 0 } : null,
    }, {
      role, contributionId: c, placeStepId: s.places[c] ?? null, optionIds: s.personOptions[c] ?? [],
      counterRole: counterRoleOf(role, s.men.length, others),
      signPoints: ctx.signsOf(c),
      extraPoints: ctx.extrasOf(c, strand.sphere) + (role !== "SELF" ? ctx.relationOf(s.men) : 0),
    }, cardValueContext(cat, ctx.cap));
    return { contributionId: c, role, ...v };
  });
}

/** A short line naming the act: sphere · base · step (or the preset it equals) */
export function describeAct(cat: SpheresCatalog, s: CardState): string {
  const strand = strandById(cat, s.strandId);
  if (!strand) return "";
  for (const pr of cat.presets) {
    if (pr.strandId !== strand.id) continue;
    const t = applyPreset(cat, { ...s }, pr);
    if (stateKey({ ...t, exposure: s.exposure, details: s.details, abuseOn: s.abuseOn, abuseStepId: s.abuseStepId, dehumanising: s.dehumanising, ...(pr.payload.object === undefined && { objectId: s.objectId }) }) === stateKey(s)) return `${sphereName(strand.sphere)} · ${pr.name}`;
  }
  const step = strand.steps.find((x) => x.id === s.stepId);
  return `${sphereName(strand.sphere)} · ${strand.name}${step && strand.kind !== "OPENINGS" ? ` · ${step.name}` : ""}`;
}
export const sphereName = (sp: Sphere) => ({ DISPLAY: "Display", USE: "Use", SEXUAL: "Sexual", ABUSE: "Abuse" })[sp];

/** A sentence as one line: who · action · whose site · with what · extras (women by their label, men as M1 …) */
export function describeContact(cat: SpheresCatalog, c: CardContact, labelOf: (contributionId: string) => string): string {
  const k = cat.contacts;
  const nameOf = (p: CardContact["actor"]) => ("contributionId" in p ? labelOf(p.contributionId) : `M${p.manPosition}`);
  const optionName = (id: string) => k.actions.flatMap((a) => a.extraGroups.flatMap((g) => g.options)).find((o) => o.id === id)?.name ?? "?";
  const object = c.objectId ? (cat.objects.find((o) => o.id === c.objectId)?.name ?? "object") : c.instrument;
  return [nameOf(c.actor), k.actions.find((x) => x.id === c.actionId)?.name, `${nameOf(c.target)} ${k.sites.find((x) => x.id === c.siteId)?.name ?? "?"}`, object, ...(c.extraOptionIds ?? []).map(optionName)]
    .filter(Boolean).join(" · ");
}

// ── Presets recorded in the card (S4c) ────────────────────────────────────────
export type PresetLimits = SpheresPreset["limits"];
/** A sample person's id in the preset recorder: W1, W2 … (the men are M1, M2 … as on a photo) */
export const sampleWoman = (i: number) => `W${i + 1}`;

/** The people a preset is recorded or shown with: enough for its roles, men and limits */
export function presetSample(limits: PresetLimits, payload: SpheresPreset["payload"]): { women: number; men: number } {
  const menInFills = Math.max(0, ...payload.fills.map(([, f]) => (typeof f === "number" ? f + 1 : 0)));
  const refsOf = (letter: string) => (payload.contacts ?? []).flatMap((c) => [c[0], c[1]]).filter((r) => r.startsWith(letter)).map((r) => Number(r.slice(1)) || 0);
  let women = Math.max(1, limits.exactWomen ?? 0, limits.minWomen ?? 0, payload.roles.length, ...(payload.strapOns ?? []).map(([, wi]) => wi + 1), ...refsOf("W"));
  const men = Math.max(limits.minMen ?? 0, menInFills, ...refsOf("M"));
  if (limits.minOthers != null && women + men - 1 < limits.minOthers) women = limits.minOthers - men + 1;
  return { women: Math.min(women, 3), men: Math.min(men, 3) };
}

/** A card with sample people on a strand (and step) */
export function sampleState(cat: SpheresCatalog, people: { women: number; men: number }, strandId?: string, stepId?: string | null): CardState {
  const strand = (strandId && strandById(cat, strandId)) || cat.strands[0]!;
  const base: CardState = {
    women: Array.from({ length: people.women }, (_, i) => sampleWoman(i)),
    men: Array.from({ length: people.men }, (_, i) => i + 1),
    sides: {}, strandId: strand.id, stepId: null, options: [], personOptions: {}, places: {}, fills: [], objectId: null,
    exposure: null, details: null, abuseOn: false, abuseStepId: null, dehumanising: false, mouthDeep: false,
  };
  return normalise(cat, toStrand(cat, base, strand.id, stepId));
}

/** The preset a card state makes: options by name (a modifier left at its defaults is not named), the roles when one
 * was chosen, the fillings by man index or filling name */
export function toPresetPayload(cat: SpheresCatalog, s: CardState): { strandId: string; stepId: string | null; payload: SpheresPreset["payload"] } {
  const strand = strandById(cat, s.strandId)!;
  const options: [string, string][] = [];
  for (const m of strand.modifiers) {
    if (m.perPerson) continue;
    const chosen = m.options.filter((o) => s.options.includes(o.id));
    const defaults = m.options.filter((o) => o.isDefault);
    const same = chosen.length === defaults.length && chosen.every((o) => o.isDefault);
    if (!same) for (const o of chosen) options.push([m.name, o.name]);
  }
  const roles = s.women.some((c) => s.sides[c]) ? s.women.map((c) => sideOf(cat, s, c)) : [];
  const strapOns: [Opening, number, string][] = strand.kind !== "OPENINGS" ? [] : s.fills.flatMap((f): [Opening, number, string][] => {
    const i = f.contributionId ? s.women.indexOf(f.contributionId) : -1;
    const ob = cat.objects.find((x) => x.id === f.objectId);
    return i >= 0 && ob ? [[f.opening, i, ob.name]] : [];
  });
  const fills: [Opening, number | string][] = strand.kind !== "OPENINGS" ? [] : s.fills.filter((f) => !f.contributionId).flatMap((f): [Opening, number | string][] => {
    if (f.manPosition != null) { const i = s.men.indexOf(f.manPosition); return i >= 0 ? [[f.opening, i]] : []; }
    const ob = f.objectId ? cat.objects.find((x) => x.id === f.objectId) : null;
    if (ob) return [[f.opening, ob.name]];
    const fl = cat.fillings.find((x) => x.id === f.fillingId);
    return fl ? [[f.opening, fl.name]] : [];
  });
  const optionPair = (id: string): [string, string][] => {
    for (const m of strand.modifiers) { const o = m.options.find((x) => x.id === id); if (o) return [[m.name, o.name]]; }
    return [];
  };
  const personOptions = s.women.map((c) => (s.personOptions[c] ?? []).flatMap(optionPair));
  const places = s.women.map((c) => strand.steps.find((x) => x.id === s.places[c])?.code ?? null);
  const abuseStep = s.abuseOn && s.abuseStepId ? cat.strands.filter((x) => x.sphere === "ABUSE").flatMap((x) => x.steps.map((st) => ({ strand: x.name, step: st }))).find((x) => x.step.id === s.abuseStepId) : null;
  return {
    strandId: strand.id,
    stepId: strand.kind === "OPENINGS" ? null : s.stepId,
    payload: {
      options, roles, fills, mouthDeep: strand.kind === "OPENINGS" && s.mouthDeep,
      ...(strand.usesContacts && (s.contacts ?? []).length && { contacts: encodePresetContacts(cat, s) }),
      ...(strapOns.length && { strapOns }),
      ...(strand.objectPicker && { object: cat.objects.find((x) => x.id === s.objectId)?.name ?? null }),
      // what the card shows is what the preset sets: the matrix where the strand has one, the abuse frame (or none)
      ...(strand.matrix && { exposure: s.exposure, details: s.details }),
      abuse: abuseStep ? { strand: abuseStep.strand, step: abuseStep.step.code, dehumanising: s.dehumanising } : null,
      ...(personOptions.some((l) => l.length) && { personOptions }),
      ...(strand.kind === "PLACES" && places.some(Boolean) && { places }),
    },
  };
}

/** Limits proposed from the people a preset was recorded with — the user adjusts them */
export function suggestLimits(s: CardState): PresetLimits {
  const w = s.women.length, m = s.men.length;
  return {
    minMen: m > 0 ? m : null,
    minWomen: null,
    exactWomen: m > 0 && w === 1 ? 1 : null,
    minOthers: m === 0 && w >= 2 ? 1 : null,
    maxOthers: null,
  };
}

/** Where a preset would be offered: women 1–3 × men 0–3, with the strand's own limits */
export function presetFitGrid(strand: SpheresStrand, limits: PresetLimits): boolean[][] {
  return [1, 2, 3].map((women) => [0, 1, 2, 3].map((men) => {
    const p: People = { women, men, others: women + men - 1 };
    return presetFits({ limits } as SpheresPreset, p) && strandFits(strand, p);
  }));
}

export type Slot = { key: string; state: CardState; used: number };
/** An act as the card reads it, with when it was set */
export type SlotAct = Parameters<typeof fromRow>[0] & { createdAt: Date | string };

/**
 * The quick picks a session opens with: its acts already set, one per distinct state (the women, the strand,
 * the step and every choice), at most 9 — the most recently set ones, in the order they were first set.
 */
export function sessionSlots(acts: readonly SlotAct[]): Slot[] {
  const byKey = new Map<string, Slot>();
  for (const a of acts) {
    const state = fromRow(a);
    const key = stateKey(state);
    const used = new Date(a.createdAt).getTime();
    const had = byKey.get(key);
    byKey.set(key, had ? { ...had, used: Math.max(had.used, used) } : { key, state, used });
  }
  const all = [...byKey.values()];
  const keep = new Set([...all].sort((x, y) => y.used - x.used).slice(0, 9).map((x) => x.key));
  return all.filter((x) => keep.has(x.key));
}

// ── Sentences in presets (2026-12-09): by names, people by their place ────────
/** The card's sentences as a preset stores them: people as W1… / M1…, sites, actions, objects and extras by name */
export function encodePresetContacts(cat: SpheresCatalog, s: CardState): PresetContact[] {
  const k = cat.contacts;
  const ref = (p: CardContact["actor"]) => ("contributionId" in p ? `W${s.women.indexOf(p.contributionId) + 1}` : `M${s.men.indexOf(p.manPosition) + 1}`);
  const extraName = (id: string) => {
    for (const a of k.actions) for (const g of a.extraGroups) { const o = g.options.find((x) => x.id === id); if (o) return `${g.name}:${o.name}`; }
    return null;
  };
  return (s.contacts ?? []).flatMap((c): PresetContact[] => {
    const site = k.sites.find((x) => x.id === c.siteId)?.name, action = k.actions.find((x) => x.id === c.actionId)?.name;
    if (!site || !action) return [];
    const withWhat = c.objectId ? (cat.objects.find((o) => o.id === c.objectId)?.name ?? null) : (c.instrument ?? null);
    return [[ref(c.actor), ref(c.target), site, action, withWhat, (c.extraOptionIds ?? []).flatMap((id) => { const n = extraName(id); return n ? [n] : []; })]];
  });
}

/** A preset's sentences on the card's people: W1… by the women chosen, M1… by the men; what cannot be placed is left out */
export function decodePresetContacts(cat: SpheresCatalog, s: CardState, list: PresetContact[]): CardContact[] {
  const k = cat.contacts;
  const person = (r: string): CardContact["actor"] | null => {
    const i = Number(r.slice(1)) - 1;
    if (r.startsWith("W")) { const c = s.women[i]; return c ? { contributionId: c } : null; }
    if (r.startsWith("M")) { const m = s.men[i]; return m != null ? { manPosition: m } : null; }
    return null;
  };
  return list.flatMap(([a, t, siteName, actionName, withWhat, extras]): CardContact[] => {
    const actor = person(a), target = person(t);
    const site = k.sites.find((x) => x.name === siteName), action = k.actions.find((x) => x.name === actionName);
    if (!actor || !target || !site || !action) return [];
    const objectId = action.fills && withWhat ? (cat.objects.find((o) => o.name === withWhat)?.id ?? null) : null;
    const extraOptionIds = extras.flatMap((e) => {
      const [g, o] = e.split(":");
      const id = action.extraGroups.find((x) => x.name === g)?.options.find((x) => x.name === o)?.id;
      return id ? [id] : [];
    });
    return [{ actor, target, siteId: site.id, actionId: action.id, objectId, instrument: action.fills ? null : withWhat, extraOptionIds }];
  });
}
