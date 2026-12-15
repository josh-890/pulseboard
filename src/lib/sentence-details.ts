// The details a sentence's "+" menus offer (scene-description, 2026-12-15): set per action family (seeded by its rule),
// a verb may switch single details on or off. Pure — shared by the catalogue editor, the description editor and the
// transfer. Extras are not listed: they keep their own port / step scope.

export const SENTENCE_DETAILS = ["with", "size", "object", "leads", "ways", "depth", "grade", "fluid", "result"] as const;
export type SentenceDetail = (typeof SENTENCE_DETAILS)[number];

export const SENTENCE_DETAIL_LABELS: Record<SentenceDetail, string> = {
  with: "with (means port)", size: "size", object: "object", leads: "who leads", ways: "ways", depth: "depth", grade: "grade", fluid: "fluid", result: "result",
};

/** The starting details of a family by its rule */
export const DEFAULT_DETAILS: Record<string, SentenceDetail[]> = {
  SHOW: ["ways", "grade"],
  CONTACT: ["with", "size", "leads", "ways"],
  INSERT: ["with", "size", "object", "leads", "ways", "depth", "grade"],
  MANIPULATE: ["with", "size", "object", "leads", "ways", "grade", "result"],
  FLUID: ["with", "ways", "fluid", "result"],
  AUDIENCE: ["ways"],
  CONTROL: ["with", "object", "ways", "result"],
  NONE: ["with", "ways"],
};

export const isDetail = (x: string): x is SentenceDetail => (SENTENCE_DETAILS as readonly string[]).includes(x);

/** A verb's details: its family's, with its own switches; no family — the NONE defaults */
export function detailsOf(familyDetails: string[] | null, on: string[], off: string[]): SentenceDetail[] {
  const base = familyDetails ?? DEFAULT_DETAILS.NONE;
  return SENTENCE_DETAILS.filter((d) => (base.includes(d) || on.includes(d)) && !off.includes(d));
}
