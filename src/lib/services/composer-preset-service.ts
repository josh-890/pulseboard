import { prisma } from "@/lib/db";
import type { Composition } from "@/lib/composer";
import type { PoseFigure } from "@/lib/pose-figure";
import { asKind, figureOf } from "@/lib/services/pose-sketch-service";

// Composer presets (ADR-0042, S6): named compositions — tags to add and to
// remove — loaded onto a photo, used as a brush, or applied to a selection.
// A preset may show a pose sketch (2026-12-06) — a typical pose, tagged in one click.

export type ComposerPreset = { id: string; name: string; sketchId: string | null; figure: PoseFigure | null } & Composition;

const SKETCH = { select: { kind: true, figure: true, parent: { select: { figure: true } } } } as const;

function toPreset(r: { id: string; name: string; adds: string[]; removes: string[]; sketchId: string | null; sketch: { kind: string; figure: unknown; parent: { figure: unknown } | null } | null }, known?: Set<string>): ComposerPreset {
  const keep = (ids: string[]) => (known ? ids.filter((t) => known.has(t)) : ids);
  const f = r.sketch ? figureOf(asKind(r.sketch.kind), r.sketch.figure, r.sketch.parent?.figure) : null;
  return { id: r.id, name: r.name, adds: keep(r.adds), removes: keep(r.removes), sketchId: r.sketchId, figure: f?.figure ?? null };
}

/** All presets, in order; tags deleted since drop out */
export async function getComposerPresets(): Promise<ComposerPreset[]> {
  const [rows, tags] = await Promise.all([
    prisma.composerPreset.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { sketch: SKETCH } }),
    prisma.tagDefinition.findMany({ select: { id: true } }),
  ]);
  const known = new Set(tags.map((t) => t.id));
  return rows.map((r) => toPreset(r, known));
}

/** Save a composition under a name — a name already used is replaced (its sketch stays) */
export async function saveComposerPreset(name: string, comp: Composition): Promise<ComposerPreset> {
  const n = name.trim();
  if (!n) throw new Error("Give the preset a name");
  if (comp.adds.length + comp.removes.length === 0) throw new Error("The preset is empty — pick tags first");
  const adds = [...new Set(comp.adds)];
  const removes = [...new Set(comp.removes)].filter((t) => !adds.includes(t));
  const order = await prisma.composerPreset.aggregate({ _max: { sortOrder: true } });
  const row = await prisma.composerPreset.upsert({
    where: { name: n },
    create: { name: n, adds, removes, sortOrder: (order._max.sortOrder ?? 0) + 1 },
    update: { adds, removes },
    include: { sketch: SKETCH },
  });
  return toPreset(row);
}

/** The sketch a preset shows; null takes it away */
export async function setComposerPresetSketch(id: string, sketchId: string | null): Promise<ComposerPreset> {
  const row = await prisma.composerPreset.update({ where: { id }, data: { sketchId }, include: { sketch: SKETCH } });
  return toPreset(row);
}

export async function deleteComposerPreset(id: string): Promise<void> {
  await prisma.composerPreset.delete({ where: { id } });
}
