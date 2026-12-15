import { prisma } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { EXPOSURE_GRADES, parseMatrix } from "@/lib/intensity-presentation";
import {
  DEFAULT_INTENSITY_MAX,
  formatIntensity,
  INTENSITY_MAX_RANGE,
  intensityCap,
  isIntensityStep,
  isPointsStep,
  SCENARIO_IDS,
} from "@/lib/intensity";
import { getSetting, setSetting } from "@/lib/services/setting-service";
import { renameInTagQuery, type CatalogRename } from "@/lib/tag-query";
import { isLadderColor } from "@/lib/intensity-ladders";
import { recomputeSphereValues } from "@/lib/services/photo-act-value-service";

// The intensity catalog (ADR-0036): scenarios (columns, ordered by sortOrder),
// each with its own acts carrying an intensity level; extras that add fixed
// points, optionally in groups (at most one per group), and Max, which sets 10.
// The scale says in the user's words what each value means.

export const INTENSITY_MAX_KEY = "intensity-max";
const MAX_KEY = INTENSITY_MAX_KEY;

/** The top of this tenant's scale (2026-10-23): a whole number, 10 unless set */
export const INTENSITY_MODEL_KEY = "intensity-model";
/** "description" (scene-description S4e, 2026-12-15): the spheres views, rated by describing — the description editor,
 *  the Szenen; the old card only shows */
export type IntensityModel = "acts" | "spheres" | "description";

/** Which model the views read (ADR-0036 round 6, S5): the acts (until the migration) or the spheres — the description
 *  model reads the spheres too */
export async function getIntensityModel(): Promise<IntensityModel> {
  const v = await getSetting(INTENSITY_MODEL_KEY);
  return v === "spheres" || v === "description" ? v : "acts";
}

/** The views read the spheres (spheres or description) */
export const readsSpheres = (m: IntensityModel | undefined | null) => m === "spheres" || m === "description";

/** Switches the views; to the spheres it first writes every value of the photo acts (the cache) */
export async function setIntensityModel(model: IntensityModel): Promise<{ values: number }> {
  const values = model !== "acts" ? await recomputeSphereValues() : 0;
  await setSetting(INTENSITY_MODEL_KEY, model);
  return { values };
}

export async function getIntensityMax(): Promise<number> {
  const n = Number(await getSetting(MAX_KEY));
  return Number.isInteger(n) && n >= INTENSITY_MAX_RANGE.min && n <= INTENSITY_MAX_RANGE.max ? n : DEFAULT_INTENSITY_MAX;
}

/**
 * Sets Max; the cap follows half a step below. Lowering is refused while acts
 * sit above the new cap or values above the new Max are described — they are
 * named, nothing changes silently. The Max row's title and description travel
 * with Max. Every value is re-rated on read; no act's level changes.
 */
export async function setIntensityMax(next: number) {
  if (!Number.isInteger(next) || next < INTENSITY_MAX_RANGE.min || next > INTENSITY_MAX_RANGE.max) {
    throw new Error(`Max is a whole number from ${INTENSITY_MAX_RANGE.min} to ${INTENSITY_MAX_RANGE.max}.`);
  }
  const current = await getIntensityMax();
  if (next === current) return;
  const cap = intensityCap(next);
  const [above, described, target, boundaries] = await Promise.all([
    prisma.intensityAct.findMany({
      where: { level: { gt: cap } },
      orderBy: [{ level: "desc" }, { name: "asc" }],
      select: { name: true, level: true, scenario: { select: { name: true } } },
    }),
    prisma.intensityScaleStep.findMany({
      where: { value: { gt: next, not: current } },
      orderBy: { value: "asc" },
      select: { value: true },
    }),
    prisma.intensityScaleStep.findUnique({ where: { value: next }, select: { id: true } }),
    prisma.intensityBoundary.findMany({ where: { value: { gt: next } }, orderBy: { value: "asc" }, select: { value: true, title: true } }),
  ]);
  const problems: string[] = [];
  if (above.length) {
    const shown = above.slice(0, 5).map((a) => `${a.name} (${a.scenario.name}, ${formatIntensity(a.level)})`);
    const more = above.length > 5 ? ` and ${above.length - 5} more` : "";
    problems.push(`${above.length} ${above.length === 1 ? "act sits" : "acts sit"} above ${formatIntensity(cap)}: ${shown.join(", ")}${more}`);
  }
  if (described.length) {
    problems.push(`values above ${next} are described: ${described.map((d) => formatIntensity(d.value)).join(", ")}`);
  }
  if (boundaries.length) {
    problems.push(`boundaries lie above ${next}: ${boundaries.map((b) => `${b.title} (${formatIntensity(b.value)})`).join(", ")}`);
  }
  const maxRow = await prisma.intensityScaleStep.findUnique({ where: { value: current }, select: { id: true } });
  if (maxRow && target) problems.push(`${next} has its own title — the Max row's text cannot move there`);
  if (problems.length) throw new Error(`Max cannot become ${next} — ${problems.join("; ")}. Move or clear them first.`);

  await prisma.$transaction(async (tx) => {
    if (maxRow) await tx.intensityScaleStep.update({ where: { id: maxRow.id }, data: { value: next } });
  });
  await setSetting(MAX_KEY, String(next));
  await recomputeSphereValues();
}

export async function getIntensityCatalog() {
  const [max, scale, boundaries, scenarios, groupRows, extraRows, signGroups, signRows, ladders, relationRoles] = await Promise.all([
    getIntensityMax(),
    prisma.intensityScaleStep.findMany({ orderBy: { value: "asc" }, select: { value: true, title: true, description: true } }),
    prisma.intensityBoundary.findMany({
      orderBy: { value: "asc" },
      select: { id: true, value: true, title: true, description: true },
    }),
    prisma.intensityScenario.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        acts: {
          orderBy: [{ level: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
          include: {
            _count: { select: { contributions: true } },
            actlets: {
              orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
              select: {
                id: true,
                name: true,
                description: true,
                points: true,
                groupId: true,
                notWithMan: true,
                tags: {
                  select: {
                    tagDefinition: {
                      select: {
                        id: true,
                        name: true,
                        group: { select: { name: true, color: true } },
                        // Its vocabulary (2026-11-30): synonyms and the named kinds under it — "splits" under "extreme pose"
                        aliases: { select: { name: true } },
                        children: { select: { id: true, name: true, aliases: { select: { name: true } } } },
                        extraChildren: { select: { tag: { select: { id: true, name: true, aliases: { select: { name: true } } } } } },
                      },
                    },
                  },
                },
                _count: { select: { ticks: true, marks: true } },
              },
            },
            actletGroups: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, isSide: true, isPartner: true, isRegion: true } },
          },
        },
      },
    }),
    prisma.intensityExtraGroup.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { scenariosOff: { select: { scenarioId: true } } },
    }),
    // Within a group (and among the free ones) by points, then name — the natural rise, no upkeep
    prisma.intensityExtra.findMany({
      orderBy: [{ points: "asc" }, { name: "asc" }],
      include: {
        _count: { select: { contributions: true, actOverrides: true } },
        scenariosOff: { select: { scenarioId: true } },
      },
    }),
    // Signs (2026-11-30): per photo and person, for every act there
    prisma.intensitySignGroup.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    prisma.intensitySign.findMany({
      orderBy: [{ points: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        description: true,
        points: true,
        groupId: true,
        _count: { select: { marks: true, retiredExtras: true } },
      },
    }),
    // Ladders (2026-12-01): families of acts, a colour each
    prisma.intensityLadder.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, color: true, presentation: true, presentationMatrix: true, exposureAnchors: true, _count: { select: { acts: true } } },
    }),
    // Relation from the people (2026-12-03): what each Connections role is worth between two women in an act together
    prisma.relationshipRole.findMany({
      orderBy: [{ category: "asc" }, { sortOrder: "asc" }],
      select: { id: true, name: true, inverseName: true, category: true, intensityExtraId: true, _count: { select: { relationships: true } } },
    }),
  ]);
  // Where each counts not (2026-10-23): a group for all its extras, an extra without a group on its own; Max always counts
  const groups = groupRows.map(({ scenariosOff, ...g }) => ({ ...g, offIn: scenariosOff.map((o) => o.scenarioId) }));
  const groupOff = new Map(groups.map((g) => [g.id, g.offIn]));
  const extras = extraRows.map(({ scenariosOff, ...e }) => ({
    ...e,
    offIn: e.isMax ? [] : e.groupId ? (groupOff.get(e.groupId) ?? []) : scenariosOff.map((o) => o.scenarioId),
  }));
  return { max, model: await getIntensityModel(), scale, boundaries, scenarios, groups, extras, signGroups, signs: signRows, ladders, relationRoles };
}

