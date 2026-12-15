import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { writeDraftInTx, type DescriptionDraft, type Ref } from "@/lib/services/description-editor-service";
import { getSphereValues } from "@/lib/services/photo-act-value-service";
import { loadSceneCatalogue, writeDescriptionCacheInTx } from "@/lib/services/scene-description-service";

// Description templates (scene-description, 2026-12-15 — the presets' successor). A template is a description with
// placeholders W1, W2 … / M1 …; its value is derived by the real engine in a SANDBOX: a throwaway session with as many
// people as the templates need, one throwaway photo per template, written, derived, valued — and rolled back. Nothing
// stays. The value is per act strand and placeholder person (W1 …), as the calibration's references need it.

type Tx = Prisma.TransactionClient;

/** A placeholder draft: refs { w: "W1" } … / { m: 1 } … */
export type TemplateDraft = DescriptionDraft;
export type TemplateValue = { strand: string; step: string | null; person: string; role: string; value: number; parts: string[] };

/** Every ref of a draft through `fn` */
export function mapDraftRefs(d: DescriptionDraft, fn: (r: Ref) => Ref): DescriptionDraft {
  const one = <T extends Ref | null>(r: T): T => (r ? (fn(r) as T) : r);
  return {
    ...d,
    persons: d.persons.map((p) => ({ ...p, ref: fn(p.ref) as typeof p.ref })),
    sentences: d.sentences.map((s) => ({ ...s, from: one(s.from), to: fn(s.to) })),
    focus: d.focus ? { ...d.focus, w: "w" in fn({ w: d.focus.w }) ? (fn({ w: d.focus.w }) as { w: string }).w : d.focus.w } : null,
  };
}

/** The placeholder women (W1 …) and the highest man position a draft uses */
export function peopleOf(d: DescriptionDraft): { women: string[]; men: number } {
  const women = new Set<string>(), men = new Set<number>();
  const see = (r: Ref | null) => { if (!r) return; if ("w" in r) women.add(r.w); if ("m" in r) men.add(r.m); };
  for (const p of d.persons) see(p.ref);
  for (const s of d.sentences) { see(s.from); see(s.to); }
  if (d.focus) women.add(d.focus.w);
  return { women: [...women].sort(), men: Math.max(0, ...men) };
}

class Rollback extends Error {
  constructor(readonly values: Map<string, TemplateValue[]>) { super("rollback"); }
}

/** Values templates in a sandbox inside `tx` — the caller rolls back */
export async function valueTemplatesInTx(tx: Tx, items: { key: string; draft: TemplateDraft }[]): Promise<Map<string, TemplateValue[]>> {
  const out = new Map<string, TemplateValue[]>();
  if (!items.length) return out;
  const women = [...new Set(items.flatMap((i) => peopleOf(i.draft).women))].sort();
  const men = Math.max(0, ...items.map((i) => peopleOf(i.draft).men));
  const src = await tx.mediaItem.findFirst({ where: { mediaType: "PHOTO" }, orderBy: { createdAt: "asc" } });
  if (!src) throw new Error("No photo to build the sandbox from");
  const tag = `SANDBOX-${Date.now().toString(36)}`;
  const session = await tx.session.create({ data: { name: `${tag} template values` } });
  const contribution = new Map<string, string>();
  for (const w of women) {
    const person = await tx.person.create({ data: { icgId: `${tag}-${w}`, sexAtBirth: "female", aliases: { create: { name: w, isCommon: true } } } });
    contribution.set(w, (await tx.sessionContribution.create({ data: { sessionId: session.id, personId: person.id, roleDefinitionId: "crd_model" } })).id);
  }
  for (let m = 1; m <= men; m++) await tx.sessionMan.create({ data: { sessionId: session.id, position: m } });
  const back = new Map([...contribution].map(([w, c]) => [c, w]));
  const cat = await loadSceneCatalogue(tx);
  const photoOf = new Map<string, string>();
  const { id: _i, createdAt: _c, sessionId: _s, ...rest } = src as typeof src & { updatedAt?: Date };
  const copy = JSON.parse(JSON.stringify(rest)) as Record<string, unknown>;
  delete copy.updatedAt;
  for (const [n, it] of items.entries()) {
    const media = await tx.mediaItem.create({ data: { ...copy, sessionId: session.id, filename: `${tag}-${n}.jpg` } as never, select: { id: true } });
    photoOf.set(media.id, it.key);
    const draft = mapDraftRefs(it.draft, (r) => ("w" in r ? { w: contribution.get(r.w) ?? r.w } : r));
    const id = await writeDraftInTx(tx, session.id, media.id, draft);
    await writeDescriptionCacheInTx(tx, id, cat);
  }
  const acts = new Map((await tx.photoAct.findMany({
    where: { sessionId: session.id }, select: { id: true, mediaItemId: true, strand: { select: { name: true } }, step: { select: { code: true } }, participants: { select: { contributionId: true, role: true } } },
  })).map((a) => [a.id, a]));
  for (const rows of (await getSphereValues([session.id], tx)).values())
    for (const r of rows)
      for (const v of r.acts) {
        const a = acts.get(v.photoActId);
        const key = a?.mediaItemId ? photoOf.get(a.mediaItemId) : undefined;
        if (!a || !key) continue;
        const role = a.participants.find((p) => p.contributionId === r.contributionId)?.role ?? "?";
        out.set(key, [...(out.get(key) ?? []), { strand: a.strand.name, step: a.step?.code ?? null, person: back.get(r.contributionId) ?? "?", role, value: v.value, parts: v.parts }]);
      }
  return out;
}

/** Values templates in a sandbox — nothing is kept */
export async function valueTemplates(items: { key: string; draft: TemplateDraft }[]): Promise<Map<string, TemplateValue[]>> {
  try {
    await prisma.$transaction(async (tx) => { throw new Rollback(await valueTemplatesInTx(tx, items)); }, { timeout: 300_000, maxWait: 30_000 });
  } catch (e) {
    if (e instanceof Rollback) return e.values;
    throw e;
  }
  return new Map();
}
