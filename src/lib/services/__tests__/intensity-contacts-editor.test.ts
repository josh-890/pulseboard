import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { parsePresetPayload } from "@/lib/intensity-spheres";
import { createPreset, createStrand } from "@/lib/services/intensity-spheres-editor-service";
import {
  createAction, createExtraGroup, createExtraOption, createSite, deleteAction, deleteExtraOption, deleteSite, removeSiteAction, setSiteAction,
  updateAction, updateExtraGroup, updateExtraOption, updateSite,
} from "@/lib/services/intensity-contacts-editor-service";

// The contact model's catalogue editor (slice 4, 2026-12-09): own site, action and preset, so the real catalogue is
// untouched. Renames are carried into the presets' sentences; what a preset uses is not deleted.
const RUN = `cte${Date.now().toString(36)}`;
let site = "", action = "", group = "", option = "", strandId = "";

beforeAll(async () => {
  site = (await createSite({ name: `${RUN} site`, owner: "WOMAN" })).id;
  action = (await createAction(`${RUN} act`)).id;
  await setSiteAction(action, site, { points: 0.5, pointsGiver: null });
  group = (await createExtraGroup(action, `${RUN} grp`)).id;
  option = (await createExtraOption(group, "strong")).id;
  strandId = (await createStrand({ sphere: "USE", name: `${RUN} strand`, kind: "STEPS" })).id;
  await createPreset({
    name: `${RUN} preset`, aliases: [], strandId, stepId: null,
    payload: { options: [], roles: [], fills: [], mouthDeep: false, contacts: [["W1", "W1", `${RUN} site`, `${RUN} act`, null, [`${RUN} grp:strong`]]] },
    limits: { minMen: null, minWomen: null, exactWomen: null, minOthers: null, maxOthers: null },
  });
});
afterAll(async () => {
  await prisma.intensityPreset.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.intensityStrand.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.intensityAction.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.intensitySite.deleteMany({ where: { name: { startsWith: RUN } } });
});

const sentence = async () => parsePresetPayload((await prisma.intensityPreset.findFirstOrThrow({ where: { name: `${RUN} preset` } })).payload).contacts![0]!;

describe("contacts editor", () => {
  it("a new extra group starts with one option; points are stored", async () => {
    const g = await prisma.intensityActionExtraGroup.findUniqueOrThrow({ where: { id: group }, include: { options: true } });
    expect(g.options.map((o) => o.name)).toEqual(["yes", "strong"]);
    await updateExtraOption(option, { points: 1, pointsGiver: 0.5 });
    expect(await prisma.intensityActionExtraOption.findUniqueOrThrow({ where: { id: option } })).toMatchObject({ points: 1, pointsGiver: 0.5 });
  });

  it("carries renames of site, action, extra and option into the presets", async () => {
    await updateSite(site, { name: `${RUN} site2` });
    await updateAction(action, { name: `${RUN} act2` });
    await updateExtraGroup(group, { name: `${RUN} grp2` });
    await updateExtraOption(option, { name: "very strong" });
    expect(await sentence()).toEqual(["W1", "W1", `${RUN} site2`, `${RUN} act2`, null, [`${RUN} grp2:very strong`]]);
  });

  it("refuses to delete what a preset uses", async () => {
    await expect(deleteSite(site)).rejects.toThrow(/preset/);
    await expect(deleteAction(action)).rejects.toThrow(/preset/);
    await expect(removeSiteAction(action, site)).rejects.toThrow(/preset/);
    await expect(deleteExtraOption(option)).rejects.toThrow(/preset/);
  });

  it("an extra limited to a site loses it when the site leaves the action", async () => {
    const other = (await createSite({ name: `${RUN} other`, owner: "WOMAN" })).id;
    await setSiteAction(action, other, { points: 0, pointsGiver: null });
    await updateExtraGroup(group, { siteIds: [site, other] });
    await removeSiteAction(action, other);
    expect((await prisma.intensityActionExtraGroup.findUniqueOrThrow({ where: { id: group } })).siteIds).toEqual([site]);
    await deleteSite(other);
  });

  it("an instrument in use by a preset cannot be removed", async () => {
    await updateAction(action, { instruments: ["fingers", "tongue"] });
    await prisma.intensityPreset.updateMany({ where: { name: `${RUN} preset` }, data: { payload: { options: [], roles: [], fills: [], mouthDeep: false, contacts: [["W1", "W1", `${RUN} site2`, `${RUN} act2`, "tongue", []]] } } });
    await expect(updateAction(action, { instruments: ["fingers"] })).rejects.toThrow(/tongue/);
  });
});
