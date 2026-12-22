import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { writeDraftInTx, type DerivedView, type DescriptionDraft, type Ref, type TemplateTarget } from "@/lib/services/description-editor-service";
import { getSphereValues } from "@/lib/services/photo-act-value-service";
import { buildUrl } from "@/lib/media-url";
import { SPHERES } from "@/lib/intensity-spheres";
import type { PhotoVariants } from "@/lib/types";
import { loadSceneCatalogue, writeDescriptionCacheInTx } from "@/lib/services/scene-description-service";
import { cascadeHardDeleteMediaItems } from "@/lib/services/cascade-helpers";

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

/** Values templates in a sandbox inside `tx`. The sandbox removes itself before it returns (2026-12-16: callers that
 * committed their transaction left "SANDBOX-…" sessions with people and photo copies on prod) — the photo copies share a
 * real photo's storage keys, so they go by SQL only, never through a delete that removes files. */
export async function valueTemplatesInTx(tx: Tx, items: { key: string; draft: TemplateDraft }[]): Promise<Map<string, TemplateValue[]>> {
  const made: { session: string | null; persons: string[] } = { session: null, persons: [] };
  try {
    return await sandboxValues(tx, items, made);
  } finally {
    if (made.session) {
      const media = (await tx.mediaItem.findMany({ where: { sessionId: made.session }, select: { id: true } })).map((m) => m.id);
      await tx.photoAct.deleteMany({ where: { sessionId: made.session } });
      await tx.descriptionBlock.deleteMany({ where: { description: { sessionId: made.session } } });
      await tx.photoDescription.deleteMany({ where: { sessionId: made.session } });
      if (media.length) await cascadeHardDeleteMediaItems(tx, media);
      await tx.sessionContribution.deleteMany({ where: { sessionId: made.session } });
      await tx.sessionMan.deleteMany({ where: { sessionId: made.session } });
      await tx.session.deleteMany({ where: { id: made.session } });
    }
    if (made.persons.length) {
      await tx.personAlias.deleteMany({ where: { personId: { in: made.persons } } });
      await tx.person.deleteMany({ where: { id: { in: made.persons } } });
    }
  }
}

async function sandboxValues(tx: Tx, items: { key: string; draft: TemplateDraft }[], made: { session: string | null; persons: string[] }): Promise<Map<string, TemplateValue[]>> {
  const out = new Map<string, TemplateValue[]>();
  if (!items.length) return out;
  const women = [...new Set(items.flatMap((i) => peopleOf(i.draft).women))].sort();
  const men = Math.max(0, ...items.map((i) => peopleOf(i.draft).men));
  const src = await tx.mediaItem.findFirst({ where: { mediaType: "PHOTO" }, orderBy: { createdAt: "asc" } });
  if (!src) throw new Error("No photo to build the sandbox from");
  const tag = `SANDBOX-${Date.now().toString(36)}`;
  const session = await tx.session.create({ data: { name: `${tag} template values` } });
  made.session = session.id;
  const contribution = new Map<string, string>();
  for (const w of women) {
    const person = await tx.person.create({ data: { icgId: `${tag}-${w}`, sexAtBirth: "female", aliases: { create: { name: w, isCommon: true } } } });
    made.persons.push(person.id);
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

export type TemplatePhoto = {
  mediaItemId: string; url: string; fileName: string; favorite: boolean;
  /** the medium size (1200 px) — for comparing photos large, not in full resolution (2026-12-16) */
  viewUrl: string;
  /** the full resolution (master / original, else 2400 px) — loaded when zooming in (2026-12-22) */
  zoomUrl: string;
  /** the session it lives in — "open in session" */
  sessionId: string | null;
};
export type TemplatePreview = { total: number; photos: TemplatePhoto[] };

/** every linked photo per template, the newest first */
async function linkedPhotos(templateId?: string): Promise<Map<string, string[]>> {
  const rows = await prisma.$queryRaw<{ t: string; m: string }[]>`
    SELECT t, m FROM (
      SELECT b."templateId" t, d."mediaItemId" m, b."createdAt" at FROM "DescriptionBlock" b JOIN "PhotoDescription" d ON d.id = b."descriptionId"
       WHERE b."templateId" IS NOT NULL AND d."mediaItemId" IS NOT NULL
      UNION ALL
      SELECT d."templateId" t, d."mediaItemId" m, d."updatedAt" at FROM "PhotoDescription" d WHERE d."templateId" IS NOT NULL AND d."mediaItemId" IS NOT NULL
    ) x WHERE ${templateId ?? null}::text IS NULL OR t = ${templateId ?? null}::text
    GROUP BY t, m ORDER BY max(at) DESC`;
  const out = new Map<string, string[]>();
  for (const r of rows) out.set(r.t, [...(out.get(r.t) ?? []), r.m]);
  return out;
}

/** thumbnails for media ids */
async function thumbs(ids: string[]): Promise<Map<string, Omit<TemplatePhoto, "mediaItemId" | "favorite">>> {
  if (!ids.length) return new Map();
  const media = await prisma.mediaItem.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, filename: true, fileRef: true, variants: true, sessionId: true } });
  return new Map(media.flatMap((m) => {
    const v = m.variants as PhotoVariants | null;
    const key = v?.gallery_512 ?? m.fileRef;
    const view = v?.view_1200 ?? v?.full_2400 ?? key;
    const zoom = v?.master_4000 ?? v?.original ?? v?.full_2400 ?? view;
    return key && view ? [[m.id, { url: buildUrl(key), viewUrl: buildUrl(view), zoomUrl: buildUrl(zoom ?? view), fileName: m.filename, sessionId: m.sessionId }] as const] : [];
  }));
}

