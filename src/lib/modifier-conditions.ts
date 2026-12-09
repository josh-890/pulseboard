// When a modifier is offered (2026-12-08): the steps it applies on (a set — empty = all) and a list of conditions
// that must all hold; within one condition any of its values will do. Pure — the value, the card, the service, the
// spheres map and the editor share it. Replaces fromStep / toStep, requiresOptionId and requiresOpening.
import type { Opening } from "@/lib/intensity-spheres";

export type ModifierCondition =
  /** One of these options (of another modifier of the strand) is chosen */
  | { kind: "option"; modifierId: string; optionIds: string[] }
  /** One of these openings is filled (strands where openings are filled — Penetration) */
  | { kind: "opening"; openings: Opening[] }
  /** A man is among the people of the act */
  | { kind: "man" }
  /** A sentence at one of these sites of hers (strands that read sentences, 2026-12-09) */
  | { kind: "site"; siteIds: string[] };

export const CONDITION_KINDS = ["option", "opening", "man", "site"] as const;

export type Applicability = { stepIds: string[]; conditions: ModifierCondition[] };

/** What the act holds that the conditions read */
export type ApplicabilityContext = {
  /** The act's step (null: a strand without steps to choose — Penetration — or none chosen yet) */
  stepId: string | null;
  chosen: ReadonlySet<string>;
  filled: ReadonlySet<Opening>;
  men: number;
  /** Her sites a sentence is at (strands that read sentences) */
  sites?: ReadonlySet<string>;
};

export function conditionHolds(c: ModifierCondition, ctx: ApplicabilityContext): boolean {
  if (c.kind === "option") return c.optionIds.some((id) => ctx.chosen.has(id));
  if (c.kind === "opening") return c.openings.some((o) => ctx.filled.has(o));
  if (c.kind === "site") return c.siteIds.some((id) => ctx.sites?.has(id));
  return ctx.men > 0;
}

/** Is the modifier offered — and does it count — on this act? */
export function modifierApplies(m: Applicability, ctx: ApplicabilityContext): boolean {
  if (m.stepIds.length && ctx.stepId && !m.stepIds.includes(ctx.stepId)) return false;
  return m.conditions.every((c) => conditionHolds(c, ctx));
}

/** Reads a stored condition list; anything malformed is dropped */
export function parseConditions(raw: unknown): ModifierCondition[] {
  if (!Array.isArray(raw)) return [];
  const out: ModifierCondition[] = [];
  for (const x of raw) {
    if (!x || typeof x !== "object") continue;
    const c = x as Record<string, unknown>;
    if (c.kind === "option" && typeof c.modifierId === "string" && Array.isArray(c.optionIds)) {
      const optionIds = c.optionIds.filter((v): v is string => typeof v === "string");
      if (optionIds.length) out.push({ kind: "option", modifierId: c.modifierId, optionIds });
    } else if (c.kind === "opening" && Array.isArray(c.openings)) {
      const openings = c.openings.filter((v): v is Opening => v === "PUSSY" || v === "ANUS" || v === "MOUTH");
      if (openings.length) out.push({ kind: "opening", openings });
    } else if (c.kind === "man") out.push({ kind: "man" });
    else if (c.kind === "site" && Array.isArray(c.siteIds)) {
      const siteIds = c.siteIds.filter((v): v is string => typeof v === "string");
      if (siteIds.length) out.push({ kind: "site", siteIds });
    }
  }
  return out;
}

/** "O1–O2", "D2, D3, D5" — runs of consecutive steps joined; null when it applies on all */
export function describeSteps(stepIds: readonly string[], steps: readonly { id: string; code: string }[]): string | null {
  if (!stepIds.length) return null;
  const idx = steps.map((s, i) => (stepIds.includes(s.id) ? i : -1)).filter((i) => i >= 0);
  if (!idx.length) return null;
  const runs: string[] = [];
  let start = idx[0]!, prev = idx[0]!;
  const flush = () => runs.push(start === prev ? steps[start]!.code : prev === start + 1 ? `${steps[start]!.code}, ${steps[prev]!.code}` : `${steps[start]!.code}–${steps[prev]!.code}`);
  for (const i of idx.slice(1)) {
    if (i === prev + 1) prev = i;
    else { flush(); start = prev = i; }
  }
  flush();
  return idx.length === 1 ? `only ${runs[0]}` : runs.join(", ");
}

const OPENING_WORD: Record<Opening, string> = { PUSSY: "pussy", ANUS: "anus", MOUTH: "mouth" };

/** A condition in words: "with Mouth", "with Mouth or Anus", "with the anus filled", "with a man" */
export function describeCondition(c: ModifierCondition, optionName: (id: string) => string | undefined, siteName: (id: string) => string | undefined = () => undefined): string {
  if (c.kind === "option") return `with ${c.optionIds.map((id) => optionName(id) ?? "?").join(" or ")}`;
  if (c.kind === "site") return `with a sentence at ${c.siteIds.map((id) => (siteName(id) ?? "?").toLowerCase()).join(" or ")}`;
  if (c.kind === "opening") return `with the ${c.openings.map((o) => OPENING_WORD[o]).join(" or ")} filled`;
  return "with a man";
}

/** After a step is deleted, or options leave: what stays of the conditions (an option condition with no option left goes) */
export function withoutOptions(conditions: ModifierCondition[], optionIds: ReadonlySet<string>, moveTo?: { from: string; to: string }): ModifierCondition[] {
  return conditions.flatMap((c): ModifierCondition[] => {
    if (c.kind !== "option") return [c];
    const ids = [...new Set(c.optionIds.map((id) => (moveTo && id === moveTo.from ? moveTo.to : id)).filter((id) => !optionIds.has(id) || (moveTo && id === moveTo.to)))];
    return ids.length ? [{ ...c, optionIds: ids }] : [];
  });
}
