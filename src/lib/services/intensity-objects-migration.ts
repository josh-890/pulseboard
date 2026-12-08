import type { Prisma } from "@/generated/prisma/client";
import { DEFAULT_OBJECT_SCALE, OBJECT_SCALE_KEY, type ObjectKind } from "@/lib/intensity-objects";
import type { Opening } from "@/lib/intensity-spheres";
import { getSphereValues } from "@/lib/services/photo-act-value-service";

// Objects (ADR-0036 amendment 2026-12-07) — the data step, run by scripts/intensity-objects.ts inside one
// transaction (the dry run rolls it back, so its report is exactly what --apply does):
//   1. the object groups and objects of the researched table (approved 2026-12-07), and the scale;
//   2. Openings and Stimulation take an object: each act's Means option becomes its object, the Means modifier goes;
//   3. the Penetration fillings become objects;
//   4. the presets follow (Means → object, filling names → object names);
//   5. the anus is graded per strand (no longer +1.5 everywhere); Penetration's fixed 1.5 becomes catalogue data;
//   6. an "Anal focus" toggle (+0.5) in every strand with Region Anus, and in Penetration while the anus is filled.
// A second run changes nothing: everything is looked up by name first.

type Tx = Prisma.TransactionClient;

export const OBJECT_GROUPS = [
  "Generic", "Body", "Dildos", "Plugs", "Fantasy", "Beads & balls", "Vibrators", "Medical", "Gags",
  "Bottles & cans", "Household", "Food", "Sports balls", "Absurd",
] as const;
type Group = (typeof OBJECT_GROUPS)[number];