/** Gallery, view and zoom URLs of photos by id (scale calibration examples, 2026-12-21; zoom 2026-12-22) */
export async function photoThumbs(ids: string[]): Promise<Map<string, { url: string; viewUrl: string; zoomUrl: string }>> {
  return new Map([...(await thumbs(ids))].map(([id, t]) => [id, { url: t.url, viewUrl: t.viewUrl, zoomUrl: t.zoomUrl }]));
}

/** Up to `take` photos of a template: its favourites first, then the newest linked ones */
export async function getTemplatePreviews(templateId: string, take = 3): Promise<TemplatePreview> {
  const [linked, favs] = await Promise.all([
    linkedPhotos(templateId),
    prisma.descriptionTemplateFavorite.findMany({ where: { templateId }, orderBy: { sortOrder: "asc" }, select: { mediaItemId: true } }),
  ]);
  const favIds = favs.map((f) => f.mediaItemId);
  const all = [...favIds, ...(linked.get(templateId) ?? []).filter((m) => !favIds.includes(m))];
  const t = await thumbs(all.slice(0, take));
  return { total: all.length, photos: all.slice(0, take).flatMap((m) => { const x = t.get(m); return x ? [{ mediaItemId: m, ...x, favorite: favIds.includes(m) }] : []; }) };
}

/** A photo marked (or unmarked) as a good example of a template — at most three */
export async function toggleTemplateFavorite(templateId: string, mediaItemId: string): Promise<{ favorite: boolean }> {
  const k = { templateId_mediaItemId: { templateId, mediaItemId } };
  if (await prisma.descriptionTemplateFavorite.findUnique({ where: k })) {
    await prisma.descriptionTemplateFavorite.delete({ where: k });
    return { favorite: false };
  }
  const n = await prisma.descriptionTemplateFavorite.count({ where: { templateId } });
  if (n >= 3) throw new Error("This template already has three favourites — take one off first");
  await prisma.descriptionTemplateFavorite.create({ data: { templateId, mediaItemId, sortOrder: n } });
  return { favorite: true };
}