/** The scenarios an extra's group's extras do not count in — none: all of them */
export async function setIntensityGroupScenariosOff(groupId: string, scenarioIds: string[]) {
  await prisma.$transaction(async (tx) => {
    await tx.intensityExtraGroupScenarioOff.deleteMany({ where: { groupId } });
    if (scenarioIds.length) {
      await tx.intensityExtraGroupScenarioOff.createMany({ data: [...new Set(scenarioIds)].map((scenarioId) => ({ groupId, scenarioId })) });
    }
  });
}

/** The scenarios an extra without a group does not count in; Max counts everywhere, a grouped extra follows its group */
export async function setIntensityExtraScenariosOff(extraId: string, scenarioIds: string[]) {
  const extra = await prisma.intensityExtra.findUniqueOrThrow({ where: { id: extraId }, select: { isMax: true, groupId: true } });
  if (extra.isMax) throw new Error("Max counts in every scenario.");
  if (extra.groupId) throw new Error("An extra in a group counts where its group does — set it on the group.");
  await prisma.$transaction(async (tx) => {
    await tx.intensityExtraScenarioOff.deleteMany({ where: { extraId } });
    if (scenarioIds.length) {
      await tx.intensityExtraScenarioOff.createMany({ data: [...new Set(scenarioIds)].map((scenarioId) => ({ extraId, scenarioId })) });
    }
  });
}

export type IntensityCatalog = Awaited<ReturnType<typeof getIntensityCatalog>>;

/** True when at least one act exists — before that the catalog is unused */
export async function hasIntensityCatalog(): Promise<boolean> {
  return (await prisma.intensityAct.count()) > 0;
}

function cleanName(name: string): string {
  const n = name.trim();
  if (!n) throw new Error("Name is required.");
  return n;
}

function checkStep(value: number, what: string) {
  if (!isIntensityStep(value)) throw new Error(`${what} must be 0 or more, in tenths.`);
}

/** An extra's points: tenths (since 2026-12-07), below zero too (a circumstance that makes it easier) */
function checkPoints(value: number) {
  if (!isPointsStep(value)) throw new Error("Points go in steps of 0.1, from −20 to +20.");
}

/**
 * Saved filters and Smart Collections name acts and scenarios in their `tags=`
 * query; a rename rewrites them in the same transaction, so none goes empty.
 */
export async function rewriteSavedQueries(tx: Prisma.TransactionClient, rename: CatalogRename) {
  const rows = await tx.savedFilter.findMany({ where: { params: { contains: "tags=" } }, select: { id: true, params: true } });
  for (const row of rows) {
    const params = new URLSearchParams(row.params);
    const text = params.get("tags");
    if (!text) continue;
    const next = renameInTagQuery(text, rename);
    if (next === text) continue;
    params.set("tags", next);
    await tx.savedFilter.update({ where: { id: row.id }, data: { params: params.toString() } });
  }
}

async function nextSortOrder(max: Promise<{ _max: { sortOrder: number | null } }>) {
  return ((await max)._max.sortOrder ?? -1) + 1;
}

// ─── Scale ───────────────────────────────────────────────────────────────────

/**
 * Names and describes what an intensity value means. Only the given field
 * changes; an empty text clears it, and a value with neither is removed.
 */
export async function updateIntensityScaleStep(value: number, data: { title?: string; description?: string }) {
  if (!isIntensityStep(value) || value > (await getIntensityMax())) throw new Error("Not a value on the scale.");
  const clean = (t: string | undefined) => (t === undefined ? undefined : t.trim() || null);
  const title = clean(data.title);
  const description = clean(data.description);
  await prisma.$transaction(async (tx) => {
    const step = await tx.intensityScaleStep.upsert({
      where: { value },
      create: { value, title: title ?? null, description: description ?? null },
      update: { ...(title !== undefined && { title }), ...(description !== undefined && { description }) },
    });
    if (!step.title && !step.description) await tx.intensityScaleStep.delete({ where: { value } });
  });
}

// ─── Boundaries ──────────────────────────────────────────────────────────────

/**
 * A boundary between two levels (2026-10-23): a named line on the seam just
 * below `value` — "at 4.5" lies between 4.4 and 4.5. One per seam, above 0 and up
 * to Max (a boundary at Max is the step into Max). Tenths since 2026-12-09.
 */
export async function createIntensityBoundary(value: number, title: string, description?: string | null) {
  const max = await getIntensityMax();
  if (!isIntensityStep(value) || value <= 0 || value > max) {
    throw new Error(`A boundary lies on a seam from 0.1 up to ${max}, in tenths.`);
  }
  const name = cleanName(title);
  const taken = await prisma.intensityBoundary.findUnique({ where: { value }, select: { title: true } });
  if (taken) throw new Error(`There is a boundary at ${formatIntensity(value)} already — “${taken.title}”.`);
  return prisma.intensityBoundary.create({
    data: { value, title: name, description: description?.trim() || null },
  });
}

/** Only the given field changes; an empty description clears it; a new value moves the boundary (2026-12-09) */
export async function updateIntensityBoundary(id: string, data: { title?: string; description?: string | null; value?: number }) {
  if (data.value !== undefined) {
    const max = await getIntensityMax();
    if (!isIntensityStep(data.value) || data.value <= 0 || data.value > max) {
      throw new Error(`A boundary lies on a seam from 0.1 up to ${max}, in tenths.`);
    }
    const taken = await prisma.intensityBoundary.findUnique({ where: { value: data.value }, select: { id: true, title: true } });
    if (taken && taken.id !== id) throw new Error(`There is a boundary at ${formatIntensity(data.value)} already — “${taken.title}”.`);
  }
  return prisma.intensityBoundary.update({
    where: { id },
    data: {
      ...(data.value !== undefined && { value: data.value }),
      ...(data.title !== undefined && { title: cleanName(data.title) }),
      ...(data.description !== undefined && { description: data.description?.trim() || null }),
    },
  });
}

export async function deleteIntensityBoundary(id: string) {
  await prisma.intensityBoundary.delete({ where: { id } });
}

// ─── Scenarios ───────────────────────────────────────────────────────────────

