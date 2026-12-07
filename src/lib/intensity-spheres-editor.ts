// The catalogue editor's pure rules (ADR-0036 round 6, S4). Steps keep a dense order 0..n-1 in their strand; a
// modifier's range (fromStep / toStep) names steps by that order, so when the steps move, are added or deleted, the
// range follows the steps at its ends — it covers the same steps, plus any new one put between them.

export type StepRange = { fromStep: number | null; toStep: number | null };

/**
 * The range after the steps changed order: `before` and `after` are the step ids in their order. An end step that
 * is gone gives way to its nearest neighbour inside the range; a range whose steps are all gone is null (all steps).
 */
export function remapRange(range: StepRange, before: string[], after: string[]): StepRange {
  if (range.fromStep == null && range.toStep == null) return range;
  const from = range.fromStep ?? 0;
  const to = range.toStep ?? before.length - 1;
  const covered = before.slice(from, to + 1).map((id) => after.indexOf(id)).filter((i) => i >= 0);
  if (!covered.length) return { fromStep: null, toStep: null };
  return {
    fromStep: range.fromStep == null ? null : Math.min(...covered),
    toStep: range.toStep == null ? null : Math.max(...covered),
  };
}

/** Moves one id to a new index */
export function moveId(ids: string[], id: string, toIndex: number): string[] {
  const rest = ids.filter((x) => x !== id);
  const i = Math.max(0, Math.min(toIndex, rest.length));
  return [...rest.slice(0, i), id, ...rest.slice(i)];
}

/** The impact of a catalogue change on the value cache: how many women's acts moved, grouped by from → to */
export type CatalogImpact = { changed: number; moves: { from: number | null; to: number | null; count: number }[] };

export function diffValues(before: Map<string, number | null>, after: Map<string, number | null>): CatalogImpact {
  const groups = new Map<string, { from: number | null; to: number | null; count: number }>();
  let changed = 0;
  for (const [key, to] of after) {
    const from = before.has(key) ? before.get(key)! : null;
    if (from === to) continue;
    changed++;
    const g = groups.get(`${from}|${to}`) ?? { from, to, count: 0 };
    g.count++;
    groups.set(`${from}|${to}`, g);
  }
  return { changed, moves: [...groups.values()].sort((a, b) => b.count - a.count) };
}

/** "41 acts changed value · 5.5→6: 30 · 7→7.5: 11" — the toast line */
export function describeImpact(impact: CatalogImpact): string {
  if (!impact.changed) return "No value changed";
  const head = `${impact.changed} ${impact.changed === 1 ? "act" : "acts"} changed value`;
  const fmt = (v: number | null) => (v == null ? "—" : String(v));
  const parts = impact.moves.slice(0, 3).map((m) => `${fmt(m.from)}→${fmt(m.to)}: ${m.count}`);
  return [head, ...parts].join(" · ") + (impact.moves.length > 3 ? " …" : "");
}

/** A value of the catalogue: tenths (since 2026-12-07; 0.5 before); negative only where allowed */
export function parseHalfStep(text: string, opts: { allowNull?: boolean; allowNegative?: boolean; max?: number } = {}): number | null | undefined {
  const t = text.trim().replace(",", ".").replace("−", "-");
  if (t === "" || t === "—" || t === "-") return opts.allowNull ? null : undefined;
  const n = Number(t);
  if (!Number.isFinite(n) || Math.abs(Math.round(n * 10) - n * 10) > 1e-9) return undefined;
  if (n < 0 && !opts.allowNegative) return undefined;
  if (Math.abs(n) > (opts.max ?? 10)) return undefined;
  return n;
}

/** What an editor action answers: a failure's reason, or the impact on the values */
export type EditActionResult = { success: boolean; error?: string; impact?: CatalogImpact; id?: string; usage?: { acts: number; presets: number } };
