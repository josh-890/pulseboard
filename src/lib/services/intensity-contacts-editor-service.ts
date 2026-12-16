import { prisma } from "@/lib/db";
import { DEFAULT_DETAILS, isDetail } from "@/lib/sentence-details";
import { Prisma } from "@/generated/prisma/client";
import { parsePresetPayload, type Opening, type PresetContact } from "@/lib/intensity-spheres";
import { parseConditions, type ModifierCondition } from "@/lib/modifier-conditions";
import { moveId } from "@/lib/intensity-spheres-editor";
import { CONNECTION_BONUS_KEY, parseSiteActionMatrix, type ConnectionBonus, type SiteActionMatrix } from "@/lib/contact-value";
import { withImpact, type EditResult } from "@/lib/services/intensity-spheres-editor-service";
import { markDescriptionsStale } from "@/lib/services/scene-description-service";
import { recomputeSphereValues } from "@/lib/services/photo-act-value-service";

// The contact model's catalogue editor (slice 4, 2026-12-09): sites, actions, which action a site takes with its
// points, the actions' extras and the connection bonuses. Every change that can move a value runs through withImpact.
// Presets keep their sentences by names, so a rename is carried into them; something a sentence or preset uses is
// not deleted.

type Tx = Prisma.TransactionClient;
type SiteOwner = "WOMAN" | "MAN" | "BOTH";
type Closeness = "NONE" | "INTIMATE" | "GENITAL";
type PortSide = "LEFT" | "RIGHT" | "BOTTOM";
export type RuleKind = "SHOW" | "CONTACT" | "INSERT" | "MANIPULATE" | "FLUID" | "AUDIENCE" | "CONTROL" | "NONE";
/** A comma list from the editor: trimmed, empty dropped, each once, in its order */
const list = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];

const required = (s: string | undefined, what: string) => {
  const t = s?.trim();
  if (!t) throw new Error(`${what} is required`);
  return t;
};
const clean = (s: string | null | undefined) => s?.trim() || null;

// ── Usage ──────────────────────────────────────────────────────────────────────
export type ContactUsage = {
  /** Sentences on acts by site id / action id / "site|action" / extra option id */
  sites: Record<string, number>;
  actions: Record<string, number>;
  pairs: Record<string, number>;
  options: Record<string, number>;
};

export async function getContactUsage(client: Tx | typeof prisma = prisma): Promise<ContactUsage> {
  const [pairs, options] = await Promise.all([
    client.photoActContact.groupBy({ by: ["siteId", "actionId"], _count: { _all: true } }),
    client.$queryRaw<{ id: string; n: bigint }[]>`SELECT o AS id, count(*) n FROM "PhotoActContact", unnest("extraOptionIds") o GROUP BY o`,
  ]);
  const u: ContactUsage = { sites: {}, actions: {}, pairs: {}, options: {} };
  for (const p of pairs) {
    const n = p._count._all;
    u.sites[p.siteId] = (u.sites[p.siteId] ?? 0) + n;
    u.actions[p.actionId] = (u.actions[p.actionId] ?? 0) + n;
    u.pairs[`${p.siteId}|${p.actionId}`] = n;
  }
  for (const o of options) u.options[o.id] = Number(o.n);
  return u;
}

/** The presets whose sentences match, with their names — for refusals */
async function presetsWith(tx: Tx, match: (c: PresetContact) => boolean): Promise<string[]> {
  const rows = await tx.intensityPreset.findMany({ select: { name: true, payload: true } });
  return rows.filter((p) => (parsePresetPayload(p.payload).contacts ?? []).some(match)).map((p) => p.name);
}

/** Rewrites the sentences of every preset */
async function rewritePresets(tx: Tx, map: (c: PresetContact) => PresetContact) {
  const rows = await tx.intensityPreset.findMany({ select: { id: true, payload: true } });
  for (const p of rows) {
    const pl = parsePresetPayload(p.payload);
    if (!pl.contacts?.length) continue;
    const next = pl.contacts.map(map);
    if (JSON.stringify(next) === JSON.stringify(pl.contacts)) continue;
    await tx.intensityPreset.update({ where: { id: p.id }, data: { payload: { ...(p.payload as object), contacts: next } as Prisma.InputJsonValue } });
  }
}

function refuse(what: string, acts: number, presets: string[]) {
  const parts = [acts ? `${acts} sentence${acts === 1 ? "" : "s"} on acts` : "", presets.length ? `the preset${presets.length === 1 ? "" : "s"} ${presets.join(", ")}` : ""].filter(Boolean);
  if (parts.length) throw new Error(`${what} is used by ${parts.join(" and ")} — it cannot be deleted`);
}