export async function createIntensityScenario(name: string) {
  const sortOrder = await nextSortOrder(prisma.intensityScenario.aggregate({ _max: { sortOrder: true } }));
  return prisma.intensityScenario.create({ data: { name: cleanName(name), sortOrder } });
}

export async function renameIntensityScenario(id: string, name: string) {
  const to = cleanName(name);
  return prisma.$transaction(async (tx) => {
    const { name: from } = await tx.intensityScenario.findUniqueOrThrow({ where: { id }, select: { name: true } });
    const scenario = await tx.intensityScenario.update({ where: { id }, data: { name: to } });
    if (from !== to) await rewriteSavedQueries(tx, { kind: "scenario", from, to });
    return scenario;
  });
}

export async function deleteIntensityScenario(id: string) {
  const used = await prisma.contributionAct.count({ where: { act: { scenarioId: id } } });
  if (used > 0) throw new Error(`Its acts are ticked in ${used} ${used === 1 ? "session" : "sessions"}.`);
  await prisma.intensityScenario.delete({ where: { id } });
}

/** Moves a scenario one place left (-1) or right (+1) */
export async function moveIntensityScenario(id: string, direction: -1 | 1) {
  await prisma.$transaction(async (tx) => {
    const all = await tx.intensityScenario.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true } });
    const i = all.findIndex((s) => s.id === id);
    const j = i + direction;
    if (i < 0 || j < 0 || j >= all.length) return;
    [all[i], all[j]] = [all[j], all[i]];
    for (const [sortOrder, s] of all.entries()) {
      await tx.intensityScenario.update({ where: { id: s.id }, data: { sortOrder } });
    }
  });
}

// ─── Acts ────────────────────────────────────────────────────────────────────

async function checkLevel(level: number) {
  checkStep(level, "The level");
  const max = await getIntensityMax();
  const cap = intensityCap(max);
  if (level > cap) throw new Error(`The level goes up to ${formatIntensity(cap)} — only Max reaches ${max}.`);
}

/** The next place at the end of a cell (scenario × level) */
async function endOfCell(tx: Prisma.TransactionClient, scenarioId: string, level: number) {
  return nextSortOrder(tx.intensityAct.aggregate({ where: { scenarioId, level }, _max: { sortOrder: true } }));
}

export async function createIntensityAct(scenarioId: string, name: string, level: number) {
  await checkLevel(level);
  return prisma.$transaction(async (tx) =>
    tx.intensityAct.create({
      data: { scenarioId, name: cleanName(name), level, sortOrder: await endOfCell(tx, scenarioId, level) },
    }),
  );
}

/**
 * Copies an act into another column (2026-12-05): name, level, description, ladder, its Exposure words, every
 * actlet group and actlet with points and implied tags — never ticks or photos. Into Partner it adds what a partner
 * act needs when missing: a side group (receiving / giving ±0) and Woman / Man ±0, to set by hand. Refused when the
 * column already has an act of that name.
 */
export async function copyIntensityActToScenario(actId: string, scenarioId: string) {
  return prisma.$transaction(async (tx) => {
    const act = await tx.intensityAct.findUniqueOrThrow({
      where: { id: actId },
      select: {
        name: true,
        level: true,
        description: true,
        ladderId: true,
        exposureAnchors: true,
        scenarioId: true,
        actletGroups: { select: { id: true, name: true, isSide: true, isPartner: true, isRegion: true, sortOrder: true } },
        actlets: { select: { name: true, description: true, points: true, groupId: true, sortOrder: true, notWithMan: true, tags: { select: { tagDefinitionId: true } } } },
      },
    });
    if (act.scenarioId === scenarioId) throw new Error("It is in that column already.");
    const target = await tx.intensityScenario.findUniqueOrThrow({ where: { id: scenarioId }, select: { name: true } });
    if (await tx.intensityAct.findFirst({ where: { scenarioId, name: act.name }, select: { id: true } })) {
      throw new Error(`${target.name} already has “${act.name}”.`);
    }
    const copy = await tx.intensityAct.create({
      data: {
        scenarioId,
        name: act.name,
        level: act.level,
        description: act.description,
        ladderId: act.ladderId,
        exposureAnchors: act.exposureAnchors ?? Prisma.DbNull,
        sortOrder: await endOfCell(tx, scenarioId, act.level),
      },
      select: { id: true },
    });
    const groupIds = new Map<string, string>();
    for (const g of act.actletGroups) {
      const made = await tx.intensityActletGroup.create({
        data: { actId: copy.id, name: g.name, isSide: g.isSide, isPartner: g.isPartner, isRegion: g.isRegion, sortOrder: g.sortOrder },
        select: { id: true },
      });
      groupIds.set(g.id, made.id);
    }
    for (const x of act.actlets) {
      await tx.intensityActlet.create({
        data: {
          actId: copy.id,
          name: x.name,
          description: x.description,
          points: x.points,
          groupId: x.groupId ? (groupIds.get(x.groupId) ?? null) : null,
          sortOrder: x.sortOrder,
          notWithMan: x.notWithMan,
          tags: { create: x.tags.map((t) => ({ tagDefinitionId: t.tagDefinitionId })) },
        },
      });
    }
    // Into Partner: the dimensions a partner act has
    if (scenarioId === SCENARIO_IDS.partner) {
      const top = Math.max(-1, ...act.actletGroups.map((g) => g.sortOrder));
      const pairs: { flag: "isSide" | "isPartner"; name: string; actlets: [string, string] }[] = [
        { flag: "isSide", name: "Side", actlets: ["receiving", "giving"] },
        { flag: "isPartner", name: "Partner", actlets: ["Woman", "Man"] },
      ];
      for (const [i, p] of pairs.entries()) {
        if (act.actletGroups.some((g) => g[p.flag]) || act.actletGroups.some((g) => g.name === p.name)) continue;
        if (act.actlets.some((x) => p.actlets.includes(x.name))) continue;
        const g = await tx.intensityActletGroup.create({ data: { actId: copy.id, name: p.name, [p.flag]: true, sortOrder: top + 1 + i }, select: { id: true } });
        for (const [j, name] of p.actlets.entries()) {
          await tx.intensityActlet.create({ data: { actId: copy.id, name, points: 0, groupId: g.id, sortOrder: -2 + j } });
        }
      }
    }
    return copy;
  });
}

export type IntensityActPlace = {
  scenarioId: string;
  level: number;
  /** The act to stand before in that cell; null for the end */
  beforeId: string | null;
};

/**
 * Moves acts into a cell — another scenario and/or level — at a place in its
 * order, keeping their given order (the board, 2026-10-23). The cell is
 * renumbered; ticks, photos and extras stay with the acts.
 */
export async function moveIntensityActs(ids: string[], to: IntensityActPlace) {
  await checkLevel(to.level);
  const moving = [...new Set(ids)];
  if (moving.length === 0) return;
  await prisma.$transaction(async (tx) => {
    const acts = await tx.intensityAct.findMany({ where: { id: { in: moving } }, select: { id: true, name: true, scenarioId: true } });
    if (acts.length !== moving.length) throw new Error("An act is gone — reload the page.");
    const names = new Set<string>();
    for (const a of acts) {
      if (names.has(a.name)) throw new Error(`Two acts called “${a.name}” cannot share a scenario.`);
      names.add(a.name);
    }
    const scenario = await tx.intensityScenario.findUniqueOrThrow({
      where: { id: to.scenarioId },
      select: { name: true, acts: { where: { id: { notIn: moving } }, select: { name: true } } },
    });
    const clash = scenario.acts.find((a) => names.has(a.name));
    if (clash) throw new Error(`${scenario.name} already has “${clash.name}”.`);

    const stay = await tx.intensityAct.findMany({
      where: { scenarioId: to.scenarioId, level: to.level, id: { notIn: moving } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true },
    });
    const order = stay.map((a) => a.id);
    const at = to.beforeId ? order.indexOf(to.beforeId) : -1;
    order.splice(at < 0 ? order.length : at, 0, ...moving);
    for (const [sortOrder, id] of order.entries()) {
      await tx.intensityAct.update({
        where: { id },
        data: moving.includes(id) ? { scenarioId: to.scenarioId, level: to.level, sortOrder } : { sortOrder },
      });
    }
  });
}

