// The spheres map (Atlas, 2026-12-08): where every step of the catalogue sits on the common scale, and how far its
// strand's modifiers can carry it. Pure — the page feeds it the catalogue.
import { PENETRATION_ANUS_POINTS, SAME_OPENING_POINTS, MOUTH_DEEP_POINTS, severalPoints, stepValueFor } from "@/lib/intensity-spheres";
import { optionPoints } from "@/lib/photo-act-value";
import { describeCondition } from "@/lib/modifier-conditions";
import type { SpheresCatalog, SpheresStep, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";

/** The role the map is drawn for (Both is the higher of receives and gives — not offered here) */
export type MapRole = "SELF" | "RECEIVES" | "GIVES";

/** One contribution to the reach: a modifier's best option, a load, the presentation … */
export type ReachPart = { label: string; points: number; note?: string };

export type StepReach = {
  /** The step's value for the role (+ the man's bonus when shown); null where the role does not exist on it */
  base: number | null;
  /** base + every positive part, capped; null with base */
  top: number | null;
  /** What raises it — in the strand's order */
  parts: ReachPart[];
  /** What lowers it (Breasts −1, Condom −0.5) */
  lowers: ReachPart[];
  /** What the people add on top, not drawn in the span (several at once, a second man in one opening) */
  people: ReachPart[];
};

const tenth = (v: number) => Math.round(v * 10) / 10;

/** How far a step reaches for a role with its strand's modifiers (the highest option of each, MULTI = the highest) */
export function stepReach(
  cat: Pick<SpheresCatalog, "fillings" | "objectScale">,
  strand: SpheresStrand,
  step: SpheresStep,
  role: MapRole,
  withMan: boolean,
  cap: number,
): StepReach {
  // a penetration: she receives, or gives with a strap-on (2026-12-08)
  const raw = strand.kind === "OPENINGS" ? (role === "RECEIVES" ? step.valueReceives : role === "GIVES" ? step.valueGives : null) : stepValueFor(step, role);
  const parts: ReachPart[] = [];
  const lowers: ReachPart[] = [];
  const people: ReachPart[] = [];
  if (raw == null) return { base: null, top: null, parts, lowers, people };
  const man = withMan && role !== "SELF" && strand.kind !== "OPENINGS" ? step.manBonus : 0;
  const base = raw + man;

  const optionName = new Map(strand.modifiers.flatMap((m) => m.options.map((o) => [o.id, o.name] as const)));
  for (const m of strand.modifiers) {
    if (m.stepIds.length && !m.stepIds.includes(step.id)) continue;
    if (m.load && role === "GIVES") continue;
    if (m.giverOnly && role !== "GIVES") continue;
    const scored = m.options
      .filter((o) => !o.needsMen || withMan || strand.kind === "OPENINGS")
      .map((o) => ({ name: o.name, points: optionPoints(o, role, withMan) }));
    if (!scored.length) continue;
    const best = scored.reduce((a, b) => (b.points > a.points ? b : a));
    const worst = scored.reduce((a, b) => (b.points < a.points ? b : a));
    const conds = m.conditions.map((c) => describeCondition(c, (id) => optionName.get(id)));
    const note = conds.length ? conds.join(" · ") : m.perPerson ? "her own" : undefined;
    const label = best.name === m.name ? m.name : `${m.name}: ${best.name}`;
    if (best.points > 0) parts.push({ label, points: best.points, ...(note && { note }) });
    if (worst.points < 0) lowers.push({ label: worst.name === m.name ? m.name : `${m.name}: ${worst.name}`, points: worst.points });
  }

  const scale = cat.objectScale;
  const objectMax = Math.max(0, ...scale.classes.map((c) => c.points)) + Math.max(0, ...scale.weirdPoints);
  if (strand.objectPicker && role !== "GIVES" && objectMax > 0) parts.push({ label: "Object: load class + weird", points: tenth(objectMax), note: "the largest, weirdest" });

  if (strand.kind === "OPENINGS" && role === "RECEIVES") {
    const anus = strand.anusPoints ?? PENETRATION_ANUS_POINTS;
    if (anus) parts.push({ label: "Anus filled", points: anus });
    const fill = Math.max(0, ...cat.fillings.map((f) => f.loadPoints), objectMax);
    if (fill) parts.push({ label: "Filling / object in an opening", points: tenth(fill), note: "per opening" });
    parts.push({ label: "Deep mouth", points: MOUTH_DEEP_POINTS, note: "with the mouth filled" });
    people.push({ label: "Same opening, per extra man", points: SAME_OPENING_POINTS });
  }

  if (strand.matrix && role !== "GIVES") {
    const cell = Math.max(...strand.matrix.flat());
    if (cell > 0) parts.push({ label: "Presentation (Exposure × Details)", points: cell });
    const low = Math.min(...strand.matrix.flat());
    if (low < 0) lowers.push({ label: "Presentation (Exposure × Details)", points: low });
  }

  if (role !== "SELF") people.unshift({ label: "Several at once (2 / 3–4 / 5+)", points: severalPoints(5) });
  if (man) parts.unshift({ label: "A man among the others", points: man });

  const reach = parts.filter((p) => p.label !== "A man among the others").reduce((s, p) => s + p.points, 0);
  return { base: tenth(base), top: tenth(Math.min(cap, base + reach)), parts, lowers, people };
}

/** Labels on one line of a lane, in rows so they do not overlap: each label's extent is estimated in % of the track */
export function stackRows<T>(items: readonly T[], at: (t: T) => number, width: (t: T) => number, maxRows = 3): { item: T; row: number }[] {
  const ends: number[] = [];
  const sorted = [...items].sort((a, b) => at(a) - at(b));
  return sorted.map((item) => {
    const x = at(item), w = width(item);
    let row = ends.findIndex((end) => end <= x - w / 2);
    if (row < 0) row = ends.length < maxRows ? ends.length : ends.indexOf(Math.min(...ends));
    ends[row] = x + w / 2;
    return { item, row };
  });
}
