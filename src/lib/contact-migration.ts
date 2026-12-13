// The contact model's translation (slice 3, 2026-12-09): an act of the old shape — Region, Means / object, fills,
// Oral target, Throat, Depth, 2nd opening … — as sentences. Pure, on abstract people so the same rules serve acts
// (women by contribution, men by M-position) and presets (W1…, M1…). Names throughout; the service resolves ids.

export type Ref = string; // "W:<contribution>" / "M:<position>" for acts, "W1" / "M1" for presets
export type OldAct = {
  strand: string;
  stepCode: string | null;
  /** The women in order with their roles */
  women: { ref: Ref; role: "SELF" | "RECEIVES" | "GIVES" | "BOTH" }[];
  men: Ref[];
  /** [modifier, option] chosen on the act */
  options: [string, string][];
  object: string | null;
  fills: { opening: "PUSSY" | "ANUS" | "MOUTH"; man: Ref | null; woman: Ref | null; object: string | null }[];
  mouthDeep: boolean;
};
export type NamedContact = { actor: Ref; target: Ref; site: string; action: string; with: string | null; extras: string[] };
export type Translation = { contacts: NamedContact[]; inTurn: number | null; replaced: [string, string][]; notes: string[] };

/** The modifiers the sentences take over — removed from the act */
export const REPLACED = new Set(["Region", "Means", "Throat", "Depth", "2nd opening", "Several objects", "Condom", "Rough", "In turn", "Expelling", "Target", "Deep", "From"]);
export const CONVERTED_STRANDS = ["Showing herself", "Openings", "On the body", "Stimulation", "Oral", "Penetration"];

const SITE_OF_OPENING = { PUSSY: "Pussy", ANUS: "Anus", MOUTH: "Mouth" } as const;
const GENERIC_SECOND = { light: "Toy S (generic)", heavy: "Toy L (generic)", extreme: "Toy XL (generic)" } as Record<string, string>;
const PUMP_OF: Record<string, string> = { Nipples: "nipple pump", Clitoris: "clit pump", Pussy: "pussy pump" };

/** Which action a site takes — the service passes the site × action table by names */
export type Allowed = (site: string, action: string) => boolean;

/** The load an object brings at an opening site (by names) — to place one object among several regions */
export type LoadOf = (object: string, site: string) => number;

