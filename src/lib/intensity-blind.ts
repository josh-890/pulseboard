// The compare stage's blind mode (C2, 2026-12-05): the columns shuffled, named
// A, B, C… — no act, no level — you put them in order low → high, ties allowed,
// then reveal: where your order and the ladder part. Pure.

/** Your order, low → high: groups of keys you hold equal */
export type BlindOrder = string[][];

/** Shuffled singles (Fisher–Yates; `rand` for tests) */
export function shuffleOrder(keys: string[], rand: () => number = Math.random): BlindOrder {
  const a = [...keys];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a.map((k) => [k]);
}

/** The letter of each key by its place at the start of the round */
export function blindLetters(order: BlindOrder): Record<string, string> {
  return Object.fromEntries(order.flat().map((k, i) => [k, String.fromCharCode(65 + i)]));
}

const groupOf = (order: BlindOrder, key: string) => order.findIndex((g) => g.includes(key));
const without = (order: BlindOrder, key: string) => order.map((g) => g.filter((k) => k !== key)).filter((g) => g.length > 0);

/**
 * One step left (−1) or right (+1): a tied key leaves its tie and stands just
 * beside it; a single one passes the neighbouring group.
 */
export function moveInOrder(order: BlindOrder, key: string, dir: -1 | 1): BlindOrder {
  const gi = groupOf(order, key);
  if (gi < 0) return order;
  const group = order[gi]!;
  const rest = without(order, key);
  if (group.length > 1) {
    // gi still names its group in `rest`
    const at = dir < 0 ? gi : gi + 1;
    return [...rest.slice(0, at), [key], ...rest.slice(at)];
  }
  const to = gi + dir;
  if (to < 0 || to >= order.length) return order;
  const next = [...order];
  [next[gi], next[to]] = [next[to]!, next[gi]!];
  return next;
}

/** `=`: a single key joins its left neighbour's group; a tied one comes out of its tie (just right of it) */
export function toggleTie(order: BlindOrder, key: string): BlindOrder {
  const gi = groupOf(order, key);
  if (gi < 0) return order;
  if (order[gi]!.length > 1) return moveInOrder(order, key, 1);
  if (gi === 0) return order;
  return order.flatMap((g, i) => (i === gi ? [] : i === gi - 1 ? [[...g, key]] : [g]));
}

/** Drag: the key stands alone just before `target`'s group */
export function placeBefore(order: BlindOrder, key: string, target: string): BlindOrder {
  if (key === target) return order;
  const rest = without(order, key);
  const ti = groupOf(rest, target);
  if (ti < 0) return order;
  return [...rest.slice(0, ti), [key], ...rest.slice(ti)];
}

/** Drag onto a column's right half: the key stands alone just after `target`'s group */
export function placeAfter(order: BlindOrder, key: string, target: string): BlindOrder {
  if (key === target) return order;
  const rest = without(order, key);
  const ti = groupOf(rest, target);
  if (ti < 0) return order;
  return [...rest.slice(0, ti + 1), [key], ...rest.slice(ti + 1)];
}

/** Where your order and the ladder part, for one pair */
export type BlindMismatch = {
  /** Lower in your order (or the first of a tie) */
  a: string;
  b: string;
  /** inverted: you put a below b, the ladder above · split: you parted what the ladder holds equal · joined: you held equal what the ladder parts */
  kind: "inverted" | "split" | "joined";
};

const EPS = 1e-9;

/** Every pair whose relation in your order differs from the ladder's */
export function blindVerdict(order: BlindOrder, levelOf: (key: string) => number): BlindMismatch[] {
  const flat = order.flatMap((g, gi) => g.map((k) => ({ k, gi })));
  const out: BlindMismatch[] = [];
  for (let i = 0; i < flat.length; i++) {
    for (let j = i + 1; j < flat.length; j++) {
      const x = flat[i]!;
      const y = flat[j]!;
      const d = levelOf(y.k) - levelOf(x.k);
      const equal = Math.abs(d) < EPS;
      if (x.gi === y.gi) {
        if (!equal) out.push({ a: x.k, b: y.k, kind: "joined" });
      } else if (equal) out.push({ a: x.k, b: y.k, kind: "split" });
      else if (d < 0) out.push({ a: x.k, b: y.k, kind: "inverted" });
    }
  }
  return out;
}

/** Each column's mismatches in words, by the other's letter */
export function blindIssues(mismatches: BlindMismatch[], letters: Record<string, string>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const add = (k: string, s: string) => (out[k] = [...(out[k] ?? []), s]);
  for (const m of mismatches) {
    const la = letters[m.a] ?? "?";
    const lb = letters[m.b] ?? "?";
    if (m.kind === "inverted") {
      add(m.a, `the ladder puts it above ${lb}`);
      add(m.b, `the ladder puts it below ${la}`);
    } else if (m.kind === "split") {
      add(m.a, `the ladder holds it equal to ${lb}`);
      add(m.b, `the ladder holds it equal to ${la}`);
    } else {
      add(m.a, `the ladder parts it from ${lb}`);
      add(m.b, `the ladder parts it from ${la}`);
    }
  }
  return out;
}