async function reorder(ids: string[], id: string, dir: -1 | 1, write: (id: string, n: number) => Prisma.PrismaPromise<unknown>) {
  const i = ids.indexOf(id);
  if (i < 0 || !ids[i + dir]) return;
  await prisma.$transaction(moveId(ids, id, i + dir).map((x, n) => write(x, n)));
}

// ── Sites ──────────────────────────────────────────────────────────────────────
export type SitePatch = Partial<{
  name: string; owner: SiteOwner; opening: Opening | null; area: string; description: string | null;
  /** The scene-description port (S1, 2026-12-14) */
  closeness: Closeness; depthReach: string[]; fluids: string[];
  /** Its value as the photo's focus (S2c); null = "?" */
  focusPoints: number | null;
  /** The depth grades' points (order of depthReach) and what "maxed out" means here (2026-12-15) */
  depthPoints: number[]; depthAnchor: string | null;
  /** Its side on the person's block in the node view (S6, 2026-12-16) */
  side: PortSide;
}>;

export async function createSite(input: { name: string; owner: SiteOwner }): Promise<{ id: string }> {
  const last = await prisma.intensitySite.aggregate({ _max: { sortOrder: true } });
  return prisma.intensitySite.create({
    data: { name: required(input.name, "A name"), owner: input.owner, sortOrder: (last._max.sortOrder ?? -1) + 1 },
    select: { id: true },
  });
}

export async function updateSite(id: string, patch: SitePatch): Promise<EditResult> {
  return withImpact(async (tx) => {
    const cur = await tx.intensitySite.findUniqueOrThrow({ where: { id } });
    const name = patch.name !== undefined ? required(patch.name, "A name") : undefined;
    if (patch.owner && patch.owner !== cur.owner && patch.owner !== "BOTH") {
      // a sentence at the site of someone it no longer belongs to
      const wrong = await tx.photoActContact.count({ where: { siteId: id, ...(patch.owner === "WOMAN" ? { targetManPosition: { not: null } } : { targetContributionId: { not: null } }) } });
      if (wrong) throw new Error(`${wrong} sentences put “${cur.name}” on ${patch.owner === "WOMAN" ? "a man" : "a woman"} — it stays ${cur.owner === "BOTH" ? "on both" : cur.owner.toLowerCase()}`);
    }
    await tx.intensitySite.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(patch.owner && { owner: patch.owner }),
        ...(patch.opening !== undefined && { opening: patch.opening }),
        ...(patch.area !== undefined && { area: required(patch.area, "An area") }),
        ...(patch.description !== undefined && { description: clean(patch.description) }),
        ...(patch.closeness && { closeness: patch.closeness }),
        ...(patch.depthReach && { depthReach: list(patch.depthReach) }),
        ...(patch.fluids && { fluids: list(patch.fluids) }),
        ...(patch.focusPoints !== undefined && { focusPoints: patch.focusPoints }),
        ...(patch.depthPoints && { depthPoints: patch.depthPoints }),
        ...(patch.depthAnchor !== undefined && { depthAnchor: clean(patch.depthAnchor) }),
        ...(patch.side && { side: patch.side }),
      },
    });
    if (name && name !== cur.name) await rewritePresets(tx, (c) => (c[2] === cur.name ? [c[0], c[1], name, c[3], c[4], c[5]] : c));
    // the scene description derives by closeness and opening (S2b): descriptions may derive differently now
    if ((patch.closeness && patch.closeness !== cur.closeness) || (patch.opening !== undefined && patch.opening !== cur.opening)) await markDescriptionsStale(tx);
  });
}

export async function deleteSite(id: string): Promise<EditResult> {
  return withImpact(async (tx) => {
    const s = await tx.intensitySite.findUniqueOrThrow({ where: { id } });
    refuse(`“${s.name}”`, await tx.photoActContact.count({ where: { siteId: id } }), await presetsWith(tx, (c) => c[2] === s.name));
    // out of the extras that were limited to it, and out of the modifiers' "a sentence at …"
    for (const g of await tx.intensityActionExtraGroup.findMany({ where: { siteIds: { has: id } } })) {
      await tx.intensityActionExtraGroup.update({ where: { id: g.id }, data: { siteIds: g.siteIds.filter((x) => x !== id) } });
    }
    for (const m of await tx.intensityModifier.findMany({ select: { id: true, conditions: true } })) {
      const conds = parseConditions(m.conditions);
      const next = conds.flatMap((c): ModifierCondition[] => (c.kind !== "site" ? [c] : c.siteIds.filter((x) => x !== id).length ? [{ kind: "site", siteIds: c.siteIds.filter((x) => x !== id) }] : []));
      if (next.length !== conds.length || JSON.stringify(next) !== JSON.stringify(conds)) await tx.intensityModifier.update({ where: { id: m.id }, data: { conditions: next as unknown as Prisma.InputJsonValue } });
    }
    await tx.intensitySite.delete({ where: { id } });
  });
}

