import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { getSpheresCatalog, type SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { createPhotoAct, deletePhotoAct, listPhotoActs, updatePhotoAct, PhotoActError } from "@/lib/services/photo-act-service";
import { rolesOpen, severalPoints, stepValueFor } from "@/lib/intensity-spheres";

// Intensity spheres, S1 (ADR-0036 round 6): the seeded catalogue equals the decided tables, and a rated act is one
// transaction on a photo, checked against the strand's role schema. Runs against the DEV database with own fixtures.
const RUN = `isp${Date.now().toString(36)}`;
const ids: Record<string, string> = {};
let cat: SpheresCatalog;

const strand = (name: string) => cat.strands.find((s) => s.name === name)!;
const step = (strandName: string, code: string) => strand(strandName).steps.find((s) => s.code === code)!;
const option = (strandName: string, mod: string, opt: string) => strand(strandName).modifiers.find((m) => m.name === mod)!.options.find((o) => o.name === opt)!;

beforeAll(async () => {
  cat = await getSpheresCatalog();
  for (const key of ["ada", "bel"]) {
    ids[key] = (await prisma.person.create({ data: { icgId: `${RUN}-${key}`.toUpperCase(), sexAtBirth: "female" } })).id;
  }
  ids.session = (await prisma.session.create({ data: { name: `${RUN} session`, menOnCamera: 2 } })).id;
  ids.cAda = (await prisma.sessionContribution.create({ data: { sessionId: ids.session!, personId: ids.ada!, roleDefinitionId: "crd_model" } })).id;
  ids.cBel = (await prisma.sessionContribution.create({ data: { sessionId: ids.session!, personId: ids.bel!, roleDefinitionId: "crd_model" } })).id;
  ids.photo = (await prisma.mediaItem.create({
    data: { sessionId: ids.session!, mediaType: "PHOTO", filename: `${RUN}.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1 },
  })).id;
});

afterAll(async () => {
  await prisma.photoAct.deleteMany({ where: { sessionId: ids.session } });
  await prisma.mediaItem.deleteMany({ where: { filename: { startsWith: RUN } } });
  await prisma.sessionContribution.deleteMany({ where: { sessionId: ids.session } });
  await prisma.session.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.person.deleteMany({ where: { icgId: { startsWith: RUN.toUpperCase() } } });
});

describe("the seeded catalogue", () => {
  it("has the decided step table", () => {
    const v = (s: string, c: string) => { const t = step(s, c); return [t.valueSelf, t.valueReceives, t.valueGives, t.manBonus]; };
    expect(cat.strands.map((s) => s.name)).toEqual(["Showing herself", "Openings", "On the body", "Body function", "Stimulation", "Oral", "Penetration", "Finish", "Physical", "Control", "Psychological"]);
    expect(strand("Showing herself").steps.map((s) => s.name)).toEqual(["Dressed", "Partial", "Nude", "Showing", "Presenting", "Revealing", "Open", "Wide open", "Gaping"]);
    expect(v("Showing herself", "D5")).toEqual([2.5, 3.5, 3, 0.5]);
    expect(v("Showing herself", "D9")).toEqual([6, 6, 5, 0]);
    expect(v("Openings", "O2")).toEqual([6, 6, 5.5, 0]);
    expect(v("On the body", "A2")).toEqual([4, 5, 4, 0.5]);
    expect(v("Body function", "K5")).toEqual([7.5, 7.5, 6, 0]);
    expect(v("Stimulation", "St4")).toEqual([3.5, 5, 5, 0]);
    expect(v("Stimulation", "St2")).toEqual([null, 3, 3, 0.5]);
    expect(v("Oral", "Or")).toEqual([null, 5, 5.5, 0]);
    expect(v("Finish", "F5")).toEqual([null, 7, null, 0]);
    expect(v("Physical", "B2")).toEqual([8.5, 8.5, null, 0]);
    expect(step("Showing herself", "D6").boundary).toEqual({ value: 3, title: "Hands at the region" });
  });

  it("has the decided modifiers, matrices and presets", () => {
    expect(option("Showing herself", "Region", "Anus")).toMatchObject({ points: 0.5, pointsGiver: 0.5 }); // graded 2026-12-07
    expect(option("Oral", "Target", "Anus")).toMatchObject({ points: 0.5, pointsGiverMan: 1 });
    expect(option("Stimulation", "Region", "Nipples")).toMatchObject({ points: -0.5, pointsGiver: 0 });
    expect(option("Body function", "From", "Anus")).toMatchObject({ points: 1.5, pointsReceiver: 0 });
    const throat = strand("Openings").modifiers.find((m) => m.name === "Throat")!;
    expect(throat.conditions).toEqual([{ kind: "option", modifierId: strand("Openings").modifiers.find((m) => m.name === "Region")!.id, optionIds: [option("Openings", "Region", "Mouth").id] }]);
    expect(strand("Openings").objectPicker).toBe(true); // the means is an object (2026-12-07)
    expect(strand("Stimulation").modifiers.find((m) => m.name === "Climax")!.perPerson).toBe(true);
    expect(strand("Showing herself").matrix![3]).toEqual([-0.5, 0, 0.5, 1, 1.5, 1.5, 2]);
    expect(strand("Oral").matrix![3]).toEqual([-0.5, 0, 0.5, 0.5, 1, 1, 1]);
    expect(strand("Physical").matrix).toBeNull();
    expect(cat.fillings.map((f) => [f.name, f.loadPoints])).toEqual([["Toy", 0.5], ["Large toy", 1], ["Huge toy", 2], ["1–2 fingers", 0.5], ["3+ fingers", 1], ["Fist", 2]]);
    expect(cat.presets.length).toBeGreaterThanOrEqual(34);
    expect(cat.presets.find((p) => p.name === "Spitroast")).toMatchObject({ payload: { fills: [["PUSSY", 0], ["MOUTH", 1]], roles: ["RECEIVES"] }, limits: { minMen: 2, exactWomen: 1 } });
  });

  it("loads the contact model's catalogue (2026-12-09)", () => {
    const k = cat.contacts;
    expect(k.sites.find((x) => x.name === "Anus")).toMatchObject({ opening: "ANUS", owner: "WOMAN" });
    const insert = k.actions.find((a) => a.name === "insert")!;
    expect(insert.fills).toBe(true);
    expect(k.siteActions.find((x) => x.siteId === k.sites.find((s) => s.name === "Anus")!.id && x.actionId === insert.id)).toMatchObject({ points: 1, pointsGiver: 0.5 });
    expect(insert.extraGroups.map((g) => g.name)).toEqual(expect.arrayContaining(["Depth", "Depth · mouth", "Pace", "Condom"]));
    expect(k.bonus.sameOpeningPartner).toBe(2);
  });

  it("the pure rules", () => {
    expect([1, 2, 3, 4, 5, 8].map(severalPoints)).toEqual([0, 1, 1.5, 1.5, 2, 2]);
    expect(stepValueFor(step("Oral", "Or"), "BOTH")).toBe(5.5);
    expect(rolesOpen(step("Stimulation", "St2"), 0)).toEqual([]); // kissing needs others
    expect(rolesOpen(step("Showing herself", "D7"), 1, { selfWithOthers: true })).toEqual(["SELF", "RECEIVES", "GIVES", "BOTH"]);
  });
});

describe("a photo act", () => {
  it("records a two-woman cunnilingus as one act with two roles", async () => {
    const act = await createPhotoAct({
      sessionId: ids.session!, mediaItemId: ids.photo!, strandId: strand("Oral").id, stepId: step("Oral", "Or").id,
      participants: [{ contributionId: ids.cAda!, role: "RECEIVES" }, { contributionId: ids.cBel!, role: "GIVES" }],
      men: [], optionIds: [option("Oral", "Target", "Genital").id], exposure: 2, details: 5,
    });
    expect(act.participants.map((p) => p.role).sort()).toEqual(["GIVES", "RECEIVES"]);
    expect((await listPhotoActs({ mediaItemId: ids.photo! })).map((a) => a.id)).toContain(act.id);
  });

  it("records a DP with one man per opening, and an update replaces the parts", async () => {
    const pen = strand("Penetration");
    const dp = await createPhotoAct({
      sessionId: ids.session!, mediaItemId: ids.photo!, strandId: pen.id, stepId: null,
      participants: [{ contributionId: ids.cAda!, role: "RECEIVES" }], men: [1, 2], optionIds: [],
      fills: [{ opening: "PUSSY", manPosition: 1 }, { opening: "ANUS", manPosition: 2 }],
    });
    expect(dp.fills).toHaveLength(2);
    const toy = cat.fillings.find((f) => f.name === "Toy")!;
    const upd = await updatePhotoAct(dp.id, {
      sessionId: ids.session!, mediaItemId: ids.photo!, strandId: pen.id, stepId: null,
      participants: [{ contributionId: ids.cAda!, role: "RECEIVES" }], men: [1], optionIds: [option("Penetration", "Condom", "Condom").id],
      fills: [{ opening: "PUSSY", manPosition: 1 }, { opening: "ANUS", fillingId: toy.id }],
    });
    expect(upd.men.map((m) => m.position)).toEqual([1]);
    expect(upd.fills.map((f) => f.fillingId ?? `M${f.manPosition}`).sort()).toEqual(["M1", toy.id].sort());
    expect(upd.options).toHaveLength(1);
  });

  it("refuses what the role schema does not allow", async () => {
    const base = { sessionId: ids.session!, mediaItemId: ids.photo!, men: [] as number[], optionIds: [] as string[] };
    // a penetration needs a man
    await expect(createPhotoAct({ ...base, strandId: strand("Penetration").id, stepId: null, participants: [{ contributionId: ids.cAda!, role: "RECEIVES" }] })).rejects.toThrow(PhotoActError);
    // herself is not a role of Oral
    await expect(createPhotoAct({ ...base, strandId: strand("Oral").id, stepId: step("Oral", "Or").id, participants: [{ contributionId: ids.cAda!, role: "SELF" }, { contributionId: ids.cBel!, role: "GIVES" }] })).rejects.toThrow(/self/);
    // Throat needs the mouth
    await expect(createPhotoAct({ ...base, men: [1], strandId: strand("Openings").id, stepId: step("Openings", "O1").id, participants: [{ contributionId: ids.cAda!, role: "RECEIVES" }], optionIds: [option("Openings", "Throat", "Throat").id] })).rejects.toThrow(/Throat/);
    // more men than on camera
    await expect(createPhotoAct({ ...base, men: [3], strandId: strand("Finish").id, stepId: step("Finish", "F2").id, participants: [{ contributionId: ids.cAda!, role: "RECEIVES" }] })).rejects.toThrow(/2 men/);
  });

  it("goes with its photo", async () => {
    const extra = (await prisma.mediaItem.create({
      data: { sessionId: ids.session!, mediaType: "PHOTO", filename: `${RUN}-b.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1 },
    })).id;
    const act = await createPhotoAct({
      sessionId: ids.session!, mediaItemId: extra, strandId: strand("Showing herself").id, stepId: step("Showing herself", "D4").id,
      participants: [{ contributionId: ids.cAda!, role: "SELF" }], men: [], optionIds: [option("Showing herself", "Region", "Anus").id],
    });
    await prisma.mediaItem.delete({ where: { id: extra } });
    expect(await prisma.photoAct.findUnique({ where: { id: act.id } })).toBeNull();
    const solo = await createPhotoAct({
      sessionId: ids.session!, mediaItemId: null, strandId: strand("Showing herself").id, stepId: step("Showing herself", "D3").id,
      participants: [{ contributionId: ids.cAda!, role: "SELF" }], men: [], optionIds: [],
    });
    await deletePhotoAct(solo.id);
    expect(await prisma.photoActParticipant.count({ where: { photoActId: solo.id } })).toBe(0);
  });

  it("stores Exposure × Details always: left open, the strand's default valid now (2026-12-08)", async () => {
    const show = strand("Showing herself");
    const act = await createPhotoAct({
      sessionId: ids.session!, mediaItemId: null, strandId: show.id, stepId: step("Showing herself", "D4").id,
      participants: [{ contributionId: ids.cAda!, role: "SELF" }], men: [], optionIds: [],
    });
    expect([act.exposure, act.details]).toEqual([show.matrixDefault.exposure, show.matrixDefault.details]);
    const chosen = await updatePhotoAct(act.id, {
      sessionId: ids.session!, mediaItemId: null, strandId: show.id, stepId: step("Showing herself", "D4").id,
      participants: [{ contributionId: ids.cAda!, role: "SELF" }], men: [], optionIds: [], exposure: 3, details: null,
    });
    expect([chosen.exposure, chosen.details]).toEqual([3, show.matrixDefault.details]);
    await deletePhotoAct(act.id);
  });

  it("a strap-on: one woman receives, the woman with it gives — Penetration · Gives (2026-12-08)", async () => {
    const { getSphereValues } = await import("@/lib/services/photo-act-value-service");
    const pen = strand("Penetration");
    const strapOn = await prisma.intensityObject.findFirst({ where: { name: "Strap-on dildo" }, select: { id: true } });
    if (!strapOn || pen.steps[0]?.valueGives == null) return; // the catalogue without objects or a giver value
    const base = { sessionId: ids.session!, mediaItemId: null, strandId: pen.id, stepId: null, men: [] as number[], optionIds: [] as string[] };
    // a giver without a strap-on, two receivers: refused
    await expect(createPhotoAct({ ...base, participants: [{ contributionId: ids.cAda!, role: "RECEIVES" }, { contributionId: ids.cBel!, role: "GIVES" }], fills: [] })).rejects.toThrow(PhotoActError);
    const act = await createPhotoAct({
      ...base,
      participants: [{ contributionId: ids.cAda!, role: "RECEIVES" }, { contributionId: ids.cBel!, role: "GIVES" }],
      fills: [{ opening: "PUSSY", contributionId: ids.cBel!, objectId: strapOn.id }],
    });
    const rows = (await getSphereValues([ids.session!])).get(ids.session!)!;
    const valueOf = (c: string) => rows.find((r) => r.contributionId === c)!.acts.find((a) => a.photoActId === act.id)!.value;
    expect(valueOf(ids.cBel!)).toBe(pen.steps[0]!.valueGives); // the giver: her value, no loads
    expect(valueOf(ids.cAda!)).toBeGreaterThanOrEqual(pen.steps[0]!.valueReceives!); // the receiver: base + the strap-on's load
    await deletePhotoAct(act.id);
  });

  it("the card holds the pair too: a new card starts on the default, a pair left alone follows a new strand", async () => {
    const { sampleState, toStrand } = await import("@/components/intensity/rating-card/rating-card-model");
    const show = strand("Showing herself"), open = strand("Openings");
    const s = sampleState(cat, { women: 1, men: 0 }, show.id);
    expect([s.exposure, s.details]).toEqual([show.matrixDefault.exposure, show.matrixDefault.details]);
    const moved = toStrand(cat, s, open.id);
    expect([moved.exposure, moved.details]).toEqual([null, null]); // normalise fills Openings' own default
    const kept = toStrand(cat, { ...s, exposure: (show.matrixDefault.exposure + 1) % 4 }, open.id);
    expect(kept.exposure).toBe((show.matrixDefault.exposure + 1) % 4);
  });
});