/** name, kind, group, Ø cm, form 1–5, texture 1–5, weird 0–3, openings (V A M), hint */
type Seed = [string, ObjectKind, Group, number, number, number, number, string, string];
export const OBJECT_SEED: Seed[] = [
  ["Toy S (generic)", "TOY", "Generic", 2.5, 1, 1, 0, "VAM", "For an unknown toy"],
  ["Toy M (generic)", "TOY", "Generic", 3.8, 2, 1, 0, "VAM", "Was the means / filling “Toy”"],
  ["Toy L (generic)", "TOY", "Generic", 5.0, 2, 1, 0, "VAM", "Was “Large toy”"],
  ["Toy XL (generic)", "TOY", "Generic", 6.5, 2, 1, 0, "VA", "Was “Huge toy”"],
  ["Toy XXL (generic)", "TOY", "Generic", 8.0, 3, 1, 0, "VA", "Beyond XL"],
  ["Everyday object (generic)", "EVERYDAY", "Generic", 4.0, 2, 1, 1, "VAM", "Was “Everyday object”"],
  ["Absurd object (generic)", "ABSURD", "Generic", 4.0, 3, 1, 2, "VAM", "Was “Absurd object”"],

  ["1 finger", "BODY", "Body", 1.8, 1, 1, 0, "VAM", "Finger width at the middle joint"],
  ["2 fingers", "BODY", "Body", 3.2, 2, 1, 0, "VAM", "Was “1–2 fingers”"],
  ["3 fingers", "BODY", "Body", 4.3, 2, 1, 0, "VAM", "Was “3+ fingers”"],
  ["4 fingers", "BODY", "Body", 5.5, 2, 1, 0, "VA", "Four fingers bunched"],
  ["Hand (to the knuckles)", "BODY", "Body", 7.5, 3, 1, 0, "VA", "Palm width ♀ ~7.5 / ♂ ~8.5 cm"],
  ["Fist", "BODY", "Body", 8.5, 3, 2, 0, "VA", "Knuckles: an uneven contour"],
  ["Two hands", "BODY", "Body", 11, 4, 2, 1, "VA", "Beyond every table"],
  ["Toes", "BODY", "Body", 3.5, 3, 1, 1, "VAM", "Toes bunched"],
  ["Foot", "BODY", "Body", 9, 4, 2, 2, "VA", "Foot to the instep"],

  ["Slim dildo", "TOY", "Dildos", 2.8, 1, 1, 0, "VAM", "Beginner size"],
  ["Realistic dildo M", "TOY", "Dildos", 4.0, 2, 2, 0, "VAM", ""],
  ["Realistic dildo L", "TOY", "Dildos", 5.0, 2, 2, 0, "VAM", ""],
  ["Realistic dildo XL", "TOY", "Dildos", 6.0, 2, 2, 0, "VA", ""],
  ["Realistic dildo XXL", "TOY", "Dildos", 7.5, 2, 2, 1, "VA", "Novelty size"],
  ["Double-ended dildo", "TOY", "Dildos", 3.8, 2, 1, 0, "VA", "Two people or two openings"],
  ["Strap-on dildo", "TOY", "Dildos", 4.0, 2, 2, 0, "VAM", "With a harness"],
  ["Machine attachment", "TOY", "Dildos", 4.0, 2, 2, 0, "VAM", "On a sex machine; its pace is the strand's"],
  ["Ribbed dildo", "TOY", "Dildos", 4.0, 2, 3, 0, "VA", "Ribs around"],
  ["Studded dildo", "TOY", "Dildos", 4.0, 2, 4, 0, "VA", "High nubs"],
  ["Glass dildo", "TOY", "Dildos", 3.5, 2, 3, 0, "VAM", "Often with glass nubs or spirals"],
  ["Glass dildo L", "TOY", "Dildos", 5.0, 2, 2, 0, "VA", "Borosilicate"],
  ["Steel dildo", "TOY", "Dildos", 3.8, 2, 1, 0, "VA", "Heavy, smooth"],

  ["Butt plug XS", "TOY", "Plugs", 2.5, 3, 1, 0, "VA", "Cone and neck = form 3"],
  ["Butt plug S", "TOY", "Plugs", 3.0, 3, 1, 0, "VA", ""],
  ["Butt plug M", "TOY", "Plugs", 3.8, 3, 1, 0, "VA", ""],
  ["Butt plug L", "TOY", "Plugs", 4.5, 3, 1, 0, "VA", ""],
  ["Butt plug XL", "TOY", "Plugs", 5.5, 3, 1, 0, "VA", ""],
  ["Butt plug XXL", "TOY", "Plugs", 7.0, 3, 1, 0, "VA", ""],
  ["Tunnel plug (hollow)", "TOY", "Plugs", 4.5, 3, 1, 1, "VA", "Holds open"],
  ["Plug with tail", "TOY", "Plugs", 3.5, 3, 1, 1, "A", "Pet play"],
  ["Inflatable plug (inflated)", "TOY", "Plugs", 7.5, 3, 1, 1, "VA", "Estimate it inflated"],
  ["Metal plug", "TOY", "Plugs", 3.5, 3, 1, 0, "VA", "Steel; heavy, cold"],
  ["Glass plug", "TOY", "Plugs", 3.5, 3, 1, 0, "VA", "Borosilicate"],
  ["Anal hook (ball)", "TOY", "Plugs", 3.0, 3, 1, 1, "A", "Bondage, with a rope"],

  ["Spiked silicone dildo", "TOY", "Fantasy", 4.2, 3, 5, 1, "VA", "Soft spikes; texture at its most"],
  ["Ripple / stacked-ball dildo", "TOY", "Fantasy", 4.5, 4, 1, 0, "VA", "Balls on top of each other, abrupt changes"],
  ["Knotted dildo M", "TOY", "Fantasy", 5.0, 4, 2, 1, "VA", "Fantasy with a knot at the base"],
  ["Knotted dildo L", "TOY", "Fantasy", 6.5, 4, 2, 1, "VA", ""],
  ["Fantasy dildo M", "TOY", "Fantasy", 5.0, 4, 3, 1, "VA", "Fantasy form, scales or grooves"],
  ["Fantasy dildo L", "TOY", "Fantasy", 6.5, 4, 3, 1, "VA", ""],
  ["Fantasy dildo XL", "TOY", "Fantasy", 8.0, 5, 4, 1, "VA", "Extreme fantasy form"],
  ["Tentacle dildo", "TOY", "Fantasy", 4.5, 4, 4, 1, "VA", "Suction-cup texture"],
  ["Animal-shaped dildo", "TOY", "Fantasy", 7.0, 4, 3, 2, "VA", "Animal form"],
  ["Arm-shaped dildo", "TOY", "Fantasy", 9.0, 3, 2, 2, "VA", "Novelty forearm / fist"],

  ["Anal beads S", "TOY", "Beads & balls", 2.0, 3, 1, 0, "VA", "A chain of beads"],
  ["Anal beads L", "TOY", "Beads & balls", 3.5, 3, 1, 0, "VA", ""],
  ["Graduated beads", "TOY", "Beads & balls", 4.5, 4, 1, 0, "VA", "Rising size; Ø of the largest"],
  ["Love eggs (Kegel balls)", "TOY", "Beads & balls", 3.2, 1, 1, 0, "V", "Pelvic floor balls"],
  ["Ben Wa balls", "TOY", "Beads & balls", 2.5, 1, 1, 0, "VA", "Metal balls without a string"],

  ["Bullet vibrator", "TOY", "Vibrators", 2.0, 1, 1, 0, "VAM", ""],
  ["Vibrating egg", "TOY", "Vibrators", 3.0, 1, 1, 0, "VA", "Remote controlled"],
  ["Rabbit vibrator", "TOY", "Vibrators", 3.8, 2, 2, 0, "V", "With a clitoral arm"],
  ["G-spot vibrator", "TOY", "Vibrators", 3.5, 2, 1, 0, "VA", "Curved head"],
  ["Wand head", "TOY", "Vibrators", 6.0, 1, 1, 1, "V", "Head of a wand massager; inserting it is unusual"],

  ["Dilator S", "TOY", "Medical", 2.0, 1, 1, 0, "VA", "Dilator set"],
  ["Dilator L", "TOY", "Medical", 4.0, 1, 1, 0, "VA", "Dilator set"],
  ["Speculum (open)", "TOY", "Medical", 4.5, 1, 1, 1, "VA", "Spreads; Ø opened"],
  ["Anal retractor / speculum", "TOY", "Medical", 5.0, 1, 1, 1, "A", "Spreads; Ø opened"],

  ["Ball gag", "TOY", "Gags", 4.5, 1, 1, 1, "M", ""],
  ["Ring gag", "TOY", "Gags", 5.0, 1, 1, 1, "M", "Holds the mouth open"],
  ["Spider gag", "TOY", "Gags", 5.0, 2, 1, 2, "M", "A ring with hooks"],
  ["Dildo gag", "TOY", "Gags", 3.8, 2, 2, 1, "M", "A dildo inward"],
  ["Bit gag", "TOY", "Gags", 2.5, 1, 1, 1, "M", "A bar across"],

  ["Wine bottle (neck)", "EVERYDAY", "Bottles & cans", 3.0, 2, 1, 1, "VAM", "0.75 l, the neck"],
  ["Wine bottle (body)", "EVERYDAY", "Bottles & cans", 7.5, 2, 1, 2, "VA", "0.75 l Bordeaux ~7.5 cm"],
  ["Beer bottle (neck)", "EVERYDAY", "Bottles & cans", 2.6, 2, 1, 1, "VAM", "The neck"],
  ["Beer bottle (body)", "EVERYDAY", "Bottles & cans", 6.3, 2, 1, 2, "VA", "Euro bottle 0.5 l ~6.9, longneck ~6.0"],
  ["Champagne bottle (neck)", "EVERYDAY", "Bottles & cans", 3.0, 2, 1, 1, "VA", "The neck"],
  ["Champagne bottle (body)", "EVERYDAY", "Bottles & cans", 9.0, 2, 1, 2, "VA", "0.75 l ~9 cm"],
  ["Drink can", "EVERYDAY", "Bottles & cans", 6.6, 1, 1, 2, "VA", "330 ml standard 6.6 cm; slim 5.8"],
  ["Spray can (empty)", "EVERYDAY", "Bottles & cans", 5.3, 2, 1, 2, "VA", "Aerosol can"],
  ["Water bottle 0.5 l", "EVERYDAY", "Bottles & cans", 6.5, 2, 2, 1, "VA", "PET, grooves"],
  ["Shampoo bottle (round)", "EVERYDAY", "Bottles & cans", 5.0, 2, 1, 1, "VA", ""],
  ["Roll-on deodorant", "EVERYDAY", "Bottles & cans", 4.0, 1, 1, 1, "VA", ""],

  ["Taper candle", "EVERYDAY", "Household", 2.2, 1, 1, 1, "VA", "Standard ~2.2 cm"],
  ["Pillar candle", "EVERYDAY", "Household", 6.0, 1, 1, 1, "VA", ""],
  ["Hairbrush handle", "EVERYDAY", "Household", 2.8, 2, 1, 1, "VA", ""],
  ["Toothbrush (handle)", "EVERYDAY", "Household", 1.5, 1, 1, 1, "VA", ""],
  ["Marker / pen", "EVERYDAY", "Household", 1.8, 1, 1, 1, "VA", ""],
  ["Lipstick", "EVERYDAY", "Household", 1.8, 1, 1, 1, "VA", ""],
  ["Rolling pin (handle)", "EVERYDAY", "Household", 3.0, 1, 1, 1, "VA", ""],
  ["Rolling pin (body)", "EVERYDAY", "Household", 5.5, 1, 1, 2, "VA", ""],
  ["Wooden spoon (handle)", "EVERYDAY", "Household", 1.5, 1, 1, 1, "VA", ""],
  ["Whisk (handle)", "EVERYDAY", "Household", 2.5, 1, 1, 2, "VA", ""],
  ["Broom / mop handle", "EVERYDAY", "Household", 2.5, 1, 1, 2, "VA", ""],
  ["Dumbbell handle", "EVERYDAY", "Household", 3.0, 1, 3, 2, "VA", "Knurling = texture"],
  ["Baseball bat (handle)", "EVERYDAY", "Household", 2.7, 2, 1, 2, "VA", ""],
  ["Baseball bat (barrel)", "EVERYDAY", "Household", 6.7, 2, 1, 3, "VA", ""],
  ["Microphone", "EVERYDAY", "Household", 5.0, 3, 3, 2, "VAM", "Head with a grille"],
  ["Remote control", "EVERYDAY", "Household", 5.0, 3, 3, 2, "VA", "Edged, buttons"],
  ["Smartphone", "EVERYDAY", "Household", 7.0, 3, 1, 3, "VA", "Edged width"],
  ["Furniture leg / bedpost", "EVERYDAY", "Household", 5.0, 3, 1, 2, "VA", "Turned wood"],
  ["Garden hose", "EVERYDAY", "Household", 2.0, 1, 2, 2, "VA", ""],
  ["Funnel", "EVERYDAY", "Household", 6.0, 2, 1, 2, "VAM", "Tapering; estimate Ø at the depth reached"],
  ["PVC pipe", "EVERYDAY", "Household", 4.0, 1, 1, 2, "VA", ""],
  ["Plunger handle", "EVERYDAY", "Household", 2.5, 1, 1, 3, "VA", "Ridiculing"],

  ["Cucumber (mini)", "EVERYDAY", "Food", 3.2, 1, 2, 1, "VAM", ""],
  ["Cucumber", "EVERYDAY", "Food", 4.5, 1, 2, 1, "VAM", ""],
  ["Zucchini", "EVERYDAY", "Food", 5.5, 1, 1, 1, "VA", ""],
  ["Carrot", "EVERYDAY", "Food", 3.0, 2, 2, 1, "VA", "Tapering"],
  ["Parsnip", "EVERYDAY", "Food", 4.5, 2, 2, 1, "VA", "Tapering"],
  ["Banana", "EVERYDAY", "Food", 3.8, 2, 1, 1, "VAM", "Curved, edged"],
  ["Plantain", "EVERYDAY", "Food", 4.5, 2, 1, 1, "VA", ""],
  ["Leek", "EVERYDAY", "Food", 3.5, 1, 2, 2, "VA", ""],
  ["Corn cob", "EVERYDAY", "Food", 5.0, 2, 4, 2, "VA", "Kernels = strong nubs"],
  ["Eggplant", "EVERYDAY", "Food", 8.0, 2, 1, 2, "VA", ""],
  ["Sausage", "EVERYDAY", "Food", 3.0, 1, 1, 2, "VAM", ""],
  ["Salami", "EVERYDAY", "Food", 5.0, 1, 2, 2, "VA", ""],
  ["Baguette", "EVERYDAY", "Food", 6.0, 1, 3, 2, "VA", "Crust = texture"],
  ["Hen's egg", "EVERYDAY", "Food", 4.4, 1, 1, 2, "VA", "Size L ~4.4 cm across"],
  ["Lime", "EVERYDAY", "Food", 4.5, 1, 2, 2, "VA", ""],
  ["Lemon", "EVERYDAY", "Food", 5.5, 1, 2, 2, "VA", ""],
  ["Potato", "EVERYDAY", "Food", 6.0, 2, 1, 2, "VA", ""],
  ["Apple", "EVERYDAY", "Food", 7.5, 1, 1, 2, "VA", ""],
  ["Ice dildo", "EVERYDAY", "Food", 3.8, 2, 1, 1, "VA", "Frozen in a mould; the cold counts as weird"],

  ["Ping-pong ball", "ABSURD", "Sports balls", 4.0, 1, 1, 2, "VA", "ITTF 40 mm"],
  ["Golf ball", "ABSURD", "Sports balls", 4.3, 1, 3, 2, "VA", "≥ 42.67 mm; dimples = texture"],
  ["Billiard ball", "ABSURD", "Sports balls", 5.7, 1, 1, 2, "VA", "57.2 mm"],
  ["Tennis ball", "ABSURD", "Sports balls", 6.7, 1, 2, 2, "VA", "ITF 6.54–6.86 cm; felt"],
  ["Baseball", "ABSURD", "Sports balls", 7.4, 1, 2, 3, "VA", "7.3–7.5 cm; seam"],

  ["Figurine / statuette", "ABSURD", "Absurd", 4.0, 5, 3, 3, "VA", "An uneven figure"],
  ["Trophy", "ABSURD", "Absurd", 6.0, 4, 2, 3, "VA", "Ridiculing"],
  ["Bowling pin (neck)", "ABSURD", "Absurd", 4.5, 3, 1, 3, "VA", ""],
  ["Traffic cone (tip)", "ABSURD", "Absurd", 10, 1, 2, 3, "VA", "A cone; Ø at the depth reached"],
];