export async function moveSite(id: string, dir: -1 | 1): Promise<void> {
  const ids = (await prisma.intensitySite.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true } })).map((x) => x.id);
  await reorder(ids, id, dir, (x, n) => prisma.intensitySite.update({ where: { id: x }, data: { sortOrder: n } }));
}

// ── Actions ────────────────────────────────────────────────────────────────────
export type ActionPatch = Partial<{
  name: string; description: string | null; fills: boolean; instruments: string[]; familyId: string | null; manners: string[];
  /** told from the other side (S4b): stored as this verb at these target ports, with this depth */
  inverseOfId: string | null; inverseAtSiteIds: string[]; inverseDepth: string | null;
  detailsOn: string[]; detailsOff: string[];
  /** the abuse frame it brings at least on the one it is done to (S5) */
  bringsAbuseStepId: string | null;
}>;

export async function createAction(name: string): Promise<{ id: string }> {
  const last = await prisma.intensityAction.aggregate({ _max: { sortOrder: true } });
  return prisma.intensityAction.create({ data: { name: required(name, "A name"), sortOrder: (last._max.sortOrder ?? -1) + 1 }, select: { id: true } });
}

export async function updateAction(id: string, patch: ActionPatch): Promise<EditResult> {
  return withImpact(async (tx) => {
    const cur = await tx.intensityAction.findUniqueOrThrow({ where: { id } });
    const name = patch.name !== undefined ? required(patch.name, "A name") : undefined;
    if (patch.fills !== undefined && patch.fills !== cur.fills) {
      // the sentences carry an object (fills) or an instrument (not): the switch would leave them without
      const n = await tx.photoActContact.count({ where: { actionId: id } });
      if (n) throw new Error(`${n} sentences use “${cur.name}” — “fills” cannot change while they exist`);
    }
    let instruments: string[] | undefined;
    if (patch.instruments) {
      instruments = [...new Set(patch.instruments.map((x) => x.trim()).filter(Boolean))];
      const gone = cur.instruments.filter((x) => !instruments!.includes(x));
      if (gone.length) {
        const n = await tx.photoActContact.count({ where: { actionId: id, instrument: { in: gone } } });
        const ps = await presetsWith(tx, (c) => c[3] === cur.name && c[4] != null && gone.includes(c[4]));
        if (n || ps.length) refuse(`“${gone.join(", ")}”`, n, ps);
      }
    }
    await tx.intensityAction.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(patch.description !== undefined && { description: clean(patch.description) }),
        ...(patch.fills !== undefined && { fills: patch.fills }),
        ...(instruments && { instruments }),
        ...(patch.familyId !== undefined && { familyId: patch.familyId }),
        ...(patch.manners && { manners: list(patch.manners) }),
        ...(patch.inverseOfId !== undefined && { inverseOfId: patch.inverseOfId === id ? null : patch.inverseOfId }),
        ...(patch.inverseAtSiteIds && { inverseAtSiteIds: [...new Set(patch.inverseAtSiteIds)] }),
        ...(patch.inverseDepth !== undefined && { inverseDepth: clean(patch.inverseDepth) }),
        ...(patch.detailsOn && { detailsOn: patch.detailsOn.filter(isDetail) }),
        ...(patch.detailsOff && { detailsOff: patch.detailsOff.filter(isDetail) }),
        ...(patch.bringsAbuseStepId !== undefined && { bringsAbuseStepId: patch.bringsAbuseStepId }),
      },
    });
    if (name && name !== cur.name) await rewritePresets(tx, (c) => (c[3] === cur.name ? [c[0], c[1], c[2], name, c[4], c[5]] : c));
    // the scene description derives by the action's family (S2b)
    if ((patch.familyId !== undefined && patch.familyId !== cur.familyId) || (patch.bringsAbuseStepId !== undefined && patch.bringsAbuseStepId !== cur.bringsAbuseStepId)) await markDescriptionsStale(tx);
  });
}

export async function deleteAction(id: string): Promise<EditResult> {
  return withImpact(async (tx) => {
    const a = await tx.intensityAction.findUniqueOrThrow({ where: { id } });
    refuse(`“${a.name}”`, await tx.photoActContact.count({ where: { actionId: id } }), await presetsWith(tx, (c) => c[3] === a.name));
    await tx.intensityAction.delete({ where: { id } });
  });
}

export async function moveAction(id: string, dir: -1 | 1): Promise<void> {
  const ids = (await prisma.intensityAction.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true } })).map((x) => x.id);
  await reorder(ids, id, dir, (x, n) => prisma.intensityAction.update({ where: { id: x }, data: { sortOrder: n } }));
}

