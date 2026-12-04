// Rating from the photo (2026-12-02, grilling round 3): who takes part, then
// what, then — for an act with sides — in which direction. Pure, shared by the
// viewer's picker and the gallery's.
//
// The participants are the women chosen (session leads on the photo) and the
// men taking part (men are not recorded as people — only counted). They decide
// the column (one → Solo, two → Partner, more → Group first) and whom a partner
// act is with (any man → Man, else Woman).

import {
  markedPoints,
  actValue,
  effectiveExtras,
  extrasForScenario,
  SCENARIO_IDS,
  type ActExtraOverride,
  type IntensityExtraRef,
} from "@/lib/intensity";
import { presentationLabel } from "@/lib/intensity-presentation";

export type Participants = {
  /** The chosen women, by person id */
  women: string[];
  /** How many men take part (0 …) */
  men: number;
  /** Which men, by M-position (2026-12-03) — absent: the first `men` */
  menAt?: number[];
};

/** The men taking part by M-position: those chosen, else the first `men` */
export function menOf(p: Participants): number[] {
  return p.menAt ?? Array.from({ length: p.men }, (_, i) => i + 1);
}

/** The columns the participants open, first to show: one → Solo; two → Partner; more → Group, then Partner */
export function columnsFor(p: Participants): string[] {
  const n = p.women.length + p.men;
  if (n <= 1) return [SCENARIO_IDS.solo];
  if (n === 2) return [SCENARIO_IDS.partner];
  return [SCENARIO_IDS.group, SCENARIO_IDS.partner];
}

/** Whom a partner act is with: a man among the participants → Man, else Woman */
export function partnerNameFor(p: Participants): "Woman" | "Man" {
  return p.men > 0 ? "Man" : "Woman";
}

/** A sentence between exactly two participants: the first → the second, the other way, or both ways */
export type Sentence = "forward" | "back" | "mutual";
export type Side = "giving" | "receiving" | "both";

/**
 * How the direction of an act with sides is asked: none without sides; as a
 * sentence between exactly two participants ("Ada → Bel"); otherwise one side
 * per woman (three or more, or a woman alone — rare).
 */
export function directionMode(p: Participants, sided: boolean): "none" | "sentence" | "perWoman" {
  if (!sided) return "none";
  return p.women.length + p.men === 2 && p.women.length >= 1 ? "sentence" : "perWoman";
}

/**
 * The side each woman takes in a sentence. Two women: the first gives
 * "forward". A woman and a man: "forward" is she → him (she gives).
 */
export function sidesOfSentence(p: Participants, s: Sentence): Record<string, Side> {
  const [a, b] = p.women;
  if (s === "mutual") return Object.fromEntries(p.women.map((id) => [id, "both" as Side]));
  if (b === undefined) return a === undefined ? {} : { [a]: s === "forward" ? "giving" : "receiving" };
  return s === "forward" ? { [a!]: "giving", [b]: "receiving" } : { [a!]: "receiving", [b]: "giving" };
}

/**
 * The sides a woman can take (2026-12-02). With a man as her only partner —
 * she the one woman, men taking part — a side marked "not with a man" drops
 * out (giving Cunnilingus), and "both" with it. Otherwise all three.
 */
export function sidesOpen(p: Participants, notWithMan: { giving?: boolean; receiving?: boolean }): Side[] {
  const all: Side[] = ["giving", "receiving", "both"];
  if (p.women.length !== 1 || p.men === 0) return all;
  return all.filter((s) => (s === "both" ? !notWithMan.giving && !notWithMan.receiving : !notWithMan[s]));
}

/** The side left when only one is open — the picker sets it and does not ask */
export function fixedSide(p: Participants, notWithMan: { giving?: boolean; receiving?: boolean }): Side | null {
  const open = sidesOpen(p, notWithMan);
  return open.length === 1 ? open[0]! : null;
}

/** A side as the sentence between a woman and a man: she gives → forward, she receives → back */
export function sentenceOfSide(side: Side): Sentence {
  return side === "both" ? "mutual" : side === "giving" ? "forward" : "back";
}

/** The side actlet ids a side stands for */
export function sideActletIds(side: Side, sides: { giving: string; receiving: string }): string[] {
  return side === "both" ? [sides.giving, sides.receiving] : [sides[side]];
}

/** One person's part in a final state: who, the actlets marked for the act on the photo, and its presentation there (2026-12-04) */
export type StatePart = { personId: string; actletIds: string[]; exposure?: number | null; details?: number | null };