/** The old Means options and fillings → the object that takes their place */
export const MEANS_TO_OBJECT: Record<string, string> = {
  "1–2 fingers": "2 fingers",
  "3+ fingers": "3 fingers",
  Toy: "Toy M (generic)",
  "Large toy": "Toy L (generic)",
  "Everyday object": "Everyday object (generic)",
  "Absurd object": "Absurd object (generic)",
};
export const FILLING_TO_OBJECT: Record<string, string> = {
  Toy: "Toy M (generic)",
  "Large toy": "Toy L (generic)",
  "Huge toy": "Toy XL (generic)",
  "1–2 fingers": "2 fingers",
  "3+ fingers": "3 fingers",
  Fist: "Fist",
};
/** Strands whose means becomes an object */
export const OBJECT_STRANDS = ["Openings", "Stimulation"];
/** The anus graded by what happens (was +1.5 everywhere); strands not named keep theirs */
export const ANUS_POINTS: Record<string, number> = { "Showing herself": 0.5, "On the body": 0.5, Stimulation: 1, Openings: 1 };
export const PENETRATION_ANUS = 1.5;
export const ANAL_FOCUS = { name: "Anal focus", points: 0.5, hint: "The act centres on her anus" };

const OPEN: Record<string, Opening> = { V: "PUSSY", A: "ANUS", M: "MOUTH" };