export function translateAct(a: OldAct, allowed: Allowed, loadOf: LoadOf = () => 0): Translation {
  const out: NamedContact[] = [];
  const notes: string[] = [];
  const opt = (mod: string) => a.options.filter(([m]) => m === mod).map(([, o]) => o);
  const replaced = a.options.filter(([m]) => REPLACED.has(m));
  const inTurn = opt("In turn").length ? 3 : null;
  const receiving = a.women.filter((w) => w.role === "SELF" || w.role === "RECEIVES" || w.role === "BOTH");
  const giver = a.women.find((w) => w.role === "GIVES" || w.role === "BOTH");
  /** Who acts on her: herself alone, else the first man, else the woman who gives */
  const actorFor = (w: OldAct["women"][number]): Ref => (w.role === "SELF" ? w.ref : (a.men[0] ?? (giver && giver.ref !== w.ref ? giver.ref : w.ref)));
  const push = (c: NamedContact) => {
    if (allowed(c.site, c.action)) out.push(c);
    else notes.push(`${c.action} at ${c.site} is not possible — left out`);
  };

  switch (a.strand) {
    case "Showing herself": {
      // Delta is pussy, perineum and anus in one view: it stands for them
      const regions = opt("Region").includes("Delta") ? opt("Region").filter((r) => r !== "Pussy" && r !== "Anus") : opt("Region");
      for (const w of receiving) for (const r of regions) push({ actor: actorFor(w), target: w.ref, site: r, action: "show", with: null, extras: [] });
      break;
    }
    case "Openings": {
      const regions = opt("Region").length ? opt("Region") : ["Pussy"];
      for (const w of receiving) {
        const actor = actorFor(w);
        if (!a.object && !regions.includes("Mouth")) notes.push("no object on the act — 1 finger assumed");
        // one object among several regions: where it weighs most; the others a finger
        const home = a.object ? regions.reduce((best, r) => (loadOf(a.object!, r) > loadOf(a.object!, best) ? r : best), regions[0]!) : null;
        for (const r of regions) {
          // Openings is fingers or a toy; a man in her mouth (a facefuck) is his penis
          const what = a.object && r === home ? a.object : r === "Mouth" && actor.startsWith("M") ? "Penis" : "1 finger";
          const extras: string[] = [];
          if (r !== "Mouth") for (const d of opt("Depth")) extras.push(`Depth:${d}`);
          if (r === "Mouth" && opt("Throat").length) extras.push("Depth · mouth:deep", "Lead · mouth:he leads");
          push({ actor, target: w.ref, site: r, action: "insert", with: what, extras });
          if (opt("Several objects").length) push({ actor, target: w.ref, site: r, action: "insert", with: what, extras: [] });
        }
        for (const second of opt("2nd opening")) {
          const other = regions.includes("Anus") ? "Pussy" : "Anus";
          push({ actor, target: w.ref, site: other, action: "insert", with: GENERIC_SECOND[second] ?? "Toy M (generic)", extras: [] });
          notes.push(`2nd opening ${second} — ${GENERIC_SECOND[second] ?? "Toy M (generic)"} assumed in the ${other.toLowerCase()}`);
        }
        if (opt("Expelling").length) push({ actor: w.ref, target: w.ref, site: regions.find((r) => r !== "Mouth") ?? "Pussy", action: "expel", with: null, extras: [] });
      }
      break;
    }
    case "On the body": {
      const action = { A1: "touch", A2: "pull", A3: "pump", A4: "weight" }[a.stepCode ?? ""] ?? "touch";
      const pump = opt("Means").includes("Pump");
      for (const w of receiving) for (const region of opt("Region")) {
        const act = pump ? "pump" : action;
        // a pump at the labia is the pussy pump
        const r = act === "pump" && (region === "Inner labia" || region === "Outer labia") ? "Pussy" : region;
        const tool = act === "pump" ? (PUMP_OF[r] ?? "nipple pump") : act === "weight" ? "weights" : "fingers";
        if (allowed(r, act)) push({ actor: actorFor(w), target: w.ref, site: r, action: act, with: tool, extras: [] });
        else push({ actor: actorFor(w), target: w.ref, site: r, action: "touch", with: "fingers", extras: [] });
      }
      break;
    }
    case "Stimulation": {
      // she gives at a man: his penis by hand (at a woman, the woman's side below covers it)
      for (const w of a.women.filter((x) => x.role === "GIVES" || x.role === "BOTH")) {
        const other = a.women.find((x) => x.ref !== w.ref && (x.role === "RECEIVES" || x.role === "BOTH"));
        if (!other && a.men[0]) push({ actor: w.ref, target: a.men[0], site: "Penis", action: "touch", with: "hand", extras: [] });
      }
      const regions = opt("Region");
      const openings = regions.filter((r) => r === "Pussy" || r === "Anus");
      // the object in the opening where it weighs most; the other regions touched
      const home = a.object && openings.length ? openings.reduce((best, r) => (loadOf(a.object!, r) > loadOf(a.object!, best) ? r : best), openings[0]!) : null;
      for (const w of receiving) for (const r of regions) {
        if (r === home) push({ actor: actorFor(w), target: w.ref, site: r, action: "insert", with: a.object, extras: [] });
        else push({ actor: actorFor(w), target: w.ref, site: r, action: "touch", with: "fingers", extras: [] });
      }
      break;
    }
    case "Oral": {
      const target = opt("Target")[0] ?? "Genital";
      const deep = opt("Deep").length > 0;
      for (const w of a.women) {
        if (w.role === "GIVES" || w.role === "BOTH") {
          const other = a.women.find((x) => x.ref !== w.ref && (x.role === "RECEIVES" || x.role === "BOTH"));
          if (other) push({ actor: w.ref, target: other.ref, site: target === "Anus" ? "Anus" : "Pussy", action: "lick", with: "tongue", extras: [] });
          else if (a.men[0]) {
            if (target === "Anus") push({ actor: w.ref, target: a.men[0], site: "His anus", action: "lick", with: "tongue", extras: [] });
            else push({ actor: a.men[0], target: w.ref, site: "Mouth", action: "insert", with: "Penis", extras: deep ? ["Depth · mouth:deep"] : [] });
          }
        }
        if (w.role === "RECEIVES" || w.role === "BOTH") {
          const actor = a.men[0] ?? a.women.find((x) => x.ref !== w.ref)?.ref;
          if (actor) push({ actor, target: w.ref, site: target === "Anus" ? "Anus" : "Pussy", action: "lick", with: "tongue", extras: [] });
        }
      }
      break;
    }
    case "Penetration": {
      const her = a.women.find((w) => w.role === "RECEIVES") ?? a.women[0];
      if (!her) break;
      let condom = opt("Condom").length > 0, rough = opt("Rough").length > 0;
      for (const f of a.fills) {
        const site = SITE_OF_OPENING[f.opening];
        const extras: string[] = [];
        if (f.man && condom) { extras.push("Condom:condom"); condom = false; }
        if (rough && (f.man || f.woman)) { extras.push("Pace:rough"); rough = false; }
        if (f.opening === "MOUTH" && a.mouthDeep && f.man) extras.push("Depth · mouth:deep");
        if (f.man) push({ actor: f.man, target: her.ref, site, action: "insert", with: "Penis", extras });
        else if (f.woman) push({ actor: f.woman, target: her.ref, site, action: "insert", with: f.object ?? "Strap-on dildo", extras });
        else if (f.object) push({ actor: her.ref, target: her.ref, site, action: "insert", with: f.object, extras });
      }
      break;
    }
  }
  // the same sentence from both sides (two women) counts once
  const seen = new Set<string>();
  const contacts = out.filter((c) => { const k = JSON.stringify([c.actor, c.target, c.site, c.action, c.with, [...c.extras].sort()]); return seen.has(k) ? false : (seen.add(k), true); });
  return { contacts, inTurn, replaced, notes };
}
