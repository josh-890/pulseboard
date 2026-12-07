import { prisma } from "@/lib/db";
import { parsePresetPayload, type PresetPayload, type Sphere } from "@/lib/intensity-spheres";

// The catalogue of the intensity spheres (ADR-0036 round 6): strands with their steps, modifiers and options,
// the fillings, the presets and the boundaries per sphere — what the rating card and the editor read.

export type SpheresStep = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  sortOrder: number;
  valueSelf: number | null;
  valueReceives: number | null;
  valueGives: number | null;
  manBonus: number;
  bothAllowed: boolean;
  needsOthers: boolean;
  boundaryId: string | null;
  boundary: { value: number; title: string } | null;
};
export type SpheresOption = {
  id: string;
  name: string;
  points: number;
  pointsGiver: number | null;
  pointsReceiver: number | null;
  pointsGiverMan: number | null;
  needsMen: boolean;
  isDefault: boolean;
  hint: string | null;
};
export type SpheresModifier = {
  id: string;
  name: string;
  hint: string | null;
  kind: "TOGGLE" | "ONE" | "MULTI";
  load: boolean;
  giverOnly: boolean;
  perPerson: boolean;
  fromStep: number | null;
  toStep: number | null;
  requiresOptionId: string | null;
  required: boolean;
  isTbd: boolean;
  options: SpheresOption[];
};
export type SpheresStrand = {
  id: string;
  sphere: Sphere;
  name: string;
  hint: string | null;
  kind: "STEPS" | "OPENINGS" | "PLACES";
  matrix: number[][] | null;
  /** What each Exposure grade means here — four texts */
  exposureAnchors: string[] | null;
  limits: { minWomen: number | null; maxWomen: number | null; minMen: number | null; minOthers: number | null };
  steps: SpheresStep[];
  modifiers: SpheresModifier[];
};
export type SpheresPreset = {
  id: string;
  name: string;
  aliases: string[];
  strandId: string;
  stepId: string | null;
  payload: PresetPayload;
  limits: { minMen: number | null; minWomen: number | null; exactWomen: number | null; minOthers: number | null; maxOthers: number | null };
};
export type SpheresCatalog = {
  strands: SpheresStrand[];
  fillings: { id: string; name: string; loadPoints: number }[];
  presets: SpheresPreset[];
  boundaries: { id: string; sphere: Sphere; value: number; title: string; description: string | null }[];
};

function asMatrix(raw: unknown): number[][] | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  return raw.every((r) => Array.isArray(r) && r.length === 7 && r.every((v) => typeof v === "number")) ? (raw as number[][]) : null;
}

export async function getSpheresCatalog(): Promise<SpheresCatalog> {
  const [strands, fillings, presets, boundaries] = await Promise.all([
    prisma.intensityStrand.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        steps: { orderBy: { sortOrder: "asc" }, include: { boundary: { select: { value: true, title: true } } } },
        modifiers: { orderBy: { sortOrder: "asc" }, include: { options: { orderBy: { sortOrder: "asc" } } } },
      },
    }),
    prisma.intensityFilling.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, loadPoints: true } }),
    prisma.intensityPreset.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.intensitySphereBoundary.findMany({ orderBy: [{ sphere: "asc" }, { value: "asc" }], select: { id: true, sphere: true, value: true, title: true, description: true } }),
  ]);
  return {
    strands: strands.map((s) => ({
      id: s.id,
      sphere: s.sphere,
      name: s.name,
      hint: s.hint,
      kind: s.kind,
      matrix: asMatrix(s.matrix),
      exposureAnchors: Array.isArray(s.exposureAnchors) && s.exposureAnchors.length === 4 ? (s.exposureAnchors as string[]) : null,
      limits: { minWomen: s.minWomen, maxWomen: s.maxWomen, minMen: s.minMen, minOthers: s.minOthers },
      steps: s.steps.map((t) => ({
        id: t.id,
        code: t.code,
        name: t.name,
        description: t.description,
        sortOrder: t.sortOrder,
        valueSelf: t.valueSelf,
        valueReceives: t.valueReceives,
        valueGives: t.valueGives,
        manBonus: t.manBonus,
        bothAllowed: t.bothAllowed,
        needsOthers: t.needsOthers,
        boundaryId: t.boundaryId,
        boundary: t.boundary,
      })),
      modifiers: s.modifiers.map((m) => ({
        id: m.id,
        name: m.name,
        hint: m.hint,
        kind: m.kind,
        load: m.load,
        giverOnly: m.giverOnly,
        perPerson: m.perPerson,
        fromStep: m.fromStep,
        toStep: m.toStep,
        requiresOptionId: m.requiresOptionId,
        required: m.required,
        isTbd: m.isTbd,
        options: m.options.map((o) => ({
          id: o.id,
          name: o.name,
          points: o.points,
          pointsGiver: o.pointsGiver,
          pointsReceiver: o.pointsReceiver,
          pointsGiverMan: o.pointsGiverMan,
          needsMen: o.needsMen,
          isDefault: o.isDefault,
          hint: o.hint,
        })),
      })),
    })),
    fillings,
    presets: presets.map((p) => ({
      id: p.id,
      name: p.name,
      aliases: p.aliases,
      strandId: p.strandId,
      stepId: p.stepId,
      payload: parsePresetPayload(p.payload),
      limits: { minMen: p.minMen, minWomen: p.minWomen, exactWomen: p.exactWomen, minOthers: p.minOthers, maxOthers: p.maxOthers },
    })),
    boundaries,
  };
}