export async function updateIntensityAct(
  id: string,
  data: { name?: string; description?: string | null; level?: number },
) {
  if (data.level !== undefined) await checkLevel(data.level);
  const to = data.name === undefined ? undefined : cleanName(data.name);
  return prisma.$transaction(async (tx) => {
    const before = await tx.intensityAct.findUniqueOrThrow({
      where: { id },
      select: { name: true, level: true, scenarioId: true, scenario: { select: { name: true } } },
    });
    // A new level puts it at the end of its new row
    const relevel = data.level !== undefined && data.level !== before.level;
    const act = await tx.intensityAct.update({
      where: { id },
      data: {
        ...(to !== undefined && { name: to }),
        ...(data.description !== undefined && { description: data.description?.trim() || null }),
        ...(relevel && { level: data.level, sortOrder: await endOfCell(tx, before.scenarioId, data.level!) }),
      },
    });
    if (to !== undefined && to !== before.name) {
      const nameStaysTaken =
        (await tx.intensityAct.count({ where: { name: { equals: before.name, mode: "insensitive" } } })) > 0;
      await rewriteSavedQueries(tx, { kind: "act", scenario: before.scenario.name, from: before.name, to, nameStaysTaken });
    }
    return act;
  });
}

/** Where an act is ticked: each person and session, newest session first (the act's panel, K2) */
export async function getIntensityActUsage(actId: string) {
  const rows = await prisma.contributionAct.findMany({
    where: { actId },
    select: {
      id: true,
      contribution: {
        select: {
          session: { select: { id: true, name: true, date: true, datePrecision: true } },
          person: {
            select: { id: true, icgId: true, aliases: { where: { isCommon: true }, take: 1, select: { name: true } } },
          },
        },
      },
    },
  });
  return rows
    .map(({ id, contribution: { session, person } }) => ({
      id,
      session,
      person: { id: person.id, icgId: person.icgId, name: person.aliases[0]?.name ?? person.icgId },
    }))
    .sort((a, b) => (b.session.date?.getTime() ?? -Infinity) - (a.session.date?.getTime() ?? -Infinity));
}

export type IntensityActUsage = Awaited<ReturnType<typeof getIntensityActUsage>>;

export async function deleteIntensityAct(id: string) {
  const used = await prisma.contributionAct.count({ where: { actId: id } });
  if (used > 0) throw new Error(`Ticked in ${used} ${used === 1 ? "session" : "sessions"}.`);
  await prisma.intensityAct.delete({ where: { id } });
}

// ─── Actlets (2026-11-29) ────────────────────────────────────────────────────
// A refinement (0 points) or a bonus that belongs to one act alone. Ticks and
// per-photo marks hang on the act's ticks and evidence with cascade, so nothing
// is left behind when a photo is unlinked, an act unticked or an actlet deleted.
// Its tags are only referenced: the search finds a marked photo by them.

/** The actlet's own act: a group or a sibling must belong to it */
async function checkActletGroup(tx: Prisma.TransactionClient, actId: string, groupId: string | null | undefined) {
  if (!groupId) return;
  const g = await tx.intensityActletGroup.findUnique({ where: { id: groupId }, select: { actId: true } });
  if (!g || g.actId !== actId) throw new Error("That group belongs to another act.");
}

/**
 * Putting an actlet into a group must not leave a photo marked with two of the
 * group — at most one of a group counts per photo.
 */
async function checkActletGroupStaysSingle(tx: Prisma.TransactionClient, actletId: string, groupId: string) {
  // A Region allows several on a photo (2026-12-04)
  if ((await tx.intensityActletGroup.findUnique({ where: { id: groupId }, select: { isRegion: true } }))?.isRegion) return;
  const [row] = await tx.$queryRaw<{ n: bigint }[]>`
    SELECT count(*)::bigint AS n FROM "ContributionActMediaActlet" a
    JOIN "ContributionActMediaActlet" b ON b."contributionActId" = a."contributionActId" AND b."mediaItemId" = a."mediaItemId" AND b."actletId" <> a."actletId"
    JOIN "IntensityActlet" bl ON bl.id = b."actletId"
    WHERE a."actletId" = ${actletId} AND bl."groupId" = ${groupId}`;
  const n = Number(row?.n ?? 0);
  if (n > 0) throw new Error(`${n === 1 ? "A photo shows" : `${n} photos show`} it together with another actlet of that group — take one off first.`);
}

export async function createIntensityActlet(actId: string, name: string, points: number, groupId: string | null = null) {
  checkPoints(points);
  return prisma.$transaction(async (tx) => {
    await checkActletGroup(tx, actId, groupId);
    const sortOrder = await nextSortOrder(tx.intensityActlet.aggregate({ where: { actId }, _max: { sortOrder: true } }));
    return tx.intensityActlet.create({ data: { actId, name: cleanName(name), points, groupId, sortOrder } });
  });
}

export async function updateIntensityActlet(
  id: string,
  data: { name?: string; description?: string | null; points?: number; groupId?: string | null; notWithMan?: boolean },
) {
  if (data.points !== undefined) checkPoints(data.points);
  return prisma.$transaction(async (tx) => {
    const before = await tx.intensityActlet.findUniqueOrThrow({ where: { id }, select: { actId: true } });
    if (data.groupId !== undefined) {
      await checkActletGroup(tx, before.actId, data.groupId);
      if (data.groupId) await checkActletGroupStaysSingle(tx, id, data.groupId);
    }
    return tx.intensityActlet.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: cleanName(data.name) }),
        ...(data.description !== undefined && { description: data.description?.trim() || null }),
        ...(data.points !== undefined && { points: data.points }),
        ...(data.groupId !== undefined && { groupId: data.groupId }),
        ...(data.notWithMan !== undefined && { notWithMan: data.notWithMan }),
      },
    });
  });
}

/** Up or down among its act's actlets */
export async function moveIntensityActlet(id: string, direction: -1 | 1) {
  await prisma.$transaction(async (tx) => {
    const { actId } = await tx.intensityActlet.findUniqueOrThrow({ where: { id }, select: { actId: true } });
    const all = await tx.intensityActlet.findMany({ where: { actId }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true } });
    const order = all.map((a) => a.id);
    const at = order.indexOf(id);
    const to = at + direction;
    if (at < 0 || to < 0 || to >= order.length) return;
    [order[at], order[to]] = [order[to]!, order[at]!];
    for (const [sortOrder, aid] of order.entries()) await tx.intensityActlet.update({ where: { id: aid }, data: { sortOrder } });
  });
}

