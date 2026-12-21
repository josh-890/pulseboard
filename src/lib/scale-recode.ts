// Scale calibration — recoding levels between versions (pure). v2 → v2.1 (2026-12-21): the intimate area leaves E for
// the opening's detail grade (VP pussy, VA anus when the taboo zone was the anus); the old V opening levels move up by
// three (0 closed → 1 natural); U, O and R get a new level 1; Z gets "not in view" and "hinted" below.

/** v2 levels → v2.1 levels (round-2 items and placed photos) */
export function recodeV2to21(v2: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  const port = v2.T === 1 ? "VA" : "VP";
  for (const [k, o] of Object.entries(v2)) {
    if (!o && k !== "H") continue;
    if (k === "E") { out.E = Math.min(o, 2); if (o === 3) out[port] = Math.max(out[port] ?? 0, 1); }
    else if (k === "V") out[port] = Math.max(out[port] ?? 0, o === 0 ? 1 : o + 3);
    else if (k === "Z") out.Z = o + 2;
    else if (k === "U" || k === "O" || k === "R") out[k] = o + 1;
    else out[k] = o;
  }
  return out;
}