export type TemplateGalleryRow = {
  id: string; name: string; description: string | null;
  /** the strand it is listed under, and its place in the catalogue's order */
  strand: string | null; strandOrder: number;
  /** the first target's value now and the target (the card's badge) */
  now: number | null; target: number | null;
  /** every placeholder woman's value now (last recompute) and target */
  values: TemplateTarget[]; targets: TemplateTarget[];
  /** the definition as readable lines — persons, sentences, the photo */
  lines: string[];
  favorites: TemplatePhoto[]; linked: TemplatePhoto[]; total: number;
  createdAt: string;
};

type Names = { site: Map<string, string>; action: Map<string, string>; step: Map<string, string>; object: Map<string, string>; option: Map<string, string>; mood: Map<string, string>; mark: Map<string, string> };

async function loadNames(): Promise<Names> {
  const [site, action, step, object, option, mood, mark] = await Promise.all([
    prisma.intensitySite.findMany({ select: { id: true, name: true } }),
    prisma.intensityAction.findMany({ select: { id: true, name: true } }),
    prisma.intensityStep.findMany({ select: { id: true, code: true, name: true } }),
    prisma.intensityObject.findMany({ select: { id: true, name: true } }),
    prisma.intensityActionExtraOption.findMany({ select: { id: true, name: true } }),
    prisma.intensityMood.findMany({ select: { id: true, name: true } }),
    prisma.intensityMark.findMany({ select: { id: true, name: true } }),
  ]);
  const m = (rows: { id: string; name: string }[]) => new Map(rows.map((r) => [r.id, r.name]));
  return { site: m(site), action: m(action), step: new Map(step.map((r) => [r.id, `${r.code} ${r.name}`])), object: m(object), option: m(option), mood: m(mood), mark: m(mark) };
}

const who = (r: Ref | null) => (!r ? "" : "w" in r ? r.w : "m" in r ? `M${r.m}` : "men" in r ? `men ×${r.men}` : "someone");

/** A template's definition as readable lines (2026-12-16 — the overview's text cards and the comparison) */
export function definitionLines(d: DescriptionDraft, n: Names): string[] {
  const lines: string[] = [];
  for (const p of d.persons ?? []) {
    const parts = [p.aroused ? "aroused" : null, p.moodId ? n.mood.get(p.moodId) : null, p.abuseStepId ? n.step.get(p.abuseStepId) : null, ...(p.markIds ?? []).map((x) => n.mark.get(x))].filter(Boolean);
    if (parts.length) lines.push(`${who(p.ref)} · ${parts.join(" · ")}`);
  }
  for (const s of d.sentences ?? []) {
    const from = [who(s.from), s.fromSiteId ? n.site.get(s.fromSiteId) : null].filter(Boolean).join(" ");
    const head = `${from ? `${from} ` : ""}─${n.action.get(s.actionId) ?? "?"}→ ${who(s.to)} ${n.site.get(s.toSiteId) ?? "?"}`;
    const details = [s.gradeStepId ? n.step.get(s.gradeStepId) : null, s.size, s.depth, s.objectId ? n.object.get(s.objectId) : null, s.fluid, s.result, ...(s.manners ?? []),
      ...(s.extraOptionIds ?? []).map((x) => n.option.get(x)), s.sits ? "sits" : null].filter(Boolean);
    lines.push(details.length ? `${head} · ${details.join(" · ")}` : head);
  }
  if (d.focus) lines.push(`focus ${d.focus.w} ${n.site.get(d.focus.siteId) ?? "?"}`);
  return lines;
}