/** The tags an actlet implies — replaced as a whole */
export async function setIntensityActletTags(id: string, tagDefinitionIds: string[]) {
  const ids = [...new Set(tagDefinitionIds)];
  await prisma.$transaction(async (tx) => {
    await tx.intensityActletTag.deleteMany({ where: { actletId: id } });
    if (ids.length) await tx.intensityActletTag.createMany({ data: ids.map((tagDefinitionId) => ({ actletId: id, tagDefinitionId })) });
  });
}

/** What deleting an actlet takes with it: its ticks and the photos marked with it */
export async function getIntensityActletUsage(id: string) {
  const [ticks, photos, sessions] = await Promise.all([
    prisma.contributionActActlet.count({ where: { actletId: id } }),
    prisma.contributionActMediaActlet.count({ where: { actletId: id } }),
    prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(DISTINCT sc."sessionId")::bigint AS n FROM "ContributionActActlet" t
      JOIN "ContributionAct" ca ON ca.id = t."contributionActId" JOIN "SessionContribution" sc ON sc.id = ca."contributionId"
      WHERE t."actletId" = ${id}`,
  ]);
  return { ticks, photos, sessions: Number(sessions[0]?.n ?? 0) };
}

export type IntensityActletUsage = Awaited<ReturnType<typeof getIntensityActletUsage>>;

/** Deletes an actlet with its ticks and marks (cascade) — the panel asks first, naming the usage */
export async function deleteIntensityActlet(id: string) {
  await prisma.intensityActlet.delete({ where: { id } });
}

export async function createIntensityActletGroup(actId: string, name: string) {
  const sortOrder = await nextSortOrder(prisma.intensityActletGroup.aggregate({ where: { actId }, _max: { sortOrder: true } }));
  return prisma.intensityActletGroup.create({ data: { actId, name: cleanName(name), sortOrder } });
}

export async function renameIntensityActletGroup(id: string, name: string) {
  return prisma.intensityActletGroup.update({ where: { id }, data: { name: cleanName(name) } });
}

/**
 * Marks a group as the act's side (giving / receiving): the viewer sets it per
 * person like a role. One per act; its actlets are matched by name — giving,
 * receiving.
 */
export async function setIntensityActletGroupSide(id: string, isSide: boolean) {
  await prisma.$transaction(async (tx) => {
    const g = await tx.intensityActletGroup.findUniqueOrThrow({ where: { id }, select: { actId: true, isPartner: true } });
    if (isSide && g.isPartner) throw new Error("The partner group cannot be the side group too.");
    if (isSide) await tx.intensityActletGroup.updateMany({ where: { actId: g.actId, id: { not: id } }, data: { isSide: false } });
    await tx.intensityActletGroup.update({ where: { id }, data: { isSide } });
  });
}

/**
 * Marks a group as the act's partner — whom she does it with, Woman / Man
 * (2026-12-01): the viewer sets it per person like a role. One per act, never
 * the side group too.
 */
export async function setIntensityActletGroupPartner(id: string, isPartner: boolean) {
  await prisma.$transaction(async (tx) => {
    const g = await tx.intensityActletGroup.findUniqueOrThrow({ where: { id }, select: { actId: true, isSide: true } });
    if (isPartner && g.isSide) throw new Error("The side group cannot be the partner group too.");
    if (isPartner) await tx.intensityActletGroup.updateMany({ where: { actId: g.actId, id: { not: id } }, data: { isPartner: false } });
    await tx.intensityActletGroup.update({ where: { id }, data: { isPartner } });
  });
}

/** Deletes a group; its actlets stay, ungrouped */
export async function deleteIntensityActletGroup(id: string) {
  await prisma.intensityActletGroup.delete({ where: { id } });
}

// ─── An act made an actlet of another (2026-11-29) ──────────────────────────
// Losslessly: every tick of the old act becomes the new actlet ticked on the
// target act for the same person in the same session (ticked there if missing),
// its evidence photos move along marked with the actlet, then the old act goes.

export type ActToActletPreview = {
  from: { name: string; level: number; scenario: string };
  to: { name: string; level: number; scenario: string };
  /** Points that keep every value as it was: the old level minus the target's */
  keepPoints: number;
  ticks: number;
  photos: number;
  /** Ticks where the target act is ticked already — they join it (its own extras win) */
  joins: number;
};

async function checkActToActlet(fromActId: string, toActId: string) {
  if (fromActId === toActId) throw new Error("An act cannot become an actlet of itself.");
  const [from, to] = await Promise.all([
    prisma.intensityAct.findUniqueOrThrow({
      where: { id: fromActId },
      select: { name: true, level: true, scenario: { select: { name: true } }, _count: { select: { actlets: true } } },
    }),
    prisma.intensityAct.findUniqueOrThrow({ where: { id: toActId }, select: { name: true, level: true, scenario: { select: { name: true } } } }),
  ]);
  if (from._count.actlets > 0) throw new Error(`${from.name} has actlets of its own — remove them first.`);
  return { from, to };
}

export async function previewActToActlet(fromActId: string, toActId: string): Promise<ActToActletPreview> {
  const { from, to } = await checkActToActlet(fromActId, toActId);
  const [ticks, photos, joins] = await Promise.all([
    prisma.contributionAct.count({ where: { actId: fromActId } }),
    prisma.contributionActMedia.count({ where: { contributionAct: { actId: fromActId } } }),
    prisma.contributionAct.count({ where: { actId: fromActId, contribution: { intensityActs: { some: { actId: toActId } } } } }),
  ]);
  return {
    from: { name: from.name, level: from.level, scenario: from.scenario.name },
    to: { name: to.name, level: to.level, scenario: to.scenario.name },
    keepPoints: from.level - to.level,
    ticks,
    photos,
    joins,
  };
}

export async function convertActToActlet(fromActId: string, toActId: string, name: string, points: number) {
  checkPoints(points);
  const { from } = await checkActToActlet(fromActId, toActId);
  return prisma.$transaction(async (tx) => {
    const sortOrder = await nextSortOrder(tx.intensityActlet.aggregate({ where: { actId: toActId }, _max: { sortOrder: true } }));
    const actlet = await tx.intensityActlet.create({ data: { actId: toActId, name: cleanName(name), points, description: null, sortOrder } });
    const moved = await moveActIntoActletInTx(tx, fromActId, toActId, actlet.id);
    return { actletId: actlet.id, moved, from: from.name };
  });
}

/**
 * Every tick of `fromActId` becomes `actletId` ticked on `toActId` for the same
 * contribution (ticked there if missing — notes and extras come along when it
 * is new); its photos move along, marked with the actlet. Then
 * the old ticks and the old act go. Returns how many ticks moved.
 */
async function moveActIntoActletInTx(tx: Prisma.TransactionClient, fromActId: string, toActId: string, actletId: string) {
  {
    const olds = await tx.contributionAct.findMany({
      where: { actId: fromActId },
      select: {
        id: true,
        contributionId: true,
        notes: true,
        extras: { select: { extraId: true, mode: true } },
        media: { select: { mediaItemId: true, isAnchor: true, exposure: true, details: true, exposureChecked: true, men: true } },
      },
    });
    for (const old of olds) {
      let target = await tx.contributionAct.findUnique({ where: { contributionId_actId: { contributionId: old.contributionId, actId: toActId } } });
      if (!target) {
        target = await tx.contributionAct.create({ data: { contributionId: old.contributionId, actId: toActId, notes: old.notes } });
        if (old.extras.length) await tx.contributionActExtra.createMany({ data: old.extras.map((e) => ({ contributionActId: target!.id, ...e })) });
      } else if (!target.notes && old.notes) {
        await tx.contributionAct.update({ where: { id: target.id }, data: { notes: old.notes } });
      }
      await tx.contributionActActlet.createMany({ data: [{ contributionActId: target.id, actletId }], skipDuplicates: true });
      if (old.media.length) {
        const data = old.media.map((m) => ({ contributionActId: target!.id, mediaItemId: m.mediaItemId }));
        // An anchor stays one — now of the act · actlet band
        await tx.contributionActMedia.createMany({ data: old.media.map((m, i) => ({ ...data[i]!, isAnchor: m.isAnchor, exposure: m.exposure, details: m.details, exposureChecked: m.exposureChecked, men: m.men })), skipDuplicates: true });
        await tx.contributionActMediaActlet.createMany({ data: data.map((d) => ({ ...d, actletId })), skipDuplicates: true });
      }
    }
    // The old act's ticks go (their evidence, extras and exclusions with them — all carried over above), then the act
    await tx.contributionAct.deleteMany({ where: { actId: fromActId } });
    await tx.intensityAct.delete({ where: { id: fromActId } });
    return olds.length;
  }
}

// ─── Merging one act into another (2026-11-30) ──────────────────────────────
// The copies the dimensions remove ("same as Solo X" in G-G, "Self …") are the
// same act as their target: every tick, photo, anchor, extra departure, note
// moves to it, saved filters are rewritten, and the old act goes. Its level is the target's from then on.

export type ActMergePreview = {
  from: { name: string; level: number; scenario: string };
  into: { name: string; level: number; scenario: string };
  ticks: number;
  photos: number;
  /** Ticks where the target is ticked already — they join it (its own extras win) */
  joins: number;
};

async function checkActMerge(fromActId: string, intoActId: string) {
  if (fromActId === intoActId) throw new Error("An act cannot merge into itself.");
  const [from, into] = await Promise.all([
    prisma.intensityAct.findUniqueOrThrow({
      where: { id: fromActId },
      select: { name: true, level: true, scenario: { select: { name: true } }, _count: { select: { actlets: true } } },
    }),
    prisma.intensityAct.findUniqueOrThrow({ where: { id: intoActId }, select: { name: true, level: true, scenario: { select: { name: true } } } }),
  ]);
  if (from._count.actlets > 0) throw new Error(`${from.name} has actlets of its own — remove them first.`);
  return { from, into };
}

export async function previewActMerge(fromActId: string, intoActId: string): Promise<ActMergePreview> {
  const { from, into } = await checkActMerge(fromActId, intoActId);
  const [ticks, photos, joins] = await Promise.all([
    prisma.contributionAct.count({ where: { actId: fromActId } }),
    prisma.contributionActMedia.count({ where: { contributionAct: { actId: fromActId } } }),
    prisma.contributionAct.count({ where: { actId: fromActId, contribution: { intensityActs: { some: { actId: intoActId } } } } }),
  ]);
  return {
    from: { name: from.name, level: from.level, scenario: from.scenario.name },
    into: { name: into.name, level: into.level, scenario: into.scenario.name },
    ticks,
    photos,
    joins,
  };
}

export async function mergeIntensityActs(fromActId: string, intoActId: string) {
  const { from, into } = await checkActMerge(fromActId, intoActId);
  return prisma.$transaction(async (tx) => {
    const olds = await tx.contributionAct.findMany({
      where: { actId: fromActId },
      select: {
        contributionId: true,
        notes: true,
        extras: { select: { extraId: true, mode: true } },
        media: { select: { mediaItemId: true, isAnchor: true, exposure: true, details: true, exposureChecked: true, men: true } },
      },
    });
    for (const old of olds) {
      let target = await tx.contributionAct.findUnique({ where: { contributionId_actId: { contributionId: old.contributionId, actId: intoActId } } });
      if (!target) {
        target = await tx.contributionAct.create({ data: { contributionId: old.contributionId, actId: intoActId, notes: old.notes } });
        if (old.extras.length) await tx.contributionActExtra.createMany({ data: old.extras.map((e) => ({ contributionActId: target!.id, ...e })) });
      } else if (!target.notes && old.notes) {
        await tx.contributionAct.update({ where: { id: target.id }, data: { notes: old.notes } });
      }
      if (old.media.length) {
        await tx.contributionActMedia.createMany({
          data: old.media.map((m) => ({ contributionActId: target!.id, mediaItemId: m.mediaItemId, isAnchor: m.isAnchor, exposure: m.exposure, details: m.details, exposureChecked: m.exposureChecked, men: m.men })),
          skipDuplicates: true,
        });
      }
    }
    await tx.contributionAct.deleteMany({ where: { actId: fromActId } });
    await tx.intensityAct.delete({ where: { id: fromActId } });
    if (from.name.toLowerCase() !== into.name.toLowerCase()) {
      const nameStaysTaken = (await tx.intensityAct.count({ where: { name: { equals: from.name, mode: "insensitive" } } })) > 0;
      await rewriteSavedQueries(tx, { kind: "act", scenario: from.scenario.name, from: from.name, to: into.name, nameStaysTaken });
    }
    return { moved: olds.length, from: from.name, into: into.name };
  });
}

// ─── A giving / receiving pair folded into one act with sides (2026-11-29) ──
// "X (receiving)" becomes "X"; a side group holds the actlets receiving (±0)
// and giving (the difference, so every value stays); every tick and photo gets
// its side marked; "X (giving)" moves in as the giving actlet and goes.

const PAIR_NAME = /^(.*) \((giving|receiving)\)$/;

export type FoldPairPreview = {
  base: string;
  receiving: { id: string; level: number; ticks: number; photos: number };
  giving: { id: string; level: number; ticks: number; photos: number };
  /** The giving actlet's points: its level minus receiving's */
  givingPoints: number;
  /** Ticks of giving whose person has receiving ticked in the same session — they join it */
  joins: number;
};

async function findPair(actId: string) {
  const act = await prisma.intensityAct.findUniqueOrThrow({ where: { id: actId }, select: { id: true, name: true, scenarioId: true } });
  const m = act.name.match(PAIR_NAME);
  if (!m) throw new Error(`${act.name} is not one side of a giving / receiving pair.`);
  const base = m[1]!;
  const [receiving, giving, taken] = await Promise.all([
    prisma.intensityAct.findUnique({
      where: { scenarioId_name: { scenarioId: act.scenarioId, name: `${base} (receiving)` } },
      select: { id: true, level: true, _count: { select: { actlets: true } } },
    }),
    prisma.intensityAct.findUnique({
      where: { scenarioId_name: { scenarioId: act.scenarioId, name: `${base} (giving)` } },
      select: { id: true, level: true, _count: { select: { actlets: true } } },
    }),
    prisma.intensityAct.findUnique({ where: { scenarioId_name: { scenarioId: act.scenarioId, name: base } }, select: { id: true } }),
  ]);
  if (!receiving || !giving) throw new Error(`${base} needs both a (giving) and a (receiving) act in the same scenario.`);
  if (giving._count.actlets > 0) throw new Error(`${base} (giving) has actlets of its own — remove them first.`);
  if (taken) throw new Error(`The scenario already has an act called “${base}”.`);
  return { base, receiving, giving };
}

export async function previewFoldPair(actId: string): Promise<FoldPairPreview> {
  const { base, receiving, giving } = await findPair(actId);
  const count = (id: string) =>
    Promise.all([prisma.contributionAct.count({ where: { actId: id } }), prisma.contributionActMedia.count({ where: { contributionAct: { actId: id } } })]);
  const [[rt, rp], [gt, gp], joins] = await Promise.all([
    count(receiving.id),
    count(giving.id),
    prisma.contributionAct.count({ where: { actId: giving.id, contribution: { intensityActs: { some: { actId: receiving.id } } } } }),
  ]);
  return {
    base,
    receiving: { id: receiving.id, level: receiving.level, ticks: rt, photos: rp },
    giving: { id: giving.id, level: giving.level, ticks: gt, photos: gp },
    givingPoints: giving.level - receiving.level,
    joins,
  };
}

export async function foldPairIntoSides(actId: string) {
  const { base, receiving, giving } = await findPair(actId);
  return prisma.$transaction(async (tx) => {
    const before = await tx.intensityAct.findUniqueOrThrow({ where: { id: receiving.id }, select: { name: true, scenario: { select: { name: true } } } });
    await tx.intensityAct.update({ where: { id: receiving.id }, data: { name: base } });
    // Saved filters naming the receiving act follow the rename
    await rewriteSavedQueries(tx, { kind: "act", scenario: before.scenario.name, from: before.name, to: base, nameStaysTaken: false });
    const groupOrder = await nextSortOrder(tx.intensityActletGroup.aggregate({ where: { actId: receiving.id }, _max: { sortOrder: true } }));
    const group = await tx.intensityActletGroup.create({ data: { actId: receiving.id, name: "Side", isSide: true, sortOrder: groupOrder } });
    const order = await nextSortOrder(tx.intensityActlet.aggregate({ where: { actId: receiving.id }, _max: { sortOrder: true } }));
    const rec = await tx.intensityActlet.create({ data: { actId: receiving.id, name: "receiving", points: 0, groupId: group.id, sortOrder: order } });
    const giv = await tx.intensityActlet.create({
      data: { actId: receiving.id, name: "giving", points: giving.level - receiving.level, groupId: group.id, sortOrder: order + 1 },
    });
    // Every receiving tick and photo says so now
    const recTicks = await tx.contributionAct.findMany({ where: { actId: receiving.id }, select: { id: true, media: { select: { mediaItemId: true } } } });
    if (recTicks.length) {
      await tx.contributionActActlet.createMany({ data: recTicks.map((t) => ({ contributionActId: t.id, actletId: rec.id })), skipDuplicates: true });
      const marks = recTicks.flatMap((t) => t.media.map((m) => ({ contributionActId: t.id, mediaItemId: m.mediaItemId, actletId: rec.id })));
      if (marks.length) await tx.contributionActMediaActlet.createMany({ data: marks, skipDuplicates: true });
    }
    const moved = await moveActIntoActletInTx(tx, giving.id, receiving.id, giv.id);
    return { actId: receiving.id, receiving: recTicks.length, giving: moved };
  });
}

// ─── Ladders (2026-12-01) ────────────────────────────────────────────────────
// A family of acts rising over the levels across the columns; its colour tints
// its acts on the board. An act belongs to at most one.

function checkLadderColor(color: string) {
  if (!isLadderColor(color)) throw new Error("Not a ladder colour.");
}

export async function createIntensityLadder(name: string, color: string) {
  checkLadderColor(color);
  const sortOrder = await nextSortOrder(prisma.intensityLadder.aggregate({ _max: { sortOrder: true } }));
  return prisma.intensityLadder.create({ data: { name: cleanName(name), color, sortOrder } });
}

export async function updateIntensityLadder(
  id: string,
  data: { name?: string; color?: string; presentation?: boolean; presentationMatrix?: number[][] | null; exposureAnchors?: string[] | null },
) {
  if (data.color !== undefined) checkLadderColor(data.color);
  if (data.presentationMatrix != null) checkMatrix(data.presentationMatrix);
  const anchors = data.exposureAnchors === undefined ? undefined : cleanAnchors(data.exposureAnchors);
  return prisma.intensityLadder.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: cleanName(data.name) }),
      ...(data.color !== undefined && { color: data.color }),
      ...(data.presentation !== undefined && { presentation: data.presentation }),
      ...(data.presentationMatrix !== undefined && { presentationMatrix: data.presentationMatrix ?? Prisma.DbNull }),
      ...(anchors !== undefined && { exposureAnchors: anchors ?? Prisma.DbNull }),
    },
  });
}

/** A presentation matrix (2026-12-04): 4 Exposure rows × 7 Details columns, 0.5 steps within ±5 */
function checkMatrix(m: number[][]) {
  if (!parseMatrix(m)) throw new Error("The table needs 4 rows of 7 numbers.");
  if (m.flat().some((x) => Math.abs(x) > 5 || Math.round(x * 2) !== x * 2)) throw new Error("Each cell goes in 0.5 steps, between −5 and +5.");
}

/** Exposure anchors: 4 texts, trimmed; all empty → none (null) */
function cleanAnchors(a: string[] | null): string[] | null {
  if (a === null) return null;
  if (a.length !== EXPOSURE_GRADES.length) throw new Error("Exposure has 4 grades — give 4 texts.");
  const t = a.map((x) => x.trim());
  return t.every((x) => x === "") ? null : t;
}

/** An act's own Exposure anchors (2026-12-04) — null: its ladder's */
export async function setIntensityActExposureAnchors(id: string, anchors: string[] | null) {
  const clean = cleanAnchors(anchors);
  return prisma.intensityAct.update({ where: { id }, data: { exposureAnchors: clean ?? Prisma.DbNull } });
}

export async function moveIntensityLadder(id: string, direction: -1 | 1) {
  await prisma.$transaction(async (tx) => {
    const all = await tx.intensityLadder.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true } });
    const i = all.findIndex((l) => l.id === id);
    const j = i + direction;
    if (i < 0 || j < 0 || j >= all.length) return;
    [all[i], all[j]] = [all[j]!, all[i]!];
    for (const [k, l] of all.entries()) await tx.intensityLadder.update({ where: { id: l.id }, data: { sortOrder: k } });
  });
}

/** Deletes a ladder; its acts stay, without one */
export async function deleteIntensityLadder(id: string) {
  await prisma.intensityLadder.delete({ where: { id } });
}

/** Puts acts on a ladder — or off any (null) */
export async function setIntensityActsLadder(actIds: string[], ladderId: string | null) {
  await prisma.intensityAct.updateMany({ where: { id: { in: actIds } }, data: { ladderId } });
}

// ─── Extra groups ────────────────────────────────────────────────────────────

export async function createIntensityExtraGroup(name: string) {
  const sortOrder = await nextSortOrder(prisma.intensityExtraGroup.aggregate({ _max: { sortOrder: true } }));
  return prisma.intensityExtraGroup.create({ data: { name: cleanName(name), sortOrder } });
}

export async function renameIntensityExtraGroup(id: string, name: string) {
  return prisma.intensityExtraGroup.update({ where: { id }, data: { name: cleanName(name) } });
}

/** Deletes a group; its extras stay, ungrouped */
export async function deleteIntensityExtraGroup(id: string) {
  await prisma.intensityExtraGroup.delete({ where: { id } });
}

// ─── Extras ──────────────────────────────────────────────────────────────────

export async function createIntensityExtra(name: string, points: number, groupId: string | null) {
  checkPoints(points);
  const sortOrder = await nextSortOrder(prisma.intensityExtra.aggregate({ _max: { sortOrder: true } }));
  return prisma.intensityExtra.create({ data: { name: cleanName(name), points, groupId, sortOrder } });
}

/**
 * A group allows one of its extras per person in a session (and per act). Moving
 * an extra into a group must not leave a session holding two of them — both
 * would count.
 */
async function checkGroupStaysSingle(extraId: string, groupId: string) {
  const others = { extra: { groupId, id: { not: extraId } } };
  const [people, acts] = await Promise.all([
    prisma.sessionContribution.count({
      where: { intensityExtras: { some: { extraId } }, AND: { intensityExtras: { some: others } } },
    }),
    prisma.contributionAct.count({
      where: { extras: { some: { extraId, mode: "ADD" } }, AND: { extras: { some: { ...others, mode: "ADD" } } } },
    }),
  ]);
  const clashes = people + acts;
  if (clashes > 0) {
    const group = await prisma.intensityExtraGroup.findUnique({ where: { id: groupId }, select: { name: true } });
    throw new Error(
      `Sessions hold it together with another ${group?.name ?? "group"} extra ${clashes === 1 ? "once" : `${clashes} times`} — take one of them off first.`,
    );
  }
}

export async function updateIntensityExtra(
  id: string,
  data: { name?: string; points?: number; groupId?: string | null; placeAsSignId?: string | null },
) {
  const extra = await prisma.intensityExtra.findUniqueOrThrow({ where: { id }, select: { isMax: true } });
  if (extra.isMax && (data.points !== undefined || data.groupId !== undefined || data.placeAsSignId !== undefined)) {
    throw new Error("Max always sets 10 — only its name can change.");
  }
  if (data.points !== undefined) checkPoints(data.points);
  if (data.groupId) await checkGroupStaysSingle(id, data.groupId);
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.intensityExtra.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: cleanName(data.name) }),
        ...(data.points !== undefined && { points: data.points }),
        ...(data.groupId !== undefined && { groupId: data.groupId }),
        // Retired into a sign (2026-11-30): it still counts where set, is no longer chosen
        ...(data.placeAsSignId !== undefined && { placeAsSignId: data.placeAsSignId }),
      },
    });
    return updated;
  });
  await recomputeSphereValues();
  return result;
}

export async function deleteIntensityExtra(id: string) {
  const extra = await prisma.intensityExtra.findUniqueOrThrow({
    where: { id },
    select: { isMax: true, _count: { select: { contributions: true, actOverrides: true } } },
  });
  if (extra.isMax) throw new Error("Max cannot be deleted — rename it instead.");
  const used = extra._count.contributions + extra._count.actOverrides;
  if (used > 0) throw new Error(`Used ${used} ${used === 1 ? "time" : "times"} in sessions.`);
  await prisma.intensityExtra.delete({ where: { id } });
  await recomputeSphereValues();
}

// ─── Signs (2026-11-30) ──────────────────────────────────────────────────────
// Seen on a photo of one person, a sign lifts every act of theirs there by its
// points — real arousal, being tied, several partners at once. Groups allow one
// per person and photo (Lightly tied / Tied / Restrained).

export async function createIntensitySignGroup(name: string) {
  const sortOrder = await nextSortOrder(prisma.intensitySignGroup.aggregate({ _max: { sortOrder: true } }));
  return prisma.intensitySignGroup.create({ data: { name: cleanName(name), sortOrder } });
}

export async function renameIntensitySignGroup(id: string, name: string) {
  return prisma.intensitySignGroup.update({ where: { id }, data: { name: cleanName(name) } });
}

/** Deletes a sign group; its signs stay, ungrouped */
export async function deleteIntensitySignGroup(id: string) {
  await prisma.intensitySignGroup.delete({ where: { id } });
}

export async function createIntensitySign(name: string, points: number, groupId: string | null) {
  checkPoints(points);
  const sortOrder = await nextSortOrder(prisma.intensitySign.aggregate({ _max: { sortOrder: true } }));
  return prisma.intensitySign.create({ data: { name: cleanName(name), points, groupId, sortOrder } });
}

export async function updateIntensitySign(
  id: string,
  data: { name?: string; points?: number; description?: string | null; groupId?: string | null },
) {
  if (data.points !== undefined) checkPoints(data.points);
  if (data.groupId) {
    // One of a group per person and photo: a photo holding two of them after the move would count both
    const clashes = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM "ContributionMediaSign" a JOIN "ContributionMediaSign" b
        ON b."contributionId" = a."contributionId" AND b."mediaItemId" = a."mediaItemId" AND b."signId" <> a."signId"
      JOIN "IntensitySign" bs ON bs.id = b."signId"
      WHERE a."signId" = ${id} AND bs."groupId" = ${data.groupId}`;
    const n = Number(clashes[0]?.n ?? 0);
    if (n > 0) throw new Error(`Photos hold it together with another sign of that group ${n === 1 ? "once" : `${n} times`} — take one off first.`);
  }
  return prisma.intensitySign.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: cleanName(data.name) }),
      ...(data.points !== undefined && { points: data.points }),
      ...(data.description !== undefined && { description: data.description?.trim() || null }),
      ...(data.groupId !== undefined && { groupId: data.groupId }),
    },
  });
  await recomputeSphereValues();
}