// ── Which action a site takes ──────────────────────────────────────────────────
export async function setSiteAction(actionId: string, siteId: string, values: { points: number; pointsGiver: number | null }): Promise<EditResult> {
  return withImpact(async (tx) => {
    // a Control verb loads the body where it has points (S5): from none to some, or back, derives differently
    const [cur, action] = await Promise.all([
      tx.intensitySiteAction.findUnique({ where: { siteId_actionId: { siteId, actionId } }, select: { points: true } }),
      tx.intensityAction.findUniqueOrThrow({ where: { id: actionId }, select: { family: { select: { rule: true } } } }),
    ]);
    if (action.family?.rule === "CONTROL" && ((cur?.points ?? 0) === 0) !== (values.points === 0)) await markDescriptionsStale(tx);
    await tx.intensitySiteAction.upsert({
      where: { siteId_actionId: { siteId, actionId } },
      create: { siteId, actionId, points: values.points, pointsGiver: values.pointsGiver },
      update: { points: values.points, pointsGiver: values.pointsGiver },
    });
  });
}

/** Two of the action's extra groups as a matrix at this port (2026-12-16, outer × inner labia); null removes it */
export async function setSiteActionMatrix(actionId: string, siteId: string, matrix: SiteActionMatrix | null): Promise<EditResult> {
  return withImpact(async (tx) => {
    if (matrix) {
      const parsed = parseSiteActionMatrix(matrix);
      if (!parsed) throw new Error("The matrix is malformed");
      const ids = new Set((await tx.intensityActionExtraOption.findMany({ where: { group: { actionId } }, select: { id: true } })).map((o) => o.id));
      if (![...parsed.rows, ...parsed.cols].every((id) => ids.has(id))) throw new Error("The matrix names options this action does not have");
      matrix = parsed;
    }
    await tx.intensitySiteAction.update({ where: { siteId_actionId: { siteId, actionId } }, data: { matrix: (matrix ?? Prisma.DbNull) as never } });
  });
}

export async function removeSiteAction(actionId: string, siteId: string): Promise<EditResult> {
  return withImpact(async (tx) => {
    const [s, a] = await Promise.all([tx.intensitySite.findUniqueOrThrow({ where: { id: siteId } }), tx.intensityAction.findUniqueOrThrow({ where: { id: actionId } })]);
    refuse(`“${a.name} at ${s.name}”`, await tx.photoActContact.count({ where: { siteId, actionId } }), await presetsWith(tx, (c) => c[2] === s.name && c[3] === a.name));
    await tx.intensitySiteAction.delete({ where: { siteId_actionId: { siteId, actionId } } });
    for (const g of await tx.intensityActionExtraGroup.findMany({ where: { actionId, siteIds: { has: siteId } } })) {
      await tx.intensityActionExtraGroup.update({ where: { id: g.id }, data: { siteIds: g.siteIds.filter((x) => x !== siteId) } });
    }
  });
}

// ── What a port does as a means (S1, 2026-12-14) ──────────────────────────────
// No points: the value comes from the receiving end and the derived step, so these never move a value.
export async function setSiteMeans(actionId: string, siteId: string, sizes: string[]): Promise<void> {
  const data = { sizes: list(sizes) };
  await prisma.intensitySiteMeans.upsert({ where: { siteId_actionId: { siteId, actionId } }, create: { siteId, actionId, ...data }, update: data });
}

export async function removeSiteMeans(actionId: string, siteId: string): Promise<void> {
  await prisma.intensitySiteMeans.deleteMany({ where: { siteId, actionId } });
}

// ── Action families (S1, 2026-12-14) ───────────────────────────────────────────
// Kept by the user; the rule tells the code what to derive. Nothing derives from them yet, so no value moves.
export type FamilyPatch = Partial<{ name: string; description: string | null; rule: RuleKind; details: string[] }>;

export async function createFamily(name: string): Promise<{ id: string }> {
  const last = await prisma.intensityActionFamily.aggregate({ _max: { sortOrder: true } });
  return prisma.intensityActionFamily.create({ data: { name: required(name, "A name"), details: DEFAULT_DETAILS.NONE, sortOrder: (last._max.sortOrder ?? -1) + 1 }, select: { id: true } });
}

export async function updateFamily(id: string, patch: FamilyPatch): Promise<void> {
  const cur = await prisma.intensityActionFamily.findUniqueOrThrow({ where: { id }, select: { rule: true, details: true } });
  // a new rule brings its details along while the family still has the old rule's (2026-12-15)
  const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
  const details = patch.details ?? (patch.rule && patch.rule !== cur.rule && sameSet(cur.details, DEFAULT_DETAILS[cur.rule] ?? []) ? DEFAULT_DETAILS[patch.rule] : undefined);
  // the scene description derives by the family's rule (S2b)
  if (patch.rule && patch.rule !== cur.rule) await markDescriptionsStale();
  await prisma.intensityActionFamily.update({
    where: { id },
    data: {
      ...(patch.name !== undefined && { name: required(patch.name, "A name") }),
      ...(patch.description !== undefined && { description: clean(patch.description) }),
      ...(patch.rule && { rule: patch.rule }),
      ...(details && { details: details.filter(isDetail) }),
    },
  });
}

