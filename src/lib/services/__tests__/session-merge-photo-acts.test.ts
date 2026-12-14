import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { mergeSessionsRecord } from "@/lib/services/session-service";

// A session merge keeps the spheres model's photo acts and men on camera (fix 2026-12-14): before, they hung on the
// absorbed session and went with its delete.
const RUN = `smp${Date.now().toString(36)}`;
const ids: Record<string, string> = {};

async function person(key: string) {
  ids[key] = (await prisma.person.create({ data: { icgId: `${RUN}-${key}`.toUpperCase(), sexAtBirth: "female" } })).id;
}

beforeAll(async () => {
  await person("anna");
  await person("bea");
  ids.a = (await prisma.session.create({ data: { name: `${RUN} a` } })).id;
  ids.b = (await prisma.session.create({ data: { name: `${RUN} b` } })).id;
  ids.annaA = (await prisma.sessionContribution.create({ data: { sessionId: ids.a, personId: ids.anna!, roleDefinitionId: "crd_model" } })).id;
  ids.annaB = (await prisma.sessionContribution.create({ data: { sessionId: ids.b, personId: ids.anna!, roleDefinitionId: "crd_model" } })).id;
  ids.beaB = (await prisma.sessionContribution.create({ data: { sessionId: ids.b, personId: ids.bea!, roleDefinitionId: "crd_model" } })).id;
  await prisma.sessionMan.create({ data: { sessionId: ids.a, position: 1 } });
  await prisma.sessionMan.create({ data: { sessionId: ids.b, position: 1, note: "the blond one" } });
  await prisma.sessionMan.create({ data: { sessionId: ids.b, position: 2, note: "the tall one" } });
  const strand = await prisma.intensityStrand.findFirstOrThrow({ select: { id: true } });
  const site = await prisma.intensitySite.findFirstOrThrow({ select: { id: true } });
  const action = await prisma.intensityAction.findFirstOrThrow({ select: { id: true } });
  ids.act = (await prisma.photoAct.create({
    data: {
      sessionId: ids.b, strandId: strand.id,
      participants: { create: [{ contributionId: ids.annaB!, role: "RECEIVES" }, { contributionId: ids.beaB!, role: "GIVES" }] },
      men: { create: [{ position: 2 }] },
      contacts: { create: [{ actorContributionId: ids.beaB, targetContributionId: ids.annaB, siteId: site.id, actionId: action.id }] },
    },
  })).id;
});

afterAll(async () => {
  await prisma.photoAct.deleteMany({ where: { sessionId: { in: [ids.a!, ids.b!] } } });
  await prisma.sessionContribution.deleteMany({ where: { personId: { in: [ids.anna!, ids.bea!] } } });
  await prisma.session.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.person.deleteMany({ where: { id: { in: [ids.anna!, ids.bea!] } } });
});

describe("session merge with photo acts", () => {
  it("moves the act, re-points its people to the surviving contributions, keeps the men", async () => {
    await mergeSessionsRecord(ids.a!, ids.b!);
    const act = await prisma.photoAct.findUniqueOrThrow({
      where: { id: ids.act },
      select: { sessionId: true, participants: { select: { contributionId: true, role: true } }, men: { select: { position: true } }, contacts: { select: { actorContributionId: true, targetContributionId: true } } },
    });
    expect(act.sessionId).toBe(ids.a);
    // anna was in both: merged into A's; bea only in B: her contribution moved as it is
    expect(act.participants.map((p) => [p.contributionId, p.role]).sort()).toEqual([[ids.annaA, "RECEIVES"], [ids.beaB, "GIVES"]].sort());
    expect(act.contacts).toEqual([{ actorContributionId: ids.beaB, targetContributionId: ids.annaA }]);
    expect(act.men).toEqual([{ position: 2 }]);
    const men = await prisma.sessionMan.findMany({ where: { sessionId: ids.a }, orderBy: { position: "asc" }, select: { position: true, note: true } });
    // M1 is the same man (his note fills the gap); M2 came over
    expect(men).toEqual([{ position: 1, note: "the blond one" }, { position: 2, note: "the tall one" }]);
  });
});