/** The templates overview (2026-12-16): every template with its definition, values, favourites and linked photos */
export async function getTemplateGallery(linkedTake = 4, onlyIds?: string[]): Promise<TemplateGalleryRow[]> {
  const where = onlyIds ? { id: { in: onlyIds } } : {};
  const [templates, linked, favs, stored, strands, names] = await Promise.all([
    prisma.descriptionTemplate.findMany({ where, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, description: true, strandId: true, targets: true, draft: true, createdAt: true } }),
    linkedPhotos(onlyIds?.length === 1 ? onlyIds[0] : undefined),
    prisma.descriptionTemplateFavorite.findMany({ where: onlyIds ? { templateId: { in: onlyIds } } : {}, orderBy: { sortOrder: "asc" }, select: { templateId: true, mediaItemId: true } }),
    storedValues(),
    prisma.intensityStrand.findMany({ select: { id: true, name: true, sphere: true, sortOrder: true } }),
    loadNames(),
  ]);
  const favOf = new Map<string, string[]>();
  for (const f of favs) favOf.set(f.templateId, [...(favOf.get(f.templateId) ?? []), f.mediaItemId]);
  const strandName = new Map(strands.map((s) => [s.id, s.name]));
  const order = new Map(strands.map((s) => [s.name, SPHERES.indexOf(s.sphere as (typeof SPHERES)[number]) * 1000 + s.sortOrder]));
  const ids = new Set(templates.map((t) => t.id));
  const t = await thumbs([...favs.map((f) => f.mediaItemId), ...[...linked].filter(([k]) => ids.has(k)).flatMap(([, l]) => l.slice(0, linkedTake))]);
  const photo = (m: string, favorite: boolean): TemplatePhoto[] => { const x = t.get(m); return x ? [{ mediaItemId: m, ...x, favorite }] : []; };
  return templates.map((tp) => {
    const targets = ((tp.targets ?? []) as unknown as TemplateTarget[]);
    const values = stored?.values[tp.id] ?? [];
    const target = targets[0] ?? null;
    const now = target ? values.find((v) => v.person === target.person && v.strand === target.strand)?.value ?? null : values[0]?.value ?? null;
    const f = favOf.get(tp.id) ?? [], l = (linked.get(tp.id) ?? []).filter((m) => !f.includes(m));
    const strand = target?.strand ?? strandName.get(tp.strandId ?? "") ?? values[0]?.strand ?? null;
    return {
      id: tp.id, name: tp.name, description: tp.description, strand, strandOrder: strand ? order.get(strand) ?? 99_999 : 99_999,
      now, target: target?.value ?? null, values, targets, lines: definitionLines(tp.draft as unknown as DescriptionDraft, names),
      favorites: f.flatMap((m) => photo(m, true)), linked: l.slice(0, linkedTake).flatMap((m) => photo(m, false)), total: f.length + l.length,
      createdAt: tp.createdAt.toISOString(),
    };
  });
}

/** One template with all its photos (the detail page and the comparison) */
export async function getTemplateDetail(id: string): Promise<TemplateGalleryRow | null> {
  return (await getTemplateGallery(10_000, [id]))[0] ?? null;
}

/** Names and strands of every template — the comparison's pickers */
export async function getTemplateIndex(): Promise<{ id: string; name: string; strand: string | null }[]> {
  return (await getTemplateGallery(0)).map((r) => ({ id: r.id, name: r.name, strand: r.strand }));
}

// ── managing templates (2026-12-16) ──

/** Rename / describe a template */
export async function updateTemplateMeta(id: string, patch: { name?: string; description?: string | null }): Promise<void> {
  const data: { name?: string; description?: string | null } = {};
  if (patch.name !== undefined) { const n = patch.name.trim(); if (!n) throw new Error("A template needs a name"); data.name = n; }
  if (patch.description !== undefined) data.description = patch.description?.trim() || null;
  await prisma.descriptionTemplate.update({ where: { id }, data });
}

/** How many photos lose the link when a template goes */
export async function templateUseCount(id: string): Promise<number> {
  return (await linkedPhotos(id)).get(id)?.length ?? 0;
}

/** Deletes a template: the blocks inserted from it stay (only their link goes — the database sets it null); values unchanged */
export async function deleteTemplate(id: string): Promise<void> {
  await prisma.descriptionTemplate.delete({ where: { id } });
}