export async function deleteFamily(id: string): Promise<void> {
  const f = await prisma.intensityActionFamily.findUniqueOrThrow({ where: { id }, include: { _count: { select: { actions: true } } } });
  if (f._count.actions) throw new Error(`“${f.name}” still has ${f._count.actions} action${f._count.actions === 1 ? "" : "s"} — move them first`);
  await prisma.intensityActionFamily.delete({ where: { id } });
}

export async function moveFamily(id: string, dir: -1 | 1): Promise<void> {
  const ids = (await prisma.intensityActionFamily.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true } })).map((x) => x.id);
  await reorder(ids, id, dir, (x, n) => prisma.intensityActionFamily.update({ where: { id: x }, data: { sortOrder: n } }));
}

// ── Moods (S2c, 2026-12-14) ────────────────────────────────────────────────────
// A frame per woman, kept by the user; points per strand. Nothing derives from them until the switch, so no value moves.
export type MoodPatch = Partial<{ name: string; description: string | null }>;

export async function createMood(name: string): Promise<{ id: string }> {
  const last = await prisma.intensityMood.aggregate({ _max: { sortOrder: true } });
  return prisma.intensityMood.create({ data: { name: required(name, "A name"), sortOrder: (last._max.sortOrder ?? -1) + 1 }, select: { id: true } });
}

export async function updateMood(id: string, patch: MoodPatch): Promise<void> {
  await prisma.intensityMood.update({
    where: { id },
    data: { ...(patch.name !== undefined && { name: required(patch.name, "A name") }), ...(patch.description !== undefined && { description: clean(patch.description) }) },
  });
}

export async function deleteMood(id: string): Promise<void> {
  await prisma.intensityMood.delete({ where: { id } });
}

export async function moveMood(id: string, dir: -1 | 1): Promise<void> {
  const ids = (await prisma.intensityMood.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true } })).map((x) => x.id);
  await reorder(ids, id, dir, (x, n) => prisma.intensityMood.update({ where: { id: x }, data: { sortOrder: n } }));
}

/** What a mood adds in a strand: points (null = "?"), only at some of its steps (empty = all) */
export async function setMoodPoints(moodId: string, strandId: string, values: { points: number | null; stepIds: string[] }): Promise<void> {
  const data = { points: values.points, stepIds: [...new Set(values.stepIds)] };
  await prisma.intensityMoodPoints.upsert({ where: { moodId_strandId: { moodId, strandId } }, create: { moodId, strandId, ...data }, update: data });
}

export async function removeMoodPoints(moodId: string, strandId: string): Promise<void> {
  await prisma.intensityMoodPoints.deleteMany({ where: { moodId, strandId } });
}

// ── Sentence names (S4b, 2026-12-15) ──────────────────────────────────────────
// Patterns of optional conditions on a canonical sentence; they name rows and feed the search — no value moves.
export type NamePatch = Partial<{
  name: string; aliases: string[]; actionId: string; fromSiteIds: string[]; sizes: string[]; object: "none" | "held" | "worn" | null;
  toSiteIds: string[]; leads: "SOURCE" | "TARGET" | "BOTH" | null; otherPerson: boolean | null; depth: string | null; gradeStepIds: string[];
  description: string | null;
}>;

export async function createSentenceName(name: string, actionId: string): Promise<{ id: string }> {
  const last = await prisma.intensitySentenceName.aggregate({ _max: { sortOrder: true } });
  return prisma.intensitySentenceName.create({ data: { name: required(name, "A name"), actionId, sortOrder: (last._max.sortOrder ?? -1) + 1 }, select: { id: true } });
}

export async function updateSentenceName(id: string, patch: NamePatch): Promise<void> {
  await prisma.intensitySentenceName.update({
    where: { id },
    data: {
      ...(patch.name !== undefined && { name: required(patch.name, "A name") }),
      ...(patch.aliases && { aliases: list(patch.aliases) }),
      ...(patch.actionId && { actionId: patch.actionId }),
      ...(patch.fromSiteIds && { fromSiteIds: [...new Set(patch.fromSiteIds)] }),
      ...(patch.sizes && { sizes: list(patch.sizes) }),
      ...(patch.object !== undefined && { object: patch.object }),
      ...(patch.toSiteIds && { toSiteIds: [...new Set(patch.toSiteIds)] }),
      ...(patch.leads !== undefined && { leads: patch.leads }),
      ...(patch.otherPerson !== undefined && { otherPerson: patch.otherPerson }),
      ...(patch.depth !== undefined && { depth: clean(patch.depth) }),
      ...(patch.gradeStepIds && { gradeStepIds: [...new Set(patch.gradeStepIds)] }),
      ...(patch.description !== undefined && { description: clean(patch.description) }),
    },
  });
}

