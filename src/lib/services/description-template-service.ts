import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { writeDraftInTx, type DerivedView, type DescriptionDraft, type Ref, type TemplateTarget } from "@/lib/services/description-editor-service";
import { getSphereValues } from "@/lib/services/photo-act-value-service";
import { buildUrl } from "@/lib/media-url";
import type { PhotoVariants } from "@/lib/types";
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

// ── the template mode's server side (2026-12-15) ──────────────────────────────────────────────────────────────────

/** What a template draft derives — its values in the sandbox, as the editor's Derived list */
export async function previewTemplate(draft: TemplateDraft): Promise<DerivedView> {
  const values = (await valueTemplates([{ key: "t", draft }])).get("t") ?? [];
  const acts = new Map<string, DerivedView["acts"][number]>();
  for (const v of values) {
    const k = `${v.strand}|${v.step ?? ""}`;
    const a = acts.get(k) ?? { strand: v.strand, step: v.step, women: [], men: [] };
    a.women.push({ w: v.person, role: v.role, value: v.value, parts: v.parts });
    acts.set(k, a);
  }
  return { acts: [...acts.values()], notes: [] };
}

/** The highest value per placeholder woman, with its strand — a template's reference values */
function peaks(values: TemplateValue[]): TemplateTarget[] {
  const out = new Map<string, TemplateTarget>();
  for (const v of values) if (v.person.startsWith("W") && (out.get(v.person)?.value ?? -1) < v.value) out.set(v.person, { person: v.person, strand: v.strand, value: v.value });
  return [...out.values()];
}

/** Saves a template's draft (and its targets, when given) */
export async function saveTemplate(id: string, patch: { draft: TemplateDraft; targets?: TemplateTarget[]; name?: string; aliases?: string[]; description?: string | null }): Promise<void> {
  const { addTagIds: _a, ...draft } = patch.draft;
  await prisma.descriptionTemplate.update({
    where: { id },
    data: {
      draft: draft as never,
      ...(patch.targets && { targets: patch.targets as never }),
      ...(patch.name !== undefined && { name: patch.name.trim() || "Template" }),
      ...(patch.aliases && { aliases: patch.aliases.map((x) => x.trim()).filter(Boolean) }),
      ...(patch.description !== undefined && { description: patch.description?.trim() || null }),
    },
  });
}

/** "Save as template" on a photo: its people become W1 … / M1 … in the photo's order; the targets = the values now */
export async function createTemplateFromPhoto(mediaItemId: string, draft: DescriptionDraft, name: string, blockKey?: string): Promise<{ id: string }> {
  const media = await prisma.mediaItem.findUniqueOrThrow({ where: { id: mediaItemId }, select: { sessionId: true } });
  const [women, men] = await Promise.all([
    prisma.sessionContribution.findMany({ where: { sessionId: media.sessionId!, person: { sexAtBirth: { not: "male" } } }, orderBy: { createdAt: "asc" }, select: { id: true } }),
    prisma.sessionMan.findMany({ where: { sessionId: media.sessionId! }, orderBy: { position: "asc" }, select: { position: true } }),
  ]);
  // only the people the draft uses, renumbered in the photo's order
  const used = new Set<string>();
  const see = (r: Ref | null) => { if (r && "w" in r) used.add(`w:${r.w}`); if (r && "m" in r) used.add(`m:${r.m}`); };
  for (const p of draft.persons) see(p.ref);
  for (const s of draft.sentences) { see(s.from); see(s.to); }
  const wMap = new Map(women.filter((w) => used.has(`w:${w.id}`)).map((w, i) => [w.id, `W${i + 1}`]));
  const mMap = new Map(men.filter((m) => used.has(`m:${m.position}`)).map((m, i) => [m.position, i + 1]));
  const { addTagIds: _a, ...rest } = draft;
  const placeholder = mapDraftRefs(rest, (r) => ("w" in r ? { w: wMap.get(r.w) ?? r.w } : "m" in r ? { m: mMap.get(r.m) ?? r.m } : r));
  const targets = peaks((await valueTemplates([{ key: "t", draft: placeholder }])).get("t") ?? []);
  const last = await prisma.descriptionTemplate.aggregate({ _max: { sortOrder: true } });
  const created = await prisma.descriptionTemplate.create({
    data: { name: name.trim() || "Template", draft: placeholder as never, targets: targets as never, sortOrder: (last._max.sortOrder ?? -1) + 1 },
    select: { id: true },
  });
  // saved from a block (2026-12-16): the stored block is linked to it — its photo is the template's first preview
  if (blockKey) await prisma.descriptionBlock.updateMany({ where: { id: blockKey, description: { mediaItemId } }, data: { templateId: created.id } });
  return created;
}

/** A template's name (the page's heading) */
export async function getTemplateName(id: string): Promise<{ id: string; name: string } | null> {
  return prisma.descriptionTemplate.findUnique({ where: { id }, select: { id: true, name: true } });
}

// ── References (2026-12-15, step 4): the templates as the calibration's reference values ──────────────────────────
// The sandbox values of every template are kept in a Setting (computing ~180 takes a while): "Recompute" refreshes
// them; the page says when they were computed.

export const TEMPLATE_VALUES_KEY = "description-template-values";
type StoredValues = { at: string; values: Record<string, TemplateTarget[]> };

export type TemplateReference = {
  id: string; name: string; strandId: string | null; sentences: number; used: number;
  /** her highest value per placeholder woman now (from the last recompute) */
  now: TemplateTarget[];
  targets: TemplateTarget[];
};