/** An act as it stands on a photo: the act, and each participant's actlets — what the tile's hover names */
export type FinalState = { actId: string; parts: StatePart[] };

/** A final state's identity: same act, same people, same actlets each */
export function finalStateKey(s: FinalState): string {
  const parts = [...s.parts]
    .sort((a, b) => a.personId.localeCompare(b.personId))
    .map((p) => `${p.personId}=${[...p.actletIds].sort().join("+")}${p.exposure != null || p.details != null ? `@${p.exposure ?? ""},${p.details ?? ""}` : ""}`);
  return `${s.actId}|${parts.join(",")}`;
}

/**
 * The final states on photos: per photo, each act with everyone linked to it
 * there and their marks. `links` are (photo, person, act, actlets) rows.
 */
export function finalStatesOf(
  links: { mediaId: string; personId: string; actId: string; actletIds: string[]; exposure?: number | null; details?: number | null }[],
): Map<string, FinalState[]> {
  const byPhoto = new Map<string, Map<string, FinalState>>();
  for (const l of links) {
    const acts = byPhoto.get(l.mediaId) ?? new Map<string, FinalState>();
    const s = acts.get(l.actId) ?? { actId: l.actId, parts: [] };
    if (!s.parts.some((p) => p.personId === l.personId))
      s.parts.push({ personId: l.personId, actletIds: [...l.actletIds], ...(l.exposure != null || l.details != null ? { exposure: l.exposure ?? null, details: l.details ?? null } : {}) });
    acts.set(l.actId, s);
    byPhoto.set(l.mediaId, acts);
  }
  return new Map([...byPhoto].map(([m, acts]) => [m, [...acts.values()]]));
}

/** The distinct final states over many photos, each once */
export function distinctFinalStates(states: FinalState[]): FinalState[] {
  const out = new Map<string, FinalState>();
  for (const s of states) if (!out.has(finalStateKey(s))) out.set(finalStateKey(s), s);
  return [...out.values()];
}

/** What a label needs of an actlet */
export type LabelActlet = { id: string; name: string; isSide?: boolean; isPartner?: boolean; isRegion?: boolean };

/**
 * Actlet names as a label reads them (2026-12-04): of the Region, Delta stands
 * for Pussy and Anus, and Pussy alone — the default — is not named
 */
export function labelActlets<X extends { name: string; isRegion?: boolean }>(xs: X[]): X[] {
  const region = xs.filter((x) => x.isRegion);
  const delta = region.some((x) => x.name === "Delta");
  const drop = (x: X) =>
    x.isRegion && ((delta && (x.name === "Pussy" || x.name === "Anus")) || (x.name === "Pussy" && region.length === 1));
  return xs.filter((x) => !drop(x));
}

/**
 * A final state in words, as the tile's hover reads: "Ada → Bel Cunnilingus",
 * "Man → Ada Cunnilingus", "Ada, Bel Kissing", "Ada Showing · Wide spread".
 * The side and partner actlets go into the participants; the others follow the
 * act's name.
 */
export function finalStateLabel(
  s: FinalState,
  actName: string,
  nameOf: (personId: string) => string,
  actletOf: (id: string) => LabelActlet | undefined,
): string {
  const parts = s.parts.map((p) => {
    const xs = p.actletIds.map(actletOf).filter((x): x is LabelActlet => !!x);
    const sides = xs.filter((x) => x.isSide).map((x) => x.name.toLowerCase());
    const side: Side | null = sides.includes("giving") && sides.includes("receiving") ? "both" : sides.includes("giving") ? "giving" : sides.includes("receiving") ? "receiving" : null;
    return { name: nameOf(p.personId), side, man: xs.some((x) => x.isPartner && x.name === "Man"), rest: xs.filter((x) => !x.isSide && !x.isPartner) };
  });
  const man = parts.some((p) => p.man);
  const sided = parts.some((p) => p.side !== null);
  let who: string;
  if (sided && man && parts.length === 1) {
    const p = parts[0]!;
    who = p.side === "giving" ? `${p.name} → Man` : p.side === "receiving" ? `Man → ${p.name}` : `${p.name} ⇄ Man`;
  } else if (sided) {
    const givers = parts.filter((p) => p.side === "giving").map((p) => p.name);
    const receivers = parts.filter((p) => p.side === "receiving").map((p) => p.name);
    const both = parts.filter((p) => p.side === "both" || p.side === null).map((p) => p.name);
    if (givers.length === 0 && receivers.length === 0) who = both.join(" ⇄ ");
    else {
      const left = [...givers, ...both];
      const right = [...receivers, ...both];
      who = `${left.length ? left.join(", ") : man ? "Man" : "?"} → ${right.length ? right.join(", ") : man ? "Man" : "?"}`;
    }
  } else {
    who = parts.map((p) => p.name).join(", ") + (man ? " + Man" : "");
  }
  const rest = [...new Map(labelActlets([...new Map(parts.flatMap((p) => p.rest).map((x) => [x.id, x])).values()]).map((x) => [x.id, x.name])).values()];
  // The presentation (2026-12-04): "Emphasised · XL", as the first part with one says it
  const shown = presentationLabel(s.parts.find((p) => p.exposure != null || p.details != null));
  if (shown) rest.push(shown);
  return `${who} ${actName}${rest.length ? ` · ${rest.join(" · ")}` : ""}`;
}