export async function deleteSentenceName(id: string): Promise<void> {
  await prisma.intensitySentenceName.delete({ where: { id } });
}

export async function moveSentenceName(id: string, dir: -1 | 1): Promise<void> {
  const ids = (await prisma.intensitySentenceName.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true } })).map((x) => x.id);
  await reorder(ids, id, dir, (x, n) => prisma.intensitySentenceName.update({ where: { id: x }, data: { sortOrder: n } }));
}

// ── Played role pairs (S2a, 2026-12-14) ───────────────────────────────────────
// Relation level 2: a pair of named sides (Dom / Sub), one may lead. Value 0 — context only, so no value moves.
export type PlayedRolePatch = Partial<{ sideA: string; sideB: string; leads: "A" | "B" | null; description: string | null }>;

export async function createPlayedRole(sideA: string, sideB: string): Promise<{ id: string }> {
  const last = await prisma.intensityPlayedRole.aggregate({ _max: { sortOrder: true } });
  return prisma.intensityPlayedRole.create({
    data: { sideA: required(sideA, "A side"), sideB: required(sideB, "The other side"), sortOrder: (last._max.sortOrder ?? -1) + 1 },
    select: { id: true },
  });
}

export async function updatePlayedRole(id: string, patch: PlayedRolePatch): Promise<void> {
  await prisma.intensityPlayedRole.update({
    where: { id },
    data: {
      ...(patch.sideA !== undefined && { sideA: required(patch.sideA, "A side") }),
      ...(patch.sideB !== undefined && { sideB: required(patch.sideB, "The other side") }),
      ...(patch.leads !== undefined && { leads: patch.leads }),
      ...(patch.description !== undefined && { description: clean(patch.description) }),
    },
  });
}

export async function deletePlayedRole(id: string): Promise<void> {
  const r = await prisma.intensityPlayedRole.findUniqueOrThrow({ where: { id }, include: { _count: { select: { scenes: true } } } });
  if (r._count.scenes) throw new Error(`“${r.sideA} / ${r.sideB}” is played in ${r._count.scenes} Szene${r._count.scenes === 1 ? "" : "n"} — it cannot be deleted`);
  await prisma.intensityPlayedRole.delete({ where: { id } });
}

export async function movePlayedRole(id: string, dir: -1 | 1): Promise<void> {
  const ids = (await prisma.intensityPlayedRole.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true } })).map((x) => x.id);
  await reorder(ids, id, dir, (x, n) => prisma.intensityPlayedRole.update({ where: { id: x }, data: { sortOrder: n } }));
}

// ── Extras ─────────────────────────────────────────────────────────────────────
export type ExtraGroupPatch = Partial<{ name: string; hint: string | null; siteIds: string[]; withWhat: string[]; stepIds: string[] }>;
export type ExtraOptionPatch = Partial<{ name: string; hint: string | null; points: number; pointsGiver: number | null }>;

const optionKey = (group: string, option: string) => `${group}:${option}`;

export async function createExtraGroup(actionId: string, name: string): Promise<{ id: string }> {
  const last = await prisma.intensityActionExtraGroup.aggregate({ where: { actionId }, _max: { sortOrder: true } });
  return prisma.$transaction(async (tx) => {
    const g = await tx.intensityActionExtraGroup.create({ data: { actionId, name: required(name, "A name"), sortOrder: (last._max.sortOrder ?? -1) + 1 }, select: { id: true } });
    await tx.intensityActionExtraOption.create({ data: { groupId: g.id, name: "yes", points: 0.5 } });
    return g;
  });
}

export async function updateExtraGroup(id: string, patch: ExtraGroupPatch): Promise<EditResult> {
  return withImpact(async (tx) => {
    const cur = await tx.intensityActionExtraGroup.findUniqueOrThrow({ where: { id }, include: { action: { select: { name: true } } } });
    const name = patch.name !== undefined ? required(patch.name, "A name") : undefined;
    await tx.intensityActionExtraGroup.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(patch.hint !== undefined && { hint: patch.hint?.trim() || null }),
        ...(patch.siteIds && { siteIds: [...new Set(patch.siteIds)] }),
        ...(patch.withWhat && { withWhat: [...new Set(patch.withWhat.map((x) => x.trim()).filter(Boolean))] }),
        ...(patch.stepIds && { stepIds: [...new Set(patch.stepIds)] }),
      },
    });
    if (name && name !== cur.name) {
      await rewritePresets(tx, (c) => (c[3] !== cur.action.name ? c : [c[0], c[1], c[2], c[3], c[4], c[5].map((e) => (e.startsWith(`${cur.name}:`) ? `${name}:${e.slice(cur.name.length + 1)}` : e))]));
    }
  });
}

