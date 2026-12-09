import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { createPhotoAct, PhotoActError } from "@/lib/services/photo-act-service";
import { getSphereValues } from "@/lib/services/photo-act-value-service";
import { objectLoad, OBJECT_SCALE_KEY, parseObjectScale } from "@/lib/intensity-objects";

// The contact model, slice 2 (2026-12-09): a strand that reads contacts — a penetration of its own on the DEV
// database (the seeded sites, actions and the Penis object), fixtures removed afterwards.
const RUN = `pac${Date.now().toString(36)}`;
const ids: Record<string, string> = {};

beforeAll(async () => {
  ids.strand = (await prisma.intensityStrand.create({ data: { sphere: "SEXUAL", name: `${RUN} pen`, kind: "OPENINGS", sortOrder: 999, usesContacts: true } })).id;
  ids.step = (await prisma.intensityStep.create({ data: { strandId: ids.strand, code: "Pe", name: `${RUN} Pe`, sortOrder: 0, valueReceives: 5.5, valueGives: 4.5 } })).id;
  ids.ada = (await prisma.person.create({ data: { icgId: `${RUN}-ADA`.toUpperCase(), sexAtBirth: "female" } })).id;
  ids.bel = (await prisma.person.create({ data: { icgId: `${RUN}-BEL`.toUpperCase(), sexAtBirth: "female" } })).id;
  ids.session = (await prisma.session.create({ data: { name: `${RUN} s`, menOnCamera: 2 } })).id;
  ids.cAda = (await prisma.sessionContribution.create({ data: { sessionId: ids.session, personId: ids.ada, roleDefinitionId: "crd_model" } })).id;
  ids.cBel = (await prisma.sessionContribution.create({ data: { sessionId: ids.session, personId: ids.bel, roleDefinitionId: "crd_model" } })).id;
});

afterAll(async () => {
  await prisma.photoAct.deleteMany({ where: { sessionId: ids.session } });
  await prisma.intensityStrand.deleteMany({ where: { id: ids.strand } });
  await prisma.sessionContribution.deleteMany({ where: { sessionId: ids.session } });
  await prisma.session.deleteMany({ where: { id: ids.session } });
  await prisma.person.deleteMany({ where: { id: { in: [ids.ada!, ids.bel!] } } });
});

const valueOf = async (actId: string, c: string) =>
  (await getSphereValues([ids.session!])).get(ids.session!)!.find((r) => r.contributionId === c)!.acts.find((a) => a.photoActId === actId)!;

describe("contacts on a strand that reads them", () => {
  it("a DP in sentences keeps today's value: 5.5 + anus 1.5 + two openings (or several) 1 = 8", async () => {
    const penis = await prisma.intensityObject.findUnique({ where: { name: "Penis" }, select: { id: true } });
    if (!penis) return; // a catalogue without the seeded objects
    const act = await createPhotoAct({
      sessionId: ids.session!, mediaItemId: null, strandId: ids.strand!, stepId: null, men: [1, 2], optionIds: [],
      participants: [{ contributionId: ids.cAda!, role: "RECEIVES" }],
      contacts: [
        { actor: { manPosition: 1 }, target: { contributionId: ids.cAda! }, siteId: "ist_pussy", actionId: "iac_insert", objectId: penis.id },
        { actor: { manPosition: 2 }, target: { contributionId: ids.cAda! }, siteId: "ist_anus", actionId: "iac_insert", objectId: penis.id },
      ],
    });
    expect(act.contacts).toHaveLength(2);
    const v = await valueOf(act.id, ids.cAda!);
    expect(v.value).toBe(8);
    expect(v.parts.some((p) => p.startsWith("2 openings at once"))).toBe(true);
  });

  it("a strap-on in sentences: she receives the load, the woman with it gives 4.5 + 0.5", async () => {
    const strapOn = await prisma.intensityObject.findFirst({ where: { name: "Strap-on dildo" }, select: { id: true, diameterCm: true, form: true, texture: true, weird: true } });
    if (!strapOn) return;
    // its anal load from the catalogue as it is (Ø, form, texture → BI class)
    const scale = parseObjectScale((await prisma.setting.findUnique({ where: { key: OBJECT_SCALE_KEY } }))?.value);
    const load = objectLoad(strapOn, "ANUS", scale).points;
    const act = await createPhotoAct({
      sessionId: ids.session!, mediaItemId: null, strandId: ids.strand!, stepId: null, men: [], optionIds: [],
      participants: [{ contributionId: ids.cAda!, role: "RECEIVES" }, { contributionId: ids.cBel!, role: "GIVES" }],
      contacts: [{ actor: { contributionId: ids.cBel! }, target: { contributionId: ids.cAda! }, siteId: "ist_anus", actionId: "iac_insert", objectId: strapOn.id, extraOptionIds: ["iag_insert_depth_deep"] }],
    });
    expect((await valueOf(act.id, ids.cAda!)).value).toBe(5.5 + 1 + load + 0.5); // anus, the strap-on's load, deep
    expect((await valueOf(act.id, ids.cBel!)).value).toBe(4.5 + 0.5); // the giver's anus points
  });

  it("refuses what the concept model does not allow", async () => {
    const base = { sessionId: ids.session!, mediaItemId: null, strandId: ids.strand!, stepId: null, men: [1], optionIds: [], participants: [{ contributionId: ids.cAda!, role: "RECEIVES" as const }] };
    // a man's site on her
    await expect(createPhotoAct({ ...base, contacts: [{ actor: { manPosition: 1 }, target: { contributionId: ids.cAda! }, siteId: "ist_penis", actionId: "iac_touch" }] })).rejects.toThrow(/man's site/);
    // an action the site does not take
    await expect(createPhotoAct({ ...base, contacts: [{ actor: { manPosition: 1 }, target: { contributionId: ids.cAda! }, siteId: "ist_nipples", actionId: "iac_insert" }] })).rejects.toThrow(/not possible/);
    // a man not in the act
    await expect(createPhotoAct({ ...base, contacts: [{ actor: { manPosition: 2 }, target: { contributionId: ids.cAda! }, siteId: "ist_pussy", actionId: "iac_insert" }] })).rejects.toThrow(/M2/);
    // no partner in pussy or anus
    await expect(createPhotoAct({ ...base, contacts: [{ actor: { manPosition: 1 }, target: { contributionId: ids.cAda! }, siteId: "ist_clitoris", actionId: "iac_touch" }] })).rejects.toThrow(PhotoActError);
  });
});
