// Scale calibration — contradictions in the judgments (2026-12-20). Pure, shared by the stage and the fit.
// - CYCLE: the directly judged profiles (boundaries, anchors) in a circle — A > B > C > A (up to 5 long, since round 1
//   asks no complete design); "equal" breaks a circle.
// - REPEAT: a mirrored repeat (round 3) points the other way than the answer it repeats.
// - STRENGTH: the direction holds, the distances do not — A much > B, B much > C, but A barely > C: the answer for
//   (A, C) is at least 2 answer steps away from what (A, B) and (B, C) add up to.
// An issue the user marked "intended" stays known but is no longer open.

import { scoreOf } from "@/lib/scale-fit";
import type { ScaleJudgmentView } from "@/lib/scale-calibration";

export type ScaleIssueKind = "CYCLE" | "REPEAT" | "STRENGTH";
export type ScaleIssue = {
  kind: ScaleIssueKind;
  /** stable identity: the sorted profile ids (cycle, strength) or the repeated judgment's id (repeat) */
  key: string;
  /** the profiles in order: a cycle as it runs (each outweighs the next, the last the first); strength A, B, C */
  profileIds: string[];
  /** the judgments involved */
  judgmentIds: string[];
  /** strength: the answer (A, C) expected from the other two, in score units */
  expected?: number;
};

export const STRENGTH_GAP = 2;
const MAX_CYCLE = 5;

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** The latest original (not repeat) judgment per pair among the included profiles */
function originals(judgments: ScaleJudgmentView[], include: (id: string) => boolean): Map<string, ScaleJudgmentView> {
  const out = new Map<string, ScaleJudgmentView>();
  for (const j of judgments) if (!j.repeatOfId && include(j.leftProfileId) && include(j.rightProfileId)) out.set(pairKey(j.leftProfileId, j.rightProfileId), j);
  return out;
}

/** The score of a over b from a judgment of the pair (positive: a weighs heavier) */
const scoreFor = (j: ScaleJudgmentView, a: string) => (j.leftProfileId === a ? scoreOf(j) : -scoreOf(j));

export function findIssues(judgments: ScaleJudgmentView[], include: (profileId: string) => boolean): ScaleIssue[] {
  const byPair = originals(judgments, include);
  const issues: ScaleIssue[] = [];

  // cycles: for every win u > v, the shortest way back from v to u over wins
  const heavier = new Map<string, Set<string>>();
  for (const j of byPair.values()) {
    const s = scoreOf(j);
    if (!s) continue;
    const [w, l] = s > 0 ? [j.leftProfileId, j.rightProfileId] : [j.rightProfileId, j.leftProfileId];
    heavier.set(w, (heavier.get(w) ?? new Set()).add(l));
  }
  const seen = new Set<string>();
  for (const [u, losers] of heavier) for (const v of losers) {
    const prev = new Map<string, string>([[v, ""]]);
    let frontier = [v];
    for (let depth = 1; depth < MAX_CYCLE && frontier.length && !prev.has(u); depth++) {
      const next: string[] = [];
      for (const x of frontier) for (const y of heavier.get(x) ?? []) if (!prev.has(y)) { prev.set(y, x); next.push(y); }
      frontier = next;
    }
    if (!prev.has(u)) continue;
    const path: string[] = [];
    for (let x = u; x !== v; x = prev.get(x)!) path.unshift(x);
    const cycle = [u, v, ...path.slice(0, -1)].filter((x, i, a) => a.indexOf(x) === i);
    const key = [...cycle].sort().join("+");
    if (seen.has(key)) continue;
    seen.add(key);
    const judgmentIds = cycle.map((a, i) => byPair.get(pairKey(a, cycle[(i + 1) % cycle.length]!))!.id);
    issues.push({ kind: "CYCLE", key, profileIds: cycle, judgmentIds });
  }

  // repeats pointing the other way
  const byId = new Map(judgments.map((j) => [j.id, j]));
  for (const r of judgments) {
    const o = r.repeatOfId ? byId.get(r.repeatOfId) : undefined;
    if (!o) continue;
    const first = scoreFor(o, o.leftProfileId), again = scoreFor(r, o.leftProfileId);
    if (first * again < 0) issues.push({ kind: "REPEAT", key: o.id, profileIds: [o.leftProfileId, o.rightProfileId], judgmentIds: [o.id, r.id] });
  }

  // strength: A > B > C in direction, A > C, but the (A, C) answer far from (A, B) + (B, C), capped at 3
  const ids = [...new Set([...byPair.values()].flatMap((j) => [j.leftProfileId, j.rightProfileId]))];
  const s = (a: string, b: string) => { const j = byPair.get(pairKey(a, b)); return j ? scoreFor(j, a) : null; };
  for (const a of ids) for (const b of ids) for (const c of ids) {
    if (a === b || b === c || a === c) continue;
    const ab = s(a, b), bc = s(b, c), ac = s(a, c);
    if (ab == null || bc == null || ac == null || ab <= 0 || bc <= 0 || ac <= 0) continue;
    const expected = Math.min(3, ab + bc);
    if (expected - ac < STRENGTH_GAP) continue;
    const key = [a, b, c].sort().join("+");
    if (issues.some((i) => i.kind === "STRENGTH" && i.key === key)) continue;
    issues.push({ kind: "STRENGTH", key, profileIds: [a, b, c], judgmentIds: [byPair.get(pairKey(a, b))!.id, byPair.get(pairKey(b, c))!.id, byPair.get(pairKey(a, c))!.id], expected });
  }
  return issues;
}

/** The issues not marked "intended" */
export const openIssues = (issues: ScaleIssue[], accepted: Set<string>) => issues.filter((i) => !accepted.has(`${i.kind}:${i.key}`));

/** The open issues an answer has just created (present now, not before) */
export function newIssues(before: ScaleIssue[], after: ScaleIssue[]): ScaleIssue[] {
  const had = new Set(before.map((i) => `${i.kind}:${i.key}`));
  return after.filter((i) => !had.has(`${i.kind}:${i.key}`));
}

/** One line naming an issue: the circle as it runs, or the pair repeated */
export const issueSummary = (i: ScaleIssue, labelOf: (id: string) => string) =>
  i.kind === "CYCLE" ? [...i.profileIds, i.profileIds[0]!].map(labelOf).join(" > ")
    : i.kind === "REPEAT" ? `${labelOf(i.profileIds[0]!)} vs ${labelOf(i.profileIds[1]!)}`
      : i.profileIds.map(labelOf).join(" > ");