export async function deleteExtraGroup(id: string): Promise<EditResult> {
  return withImpact(async (tx) => {
    const g = await tx.intensityActionExtraGroup.findUniqueOrThrow({ where: { id }, include: { options: { select: { id: true } }, action: { select: { name: true } } } });
    const ids = g.options.map((o) => o.id);
    const acts = ids.length ? await tx.photoActContact.count({ where: { extraOptionIds: { hasSome: ids } } }) : 0;
    refuse(`“${g.name}”`, acts, await presetsWith(tx, (c) => c[3] === g.action.name && c[5].some((e) => e.startsWith(`${g.name}:`))));
    await tx.intensityActionExtraGroup.delete({ where: { id } });
  });
}

export async function moveExtraGroup(id: string, dir: -1 | 1): Promise<void> {
  const g = await prisma.intensityActionExtraGroup.findUniqueOrThrow({ where: { id }, select: { actionId: true } });
  const ids = (await prisma.intensityActionExtraGroup.findMany({ where: { actionId: g.actionId }, orderBy: { sortOrder: "asc" }, select: { id: true } })).map((x) => x.id);
  await reorder(ids, id, dir, (x, n) => prisma.intensityActionExtraGroup.update({ where: { id: x }, data: { sortOrder: n } }));
}

export async function createExtraOption(groupId: string, name: string): Promise<{ id: string }> {
  const last = await prisma.intensityActionExtraOption.aggregate({ where: { groupId }, _max: { sortOrder: true } });
  return prisma.intensityActionExtraOption.create({ data: { groupId, name: required(name, "A name"), sortOrder: (last._max.sortOrder ?? -1) + 1 }, select: { id: true } });
}

export async function updateExtraOption(id: string, patch: ExtraOptionPatch): Promise<EditResult> {
  return withImpact(async (tx) => {
    const cur = await tx.intensityActionExtraOption.findUniqueOrThrow({ where: { id }, include: { group: { include: { action: { select: { name: true } } } } } });
    const name = patch.name !== undefined ? required(patch.name, "A name") : undefined;
    await tx.intensityActionExtraOption.update({
      where: { id },
      data: { ...(name && { name }), ...(patch.hint !== undefined && { hint: patch.hint?.trim() || null }), ...(patch.points !== undefined && { points: patch.points }), ...(patch.pointsGiver !== undefined && { pointsGiver: patch.pointsGiver }) },
    });
    if (name && name !== cur.name) {
      const from = optionKey(cur.group.name, cur.name), to = optionKey(cur.group.name, name);
      await rewritePresets(tx, (c) => (c[3] !== cur.group.action.name ? c : [c[0], c[1], c[2], c[3], c[4], c[5].map((e) => (e === from ? to : e))]));
    }
  });
}

export async function deleteExtraOption(id: string): Promise<EditResult> {
  return withImpact(async (tx) => {
    const o = await tx.intensityActionExtraOption.findUniqueOrThrow({ where: { id }, include: { group: { include: { action: { select: { name: true } }, _count: { select: { options: true } } } } } });
    if (o.group._count.options <= 1) throw new Error(`“${o.name}” is the only option of “${o.group.name}” — delete the group instead`);
    const key = optionKey(o.group.name, o.name);
    refuse(`“${o.name}”`, await tx.photoActContact.count({ where: { extraOptionIds: { has: id } } }), await presetsWith(tx, (c) => c[3] === o.group.action.name && c[5].includes(key)));
    await tx.intensityActionExtraOption.delete({ where: { id } });
  });
}

export async function moveExtraOption(id: string, dir: -1 | 1): Promise<void> {
  const o = await prisma.intensityActionExtraOption.findUniqueOrThrow({ where: { id }, select: { groupId: true } });
  const ids = (await prisma.intensityActionExtraOption.findMany({ where: { groupId: o.groupId }, orderBy: { sortOrder: "asc" }, select: { id: true } })).map((x) => x.id);
  await reorder(ids, id, dir, (x, n) => prisma.intensityActionExtraOption.update({ where: { id: x }, data: { sortOrder: n } }));
}