/** What the peak needs of an act: its level and column */
export type PeakAct = { level: number; scenarioId: string; name: string };

/** One person's acts in a session, as the value math needs them */
export type PeakInput = {
  acts: { actId: string; overrides: ActExtraOverride[]; actletIds: string[] }[];
  /** Photo id → act ids this person is linked to there */
  evidence: Record<string, string[]>;
  /** Photo id → actlet ids marked there for this person */
  marks: Record<string, string[]>;
  /** Photo id → sign ids marked there for this person */
  signs: Record<string, string[]>;
  /** Their session extras (standing ones included) */
  extraIds: string[];
};

export type Peak = { value: number; actId: string; mediaId: string | null };

/**
 * A person's peak in a session and where it is (2026-12-02): every act at each
 * occurrence — each photo linked to it (level + its actlets marked there + the
 * signs there) and each actlet ticked but marked nowhere — with the act's
 * extras. The highest wins; on a tie the occurrence with a photo. Null without
 * acts.
 */
export function peakOf<E extends IntensityExtraRef>(
  input: PeakInput,
  actOf: (id: string) => PeakAct | undefined,
  actletOf: (id: string) => { points: number; actId: string; isRegion?: boolean } | undefined,
  signPointsOf: (id: string) => number,
  extras: Map<string, E>,
  max: number,
  /** The men's relation on an occurrence (2026-12-03) — the photo, the act, the actlets marked there */
  relationAt?: (mediaId: string, actId: string, marked: string[]) => number,
  /** Its presentation on an occurrence (2026-12-04) — the ladder matrix's cell for the photo act */
  presentationAt?: (mediaId: string, actId: string) => number,
): Peak | null {
  const inherited = input.extraIds.map((id) => extras.get(id)).filter((e): e is E => !!e);
  let best: Peak | null = null;
  const consider = (value: number, actId: string, mediaId: string | null) => {
    if (best === null || value > best.value || (value === best.value && best.mediaId === null && mediaId !== null)) best = { value, actId, mediaId };
  };
  for (const a of input.acts) {
    const act = actOf(a.actId);
    if (!act) continue;
    const { counted } = extrasForScenario(effectiveExtras(inherited, a.overrides, extras), act.scenarioId);
    const value = (bonus: number) => actValue(act.level + bonus, counted, max);
    const photos = Object.entries(input.evidence).filter(([, acts]) => acts.includes(a.actId)).map(([m]) => m);
    const marked = new Set<string>();
    for (const m of photos) {
      const mine = (input.marks[m] ?? []).filter((id) => actletOf(id)?.actId === a.actId);
      mine.forEach((id) => marked.add(id));
      const bonus =
        // Of the Region's actlets marked together the highest counts (2026-12-04)
        markedPoints(mine, (id) => actletOf(id)?.points, (id) => !!actletOf(id)?.isRegion) +
        (input.signs[m] ?? []).reduce((s, id) => s + signPointsOf(id), 0) +
        (relationAt?.(m, a.actId, mine) ?? 0) +
        (presentationAt?.(m, a.actId) ?? 0);
      consider(value(bonus), a.actId, m);
    }
    const loose = a.actletIds.filter((id) => !marked.has(id) && actletOf(id));
    for (const id of loose) consider(value(actletOf(id)!.points), a.actId, null);
    if (photos.length === 0 && loose.length === 0) consider(value(0), a.actId, null);
  }
  return best;
}