export type ObjectsReport = {
  groups: number;
  objects: number;
  objectStrands: string[];
  means: string[];
  fills: string[];
  presets: string[];
  anus: string[];
  focus: string[];
  problems: string[];
  /** Every act whose value changes: "Person · session · strand: 6 → 6.5" — biggest moves first */
  changes: string[];
  moved: number;
};

type PresetJson = { options?: [string, string][]; fills?: [string, number | string][]; object?: string | null; [k: string]: unknown };

export async function migrateObjects(tx: Tx): Promise<ObjectsReport> {
  const r: ObjectsReport = { groups: 0, objects: 0, objectStrands: [], means: [], fills: [], presets: [], anus: [], focus: [], problems: [], changes: [], moved: 0 };
  const before = new Map((await tx.photoActParticipant.findMany({ select: { photoActId: true, contributionId: true, value: true } })).map((x) => [`${x.photoActId}|${x.contributionId}`, x.value]));

  // 1. groups, objects, scale
  const groupId = new Map<string, string>();
  for (const [i, name] of OBJECT_GROUPS.entries()) {
    const g = await tx.intensityObjectGroup.findUnique({ where: { name } }) ?? (r.groups++, await tx.intensityObjectGroup.create({ data: { name, sortOrder: i } }));
    groupId.set(name, g.id);
  }
  const objectId = new Map<string, string>();
  for (const [i, [name, kind, group, d, form, texture, weird, ops, hint]] of OBJECT_SEED.entries()) {
    const o = await tx.intensityObject.findUnique({ where: { name } }) ?? (r.objects++, await tx.intensityObject.create({
      data: {
        name, kind, groupId: groupId.get(group)!, diameterCm: d, form, texture, weird, hint: hint || null, sortOrder: i,
        openings: [...ops].map((c) => OPEN[c]!), isGeneric: group === "Generic",
      },
    }));
    objectId.set(name, o.id);
  }
  if (!(await tx.setting.findUnique({ where: { key: OBJECT_SCALE_KEY } }))) {
    await tx.setting.create({ data: { key: OBJECT_SCALE_KEY, value: JSON.stringify(DEFAULT_OBJECT_SCALE) } });
  }

  const strands = await tx.intensityStrand.findMany({ include: { modifiers: { include: { options: true } } } });
  const presets = await tx.intensityPreset.findMany({ select: { id: true, name: true, strandId: true, payload: true } });
  const presetPayload = new Map(presets.map((p) => [p.id, structuredClone((p.payload ?? {}) as PresetJson)]));

  // 2. Means → object (Openings, Stimulation)
  for (const s of strands.filter((x) => OBJECT_STRANDS.includes(x.name))) {
    if (!s.objectPicker) { await tx.intensityStrand.update({ where: { id: s.id }, data: { objectPicker: true } }); r.objectStrands.push(s.name); }
    const means = s.modifiers.find((m) => m.name === "Means");
    if (!means) continue;
    for (const o of means.options) {
      const target = MEANS_TO_OBJECT[o.name];
      const rows = await tx.photoActOption.findMany({ where: { optionId: o.id }, select: { photoActId: true } });
      if (!target) { if (rows.length) r.problems.push(`${s.name} · Means “${o.name}”: ${rows.length} acts, no object for it — left without`); continue; }
      if (rows.length) {
        await tx.photoAct.updateMany({ where: { id: { in: rows.map((x) => x.photoActId) }, objectId: null }, data: { objectId: objectId.get(target)! } });
        r.means.push(`${s.name} · ${o.name} → ${target}: ${rows.length} acts`);
      }
    }
    await tx.photoActOption.deleteMany({ where: { optionId: { in: means.options.map((o) => o.id) } } });
    await tx.photoActParticipantOption.deleteMany({ where: { optionId: { in: means.options.map((o) => o.id) } } });
    await tx.intensityModifier.delete({ where: { id: means.id } });
    for (const p of presets.filter((x) => x.strandId === s.id)) {
      const pl = presetPayload.get(p.id)!;
      const hit = (pl.options ?? []).find(([m]) => m === "Means");
      if (!hit) continue;
      pl.options = (pl.options ?? []).filter(([m]) => m !== "Means");
      pl.object = MEANS_TO_OBJECT[hit[1]] ?? null;
      r.presets.push(`${p.name}: Means ${hit[1]} → ${pl.object ?? "no object"}`);
    }
  }

  // 3. fillings → objects
  const fillings = await tx.intensityFilling.findMany({ select: { id: true, name: true } });
  for (const f of fillings) {
    const target = FILLING_TO_OBJECT[f.name];
    const n = await tx.photoActFill.count({ where: { fillingId: f.id } });
    if (!target) { if (n) r.problems.push(`Filling “${f.name}”: ${n} fills, no object for it — kept as a filling`); continue; }
    if (n) {
      await tx.photoActFill.updateMany({ where: { fillingId: f.id }, data: { objectId: objectId.get(target)!, fillingId: null } });
      r.fills.push(`${f.name} → ${target}: ${n} fills`);
    }
    for (const p of presets) {
      const pl = presetPayload.get(p.id)!;
      if (!(pl.fills ?? []).some(([, x]) => x === f.name)) continue;
      pl.fills = (pl.fills ?? []).map(([o, x]) => [o, x === f.name ? target : x]);
      r.presets.push(`${p.name}: filling ${f.name} → ${target}`);
    }
  }
  for (const p of presets) {
    if (JSON.stringify(presetPayload.get(p.id)) !== JSON.stringify(p.payload ?? {})) {
      await tx.intensityPreset.update({ where: { id: p.id }, data: { payload: presetPayload.get(p.id) as Prisma.InputJsonValue } });
    }
  }

  // 5. the anus graded; Penetration's points as data
  for (const s of strands) {
    const want = ANUS_POINTS[s.name];
    if (want != null) {
      for (const m of s.modifiers) for (const o of m.options) {
        if (o.name !== "Anus" || o.points === want) continue;
        await tx.intensityModifierOption.update({ where: { id: o.id }, data: { points: want } });
        r.anus.push(`${s.name} · ${m.name} Anus: ${o.points} → ${want}`);
      }
    }
    if (s.kind === "OPENINGS" && s.anusPoints == null) {
      await tx.intensityStrand.update({ where: { id: s.id }, data: { anusPoints: PENETRATION_ANUS } });
      r.anus.push(`${s.name} · a filled anus: fixed 1.5 → catalogue ${PENETRATION_ANUS}`);
    }
  }

  // 6. Anal focus
  for (const s of strands) {
    if (s.modifiers.some((m) => m.name === ANAL_FOCUS.name)) continue;
    const region = s.modifiers.find((m) => m.name === "Region");
    const anus = region?.options.find((o) => o.name === "Anus");
    if (!anus && s.kind !== "OPENINGS") continue;
    const last = s.modifiers.reduce((x, m) => Math.max(x, m.sortOrder), -1);
    await tx.intensityModifier.create({
      data: {
        strandId: s.id, name: ANAL_FOCUS.name, hint: ANAL_FOCUS.hint, kind: "TOGGLE", load: true, sortOrder: last + 1,
        conditions: (anus ? [{ kind: "option", modifierId: region!.id, optionIds: [anus.id] }] : [{ kind: "opening", openings: ["ANUS"] }]) as Prisma.InputJsonValue,
        options: { create: [{ name: ANAL_FOCUS.name, points: ANAL_FOCUS.points }] },
      },
    });
    r.focus.push(`${s.name}: ${anus ? "with Region Anus" : "while the anus is filled"} +${ANAL_FOCUS.points}`);
  }

  // the values as they will be
  const sessions = (await tx.photoAct.findMany({ distinct: ["sessionId"], select: { sessionId: true } })).map((x) => x.sessionId);
  const people = new Map((await tx.sessionContribution.findMany({ where: { sessionId: { in: sessions } }, select: { id: true, person: { select: { icgId: true, aliases: { where: { isCommon: true }, select: { name: true }, take: 1 } } } } }))
    .map((c) => [c.id, `${c.person.aliases[0]?.name ?? "?"} (${c.person.icgId})`]));
  const strandName = new Map(strands.map((s) => [s.id, s.name]));
  const moves: { d: number; line: string }[] = [];
  for (let i = 0; i < sessions.length; i += 200) {
    const values = await getSphereValues(sessions.slice(i, i + 200), tx);
    for (const rows of values.values()) for (const row of rows) for (const a of row.acts) {
      const old = before.get(`${a.photoActId}|${row.contributionId}`) ?? null;
      if (old === a.value) continue;
      moves.push({ d: Math.abs(a.value - (old ?? 0)), line: `${people.get(row.contributionId) ?? row.contributionId} · ${strandName.get(a.strandId)} · act ${a.photoActId.slice(-6)}: ${old ?? "—"} → ${a.value}` });
    }
  }
  moves.sort((a, b) => b.d - a.d);
  r.moved = moves.length;
  r.changes = moves.map((m) => m.line);
  return r;
}

