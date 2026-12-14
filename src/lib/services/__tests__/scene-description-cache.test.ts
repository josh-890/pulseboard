import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { markDescriptionsStale, previewRederive, writeDescriptionCaches } from "@/lib/services/scene-description-service";

// The scene description's cache (S2b, 2026-12-14) against the dev catalogue: a description's acts are written as
// PhotoAct rows (descriptionId) — they replace hand-made acts on the photo, carry aroused / mood / focus / public for
// the value, and get their values; the Szene's "sits" sentences come onto the photo; a stale description previews.
const RUN = `sdc${Date.now().toString(36)}`;
const ids: Record<string, string> = {};
const site = async (name: string) => (await prisma.intensitySite.findUniqueOrThrow({ where: { name } })).id;
const action = async (name: string) => (await prisma.intensityAction.findUniqueOrThrow({ where: { name } })).id;

beforeAll(async () => {
  ids.anna = (await prisma.person.create({ data: { icgId: `${RUN}-ANNA`.toUpperCase(), sexAtBirth: "female" } })).id;
  ids.session = (await prisma.session.create({ data: { name: `${RUN} session` } })).id;
  ids.w1 = (await prisma.sessionContribution.create({ data: { sessionId: ids.session, personId: ids.anna, roleDefinitionId: "crd_model" } })).id;
  ids.photo = (await prisma.mediaItem.create({ data: { sessionId: ids.session, mediaType: "PHOTO", filename: `${RUN}-1.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1 } })).id;
  await prisma.sessionMan.create({ data: { sessionId: ids.session, position: 1 } });
  // a hand-made act on the photo — the description replaces it
  const show = await prisma.intensityStrand.findFirstOrThrow({ where: { name: "Showing herself" }, include: { steps: true } });
  ids.handAct = (await prisma.photoAct.create({ data: { sessionId: ids.session, mediaItemId: ids.photo, strandId: show.id, stepId: show.steps[0]!.id, participants: { create: [{ contributionId: ids.w1, role: "SELF" }] } } })).id;
  ids.mood = (await prisma.intensityMood.findFirstOrThrow({ where: { name: "experimenting" } })).id;
  const scene = await prisma.sessionScene.create({ data: { sessionId: ids.session, number: 1 } });
  // the Szene: clamps on her nipples sit
  await prisma.photoDescription.create({
    data: { sessionId: ids.session, sceneId: scene.id, sentences: { create: [{ toContributionId: ids.w1, toSiteId: await site("Nipples"), actionId: await action("clamp"), sits: true }] } },
  });
  ids.description = (await prisma.photoDescription.create({
    data: {
      sessionId: ids.session, mediaItemId: ids.photo, focusContributionId: ids.w1, focusSiteId: await site("Pussy"),
      persons: { create: [{ contributionId: ids.w1, aroused: true, moodId: ids.mood }] },
      sentences: { create: [{ fromManPosition: 1, fromSiteId: await site("Hand"), size: "2 fingers", toContributionId: ids.w1, toSiteId: await site("Pussy"), actionId: await action("insert") }] },
    },
  })).id;
});

afterAll(async () => {
  await prisma.photoAct.deleteMany({ where: { sessionId: ids.session } });
  await prisma.sessionScene.deleteMany({ where: { sessionId: ids.session } });
  await prisma.photoDescription.deleteMany({ where: { sessionId: ids.session } });
  await prisma.mediaItem.deleteMany({ where: { filename: { startsWith: RUN } } });
  await prisma.sessionContribution.deleteMany({ where: { personId: ids.anna } });
  await prisma.session.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.person.deleteMany({ where: { id: ids.anna } });
});

describe("the description cache", () => {
  it("writes the derived acts, replacing the hand-made one, with their values", async () => {
    const r = await writeDescriptionCaches([ids.description!]);
    expect(r.written).toBe(2);
    expect(await prisma.photoAct.findUnique({ where: { id: ids.handAct } })).toBeNull();
    const acts = await prisma.photoAct.findMany({
      where: { descriptionId: ids.description },
      select: { strand: { select: { name: true } }, step: { select: { code: true } }, focusSiteId: true, men: { select: { position: true } }, contacts: { select: { objectId: true } },
        participants: { select: { role: true, aroused: true, moodId: true, value: true } } },
      orderBy: { strand: { sortOrder: "asc" } },
    });
    expect(acts.map((a) => [a.strand.name, a.step?.code, a.participants[0]!.role])).toEqual([["Openings", "O1", "RECEIVES"], ["On the body", "A1", "RECEIVES"]]);
    const openings = acts[0]!;
    expect(openings.men).toEqual([{ position: 1 }]);
    expect(openings.focusSiteId).not.toBeNull();
    expect(openings.contacts[0]!.objectId).not.toBeNull(); // 2 fingers → the BODY object, its load at the opening
    expect(openings.participants[0]).toMatchObject({ aroused: true, moodId: ids.mood });
    expect(openings.participants[0]!.value).toBeGreaterThan(0);
  });

  it("a stale description previews nothing when it derives the same", async () => {
    await markDescriptionsStale();
    expect(await previewRederive([ids.description!])).toEqual([]);
  });
});