async function storedValues(): Promise<StoredValues | null> {
  const row = await prisma.setting.findUnique({ where: { key: TEMPLATE_VALUES_KEY } });
  try { return row ? (JSON.parse(row.value) as StoredValues) : null; } catch { return null; }
}

/** Every template with its values now (stored) and its targets */
export async function getTemplateReferences(): Promise<{ at: string | null; rows: TemplateReference[] }> {
  const [templates, stored] = await Promise.all([
    // used = the derived acts set from it (S5 clean-up: the acts point at the template, no longer at the preset)
    prisma.descriptionTemplate.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, strandId: true, draft: true, targets: true, _count: { select: { photoActs: true } } } }),
    storedValues(),
  ]);
  return {
    at: stored?.at ?? null,
    rows: templates.map((t) => ({
      id: t.id, name: t.name, strandId: t.strandId, sentences: ((t.draft as unknown as DescriptionDraft)?.sentences ?? []).length,
      used: t._count.photoActs,
      now: stored?.values[t.id] ?? [], targets: (t.targets as unknown as TemplateTarget[]) ?? [],
    })),
  };
}

/** Values every template in the sandbox and keeps the result */
export async function recomputeTemplateValues(): Promise<{ at: string; count: number }> {
  const templates = await prisma.descriptionTemplate.findMany({ select: { id: true, draft: true } });
  const items = templates.flatMap((t) => { const d = t.draft as unknown as DescriptionDraft; return d?.sentences?.length ? [{ key: t.id, draft: d }] : []; });
  const values = await valueTemplates(items);
  const out: StoredValues = { at: new Date().toISOString(), values: Object.fromEntries(items.map((i) => [i.key, peaks(values.get(i.key) ?? [])])) };
  await prisma.setting.upsert({ where: { key: TEMPLATE_VALUES_KEY }, create: { key: TEMPLATE_VALUES_KEY, value: JSON.stringify(out) }, update: { value: JSON.stringify(out) } });
  return { at: out.at, count: items.length };
}

/** A template's target for a placeholder woman (null = none) */
export async function setTemplateTarget(id: string, person: string, value: number | null, strand: string): Promise<void> {
  const t = await prisma.descriptionTemplate.findUniqueOrThrow({ where: { id }, select: { targets: true } });
  const rest = ((t.targets as unknown as TemplateTarget[]) ?? []).filter((x) => x.person !== person);
  await prisma.descriptionTemplate.update({ where: { id }, data: { targets: (value == null ? rest : [...rest, { person, strand, value }]) as never } });
}

/** Targets = the values now, for these templates */
export async function setTargetsToNow(ids: string[]): Promise<number> {
  const stored = await storedValues();
  if (!stored) return 0;
  let n = 0;
  for (const id of ids) {
    const now = stored.values[id];
    if (!now?.length) continue;
    await prisma.descriptionTemplate.update({ where: { id }, data: { targets: now as never } });
    n++;
  }
  return n;
}

// ── the photos a template is linked to (2026-12-16) ─────────────────────────────────────────────────────────────────
// A block remembers the template it came from or was saved as; descriptions moved from presets carry it themselves.

/** template id → how many photos it is linked to */
export async function getTemplateUses(): Promise<Map<string, number>> {
  const rows = await prisma.$queryRaw<{ t: string; n: number }[]>`
    SELECT t, count(DISTINCT m)::int n FROM (
      SELECT b."templateId" t, d."mediaItemId" m FROM "DescriptionBlock" b JOIN "PhotoDescription" d ON d.id = b."descriptionId"
       WHERE b."templateId" IS NOT NULL AND d."mediaItemId" IS NOT NULL
      UNION ALL
      SELECT d."templateId" t, d."mediaItemId" m FROM "PhotoDescription" d WHERE d."templateId" IS NOT NULL AND d."mediaItemId" IS NOT NULL
    ) x GROUP BY t`;
  return new Map(rows.map((r) => [r.t, r.n]));
}

export type TemplatePreview = { total: number; photos: { mediaItemId: string; url: string; fileName: string }[] };

/** Up to `take` of the photos a template is linked to, the newest first */
export async function getTemplatePreviews(templateId: string, take = 3): Promise<TemplatePreview> {
  const rows = await prisma.$queryRaw<{ m: string; at: Date }[]>`
    SELECT m, max(at) at FROM (
      SELECT d."mediaItemId" m, b."createdAt" at FROM "DescriptionBlock" b JOIN "PhotoDescription" d ON d.id = b."descriptionId"
       WHERE b."templateId" = ${templateId} AND d."mediaItemId" IS NOT NULL
      UNION ALL
      SELECT d."mediaItemId" m, d."updatedAt" at FROM "PhotoDescription" d WHERE d."templateId" = ${templateId} AND d."mediaItemId" IS NOT NULL
    ) x GROUP BY m ORDER BY max(at) DESC`;
  const media = await prisma.mediaItem.findMany({ where: { id: { in: rows.slice(0, take).map((r) => r.m) } }, select: { id: true, filename: true, fileRef: true, variants: true } });
  const byId = new Map(media.map((m) => [m.id, m]));
  return {
    total: rows.length,
    photos: rows.slice(0, take).flatMap((r) => {
      const m = byId.get(r.m);
      const key = (m?.variants as PhotoVariants | null)?.gallery_512 ?? m?.fileRef;
      return m && key ? [{ mediaItemId: m.id, url: buildUrl(key), fileName: m.filename }] : [];
    }),
  };
}