async function freeName(base: string): Promise<string> {
  const taken = new Set((await prisma.descriptionTemplate.findMany({ where: { name: { startsWith: base } }, select: { name: true } })).map((t) => t.name));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base} ${i}`)) return `${base} ${i}`;
}

/** A copy to build a variant from — no photos, no favourites */
export async function duplicateTemplate(id: string): Promise<{ id: string }> {
  const t = await prisma.descriptionTemplate.findUniqueOrThrow({ where: { id } });
  const last = await prisma.descriptionTemplate.aggregate({ _max: { sortOrder: true } });
  return prisma.descriptionTemplate.create({
    data: { name: await freeName(`${t.name} copy`), description: t.description, strandId: t.strandId, draft: t.draft as never, targets: t.targets as never, tagIds: t.tagIds, sortOrder: (last._max.sortOrder ?? -1) + 1 },
    select: { id: true },
  });
}

/** A new, empty template (one woman W1) in a strand */
export async function createTemplate(name: string, strandId: string | null): Promise<{ id: string }> {
  const draft: DescriptionDraft = {
    persons: [{ ref: { w: "W1" }, aroused: false, visibleSigns: false, moodId: null, abuseStepId: null }],
    sentences: [], focus: null, exposure: null, details: null, exposureChecked: false, publicId: null, sitsOff: [],
  };
  const last = await prisma.descriptionTemplate.aggregate({ _max: { sortOrder: true } });
  return prisma.descriptionTemplate.create({
    data: { name: await freeName(name.trim() || "New template"), strandId, draft: draft as never, sortOrder: (last._max.sortOrder ?? -1) + 1 },
    select: { id: true },
  });
}

/** The cover = the first favourite: this one moves to the front */
export async function setTemplateCover(templateId: string, mediaItemId: string): Promise<void> {
  const favs = await prisma.descriptionTemplateFavorite.findMany({ where: { templateId }, orderBy: { sortOrder: "asc" }, select: { mediaItemId: true } });
  if (!favs.some((f) => f.mediaItemId === mediaItemId)) throw new Error("Only a favourite can be the cover");
  const next = [mediaItemId, ...favs.map((f) => f.mediaItemId).filter((m) => m !== mediaItemId)];
  await prisma.$transaction(next.map((m, i) => prisma.descriptionTemplateFavorite.update({ where: { templateId_mediaItemId: { templateId, mediaItemId: m } }, data: { sortOrder: i } })));
}

/** The strands a new template can go under */
export async function getTemplateStrands(): Promise<{ id: string; name: string }[]> {
  const strands = await prisma.intensityStrand.findMany({ select: { id: true, name: true, sphere: true, sortOrder: true } });
  return strands.sort((a, b) => SPHERES.indexOf(a.sphere as (typeof SPHERES)[number]) - SPHERES.indexOf(b.sphere as (typeof SPHERES)[number]) || a.sortOrder - b.sortOrder).map(({ id, name }) => ({ id, name }));
}

/** The templates each photo of these sessions uses (2026-12-16 — the tile's 🔗): its blocks' links and its description's
 * own (moved from a preset), by name */
export async function getPhotoTemplates(sessionIds: string[]): Promise<Record<string, { id: string; name: string }[]>> {
  if (!sessionIds.length) return {};
  const rows = await prisma.$queryRaw<{ m: string; id: string; name: string }[]>`
    SELECT DISTINCT x.m, t.id, t.name FROM (
      SELECT d."mediaItemId" m, b."templateId" t FROM "DescriptionBlock" b JOIN "PhotoDescription" d ON d.id = b."descriptionId"
       WHERE d."sessionId" = ANY(${sessionIds}) AND d."mediaItemId" IS NOT NULL AND b."templateId" IS NOT NULL
      UNION
      SELECT d."mediaItemId", d."templateId" FROM "PhotoDescription" d
       WHERE d."sessionId" = ANY(${sessionIds}) AND d."mediaItemId" IS NOT NULL AND d."templateId" IS NOT NULL
    ) x JOIN "DescriptionTemplate" t ON t.id = x.t ORDER BY t.name`;
  const out: Record<string, { id: string; name: string }[]> = {};
  for (const r of rows) (out[r.m] ??= []).push({ id: r.id, name: r.name });
  return out;
}