// ── Connection bonuses ─────────────────────────────────────────────────────────
export async function updateConnectionBonus(b: ConnectionBonus): Promise<EditResult> {
  const rows = (r: [number, number][]) => [...r].filter(([n]) => Number.isInteger(n) && n >= 2).sort((a, c) => a[0] - c[0]);
  const value = JSON.stringify({ ...b, openings: rows(b.openings), several: rows(b.several) });
  return withImpact(async (tx) => {
    await tx.setting.upsert({ where: { key: CONNECTION_BONUS_KEY }, create: { key: CONNECTION_BONUS_KEY, value }, update: { value } });
  });
}

// ── Pose names (2026-12-15) ───────────────────────────────────────────────────
// An industry name for a posture, read from the photo's tags (one of within a tag group, all groups) — no points.
export type PosePatch = Partial<{ name: string; aliases: string[]; tagIds: string[]; description: string | null }>;

export async function createPose(name: string): Promise<{ id: string }> {
  const last = await prisma.intensityPose.aggregate({ _max: { sortOrder: true } });
  return prisma.intensityPose.create({ data: { name: required(name, "A pose"), sortOrder: (last._max.sortOrder ?? -1) + 1 }, select: { id: true } });
}

export async function updatePose(id: string, patch: PosePatch): Promise<void> {
  await prisma.intensityPose.update({
    where: { id },
    data: {
      ...(patch.name !== undefined && { name: required(patch.name, "A pose") }),
      ...(patch.aliases && { aliases: list(patch.aliases) }),
      ...(patch.tagIds && { tagIds: [...new Set(patch.tagIds)] }),
      ...(patch.description !== undefined && { description: clean(patch.description) }),
    },
  });
}

export async function deletePose(id: string): Promise<void> {
  await prisma.intensityPose.delete({ where: { id } });
}

export async function movePose(id: string, dir: -1 | 1): Promise<void> {
  const ids = (await prisma.intensityPose.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true } })).map((x) => x.id);
  await reorder(ids, id, dir, (x, n) => prisma.intensityPose.update({ where: { id: x }, data: { sortOrder: n } }));
}

// ── Person marks (2026-12-15) ─────────────────────────────────────────────────
// Markers on a woman beside her mood (ass to mouth, orgasm …): each row counts on her acts in a strand, or on her acts at
// a port of hers, by role. Recomputes the values.
export type MarkPatch = Partial<{ name: string; description: string | null; bringsAbuseStepId: string | null }>;
export type MarkRowPatch = Partial<{ strandId: string | null; siteId: string | null; pointsSelf: number | null; pointsReceives: number | null; pointsGives: number | null }>;

export async function createMark(name: string): Promise<{ id: string }> {
  const last = await prisma.intensityMark.aggregate({ _max: { sortOrder: true } });
  return prisma.intensityMark.create({ data: { name: required(name, "A name"), sortOrder: (last._max.sortOrder ?? -1) + 1 }, select: { id: true } });
}

export async function updateMark(id: string, patch: MarkPatch): Promise<void> {
  const cur = await prisma.intensityMark.findUniqueOrThrow({ where: { id }, select: { bringsAbuseStepId: true } });
  await prisma.intensityMark.update({
    where: { id },
    data: {
      ...(patch.name !== undefined && { name: required(patch.name, "A name") }),
      ...(patch.description !== undefined && { description: clean(patch.description) }),
      ...(patch.bringsAbuseStepId !== undefined && { bringsAbuseStepId: patch.bringsAbuseStepId }),
    },
  });
  // the frame a mark brings is in the derived acts (S5)
  if (patch.bringsAbuseStepId !== undefined && patch.bringsAbuseStepId !== cur.bringsAbuseStepId) await markDescriptionsStale();
}

export async function deleteMark(id: string): Promise<void> {
  await prisma.intensityMark.delete({ where: { id } });
  await recomputeSphereValues();
}

export async function moveMark(id: string, dir: -1 | 1): Promise<void> {
  const ids = (await prisma.intensityMark.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true } })).map((x) => x.id);
  await reorder(ids, id, dir, (x, n) => prisma.intensityMark.update({ where: { id: x }, data: { sortOrder: n } }));
}

export async function addMarkRow(markId: string, target: { strandId: string } | { siteId: string }): Promise<{ id: string }> {
  const last = await prisma.intensityMarkPoints.aggregate({ where: { markId }, _max: { sortOrder: true } });
  return prisma.intensityMarkPoints.create({ data: { markId, ...target, sortOrder: (last._max.sortOrder ?? -1) + 1 }, select: { id: true } });
}

export async function updateMarkRow(id: string, patch: MarkRowPatch): Promise<void> {
  await prisma.intensityMarkPoints.update({ where: { id }, data: patch });
  await recomputeSphereValues();
}

export async function removeMarkRow(id: string): Promise<void> {
  await prisma.intensityMarkPoints.delete({ where: { id } });
  await recomputeSphereValues();
}