/** Deletes a sign — refused while photos carry it */
export async function deleteIntensitySign(id: string) {
  const sign = await prisma.intensitySign.findUniqueOrThrow({ where: { id }, select: { _count: { select: { marks: true } } } });
  if (sign._count.marks > 0) throw new Error(`Marked on ${sign._count.marks} ${sign._count.marks === 1 ? "photo" : "photos"}.`);
  await prisma.intensitySign.delete({ where: { id } });
  await recomputeSphereValues();
}

/**
 * The sessions still holding an extra retired into a sign (2026-11-30) — the
 * work list "place on photos": each person and session, which extra, which sign
 */
export async function getSignsToPlace() {
  const rows = await prisma.contributionExtra.findMany({
    where: { extra: { placeAsSignId: { not: null } } },
    select: {
      extra: { select: { name: true, placeAsSign: { select: { name: true } } } },
      contribution: {
        select: {
          id: true,
          person: { select: { id: true, icgId: true, aliases: { where: { isCommon: true }, take: 1, select: { name: true } } } },
          session: { select: { id: true, name: true, date: true, datePrecision: true } },
        },
      },
    },
    orderBy: [{ contribution: { session: { date: { sort: "desc", nulls: "last" } } } }],
  });
  return rows.map((r) => ({
    contributionId: r.contribution.id,
    person: `${r.contribution.person.aliases[0]?.name ?? r.contribution.person.icgId} (${r.contribution.person.icgId})`,
    personId: r.contribution.person.id,
    sessionId: r.contribution.session.id,
    sessionName: r.contribution.session.name,
    date: r.contribution.session.date,
    datePrecision: r.contribution.session.datePrecision,
    extra: r.extra.name,
    sign: r.extra.placeAsSign?.name ?? "",
  }));
}

/** What a Connections role is worth between two women in an act they do together (2026-12-03) — an extra of the Relation group, or none */
export async function setRelationshipRoleIntensityExtra(roleId: string, extraId: string | null) {
  if (extraId) {
    const extra = await prisma.intensityExtra.findUnique({ where: { id: extraId }, select: { group: { select: { name: true } } } });
    if (extra?.group?.name !== "Relation") throw new Error("A relation is worth an extra of the Relation group.");
  }
  await prisma.relationshipRole.update({ where: { id: roleId }, data: { intensityExtraId: extraId } });
  await recomputeSphereValues();
}
