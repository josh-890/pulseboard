// PROTOTYPE (2026-12-08) — throwaway. Question: is entering "contacts" (site · action · who · with what) fast enough
// in daily rating? In-memory only; nothing is saved. Delete this folder and the route when decided.

export type Site = { id: string; name: string; opening?: boolean; x: number; y: number };
export type Action = { id: string; name: string; verb: string };
export type Actor = { id: string; name: string; kind: "self" | "woman" | "man" };
export type Contact = { id: string; site: string; action: string; who: string; what: string };
export type ProtoObject = { name: string; diameterCm: number };

export const SITES: Site[] = [
  { id: "mouth", name: "Mouth", opening: true, x: 50, y: 12 },
  { id: "neck", name: "Neck", x: 50, y: 20 },
  { id: "nipples", name: "Nipples", x: 50, y: 32 },
  { id: "breasts", name: "Breasts", x: 30, y: 32 },
  { id: "clitoris", name: "Clitoris", x: 50, y: 52 },
  { id: "labia-inner", name: "Inner labia", x: 24, y: 56 },
  { id: "labia-outer", name: "Outer labia", x: 76, y: 56 },
  { id: "pussy", name: "Pussy", opening: true, x: 50, y: 60 },
  { id: "perineum", name: "Perineum", x: 50, y: 66 },
  { id: "anus", name: "Anus", opening: true, x: 50, y: 72 },
  { id: "buttocks", name: "Buttocks", x: 78, y: 74 },
];

export const ACTIONS: Action[] = [
  { id: "insert", name: "insert", verb: "in" },
  { id: "touch", name: "touch", verb: "on" },
  { id: "lick", name: "lick", verb: "licks" },
  { id: "clamp", name: "clamp", verb: "clamped" },
  { id: "pull", name: "pull", verb: "pulled" },
  { id: "spread", name: "spread", verb: "spread" },
  { id: "pump", name: "pump", verb: "pumped" },
  { id: "weight", name: "weight", verb: "weighted" },
];

/** The site table: which actions a site takes */
export const SITE_ACTIONS: Record<string, string[]> = {
  mouth: ["insert", "touch"],
  neck: ["touch", "lick"],
  nipples: ["touch", "lick", "clamp", "pull", "pump", "weight"],
  breasts: ["touch", "lick", "pump"],
  clitoris: ["touch", "lick", "clamp", "pull", "pump", "weight"],
  "labia-inner": ["touch", "lick", "clamp", "pull", "spread", "weight"],
  "labia-outer": ["touch", "lick", "clamp", "pull", "spread"],
  pussy: ["insert", "touch", "lick", "spread", "pump"],
  perineum: ["touch", "lick"],
  anus: ["insert", "touch", "lick", "spread"],
  buttocks: ["touch", "spread"],
};

export const ACTORS: Actor[] = [
  { id: "W1", name: "W1 (herself)", kind: "self" },
  { id: "W2", name: "W2", kind: "woman" },
  { id: "M1", name: "M1", kind: "man" },
  { id: "M2", name: "M2", kind: "man" },
];

/** With what — by action and who; the first is the default */
export function whatFor(action: string, who: Actor | undefined, objects: ProtoObject[]): string[] {
  const obj = objects.map((o) => `object: ${o.name}`);
  const hands = ["fingers 1–2", "fingers 3–4", "hand"];
  switch (action) {
    case "insert":
      if (who?.kind === "man") return ["penis", "tongue", ...hands, "fist", ...obj];
      if (who?.kind === "woman") return ["strap-on: Strap-on dildo", "fingers 1–2", "fingers 3–4", "fist", "tongue", ...obj];
      return ["fingers 1–2", "fingers 3–4", "fist", ...obj];
    case "touch": return ["fingers", "hand", "tongue", "penis", ...obj];
    case "lick": return ["tongue"];
    case "clamp": return ["clamps", "clothespins", "chain clamps"];
    case "pull": return ["fingers", "clamps + chain", "weights"];
    case "spread": return ["fingers", "hands", "speculum"];
    case "pump": return ["pump"];
    case "weight": return ["light weights", "heavy weights"];
    default: return ["fingers"];
  }
}

export const defaultWho = (site: string, action: string) => (action === "insert" && site !== "mouth" ? "M1" : action === "lick" ? "M1" : "W1");

export type Preset = { name: string; contacts: Omit<Contact, "id">[] };
export const PRESETS: Preset[] = [
  { name: "DP", contacts: [{ site: "pussy", action: "insert", who: "M1", what: "penis" }, { site: "anus", action: "insert", who: "M2", what: "penis" }] },
  { name: "Strap-on", contacts: [{ site: "pussy", action: "insert", who: "W2", what: "strap-on: Strap-on dildo" }] },
  { name: "Nipple clamps", contacts: [{ site: "nipples", action: "clamp", who: "W1", what: "clamps" }] },
  { name: "Pussy pump", contacts: [{ site: "pussy", action: "pump", who: "W1", what: "pump" }] },
  { name: "Cunnilingus", contacts: [{ site: "pussy", action: "lick", who: "M1", what: "tongue" }] },
  { name: "Touching", contacts: [{ site: "nipples", action: "touch", who: "W1", what: "fingers" }] },
];

let n = 0;
export const newId = () => `c${++n}`;

/** What the app would derive — roles and surcharges, roughly (prototype arithmetic) */
export function derive(contacts: Contact[]): string[] {
  const out: string[] = [];
  const others = contacts.filter((c) => c.who !== "W1");
  if (others.length) out.push(`W1 receives · gives: ${[...new Set(others.map((c) => c.who))].join(", ")}`);
  else if (contacts.length) out.push("W1 by herself");
  for (const site of ["pussy", "anus", "mouth"]) {
    const ins = contacts.filter((c) => c.site === site && c.action === "insert");
    if (ins.length >= 2) out.push(`same opening (${site}) +${2 * (ins.length - 1)}`);
  }
  const filled = new Set(contacts.filter((c) => c.action === "insert").map((c) => c.site));
  if (filled.size >= 2) out.push(`${filled.size} openings at once`);
  const partners = new Set(contacts.filter((c) => c.action === "insert" && c.who !== "W1").map((c) => c.who));
  if (partners.size >= 2) out.push(`several (${partners.size}) +${partners.size >= 5 ? 2 : partners.size >= 3 ? 1.5 : 1}`);
  if (contacts.some((c) => c.site === "anus")) out.push("anus: graded points + Anal focus offered");
  for (const c of contacts) if (c.what.startsWith("object:") || c.what.startsWith("strap-on:")) out.push(`${c.what.split(": ")[1]} in the ${c.site}: load by Ø (BI)`);
  return out;
}

export const siteName = (id: string) => SITES.find((s) => s.id === id)?.name ?? id;
export const actorName = (id: string) => ACTORS.find((a) => a.id === id)?.name ?? id;
export const sentence = (c: Contact) =>
  c.action === "insert" ? `${actorName(c.who)} · ${c.what} in the ${siteName(c.site).toLowerCase()}` : `${siteName(c.site)} ${c.action} · ${actorName(c.who)} · ${c.what}`;
