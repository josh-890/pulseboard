import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { getSpheresCatalog, type SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { createPhotoAct } from "@/lib/services/photo-act-service";
import { getPersonSphereIntensity } from "@/lib/services/person-sphere-intensity-service";

// A person's intensity in the spheres model (S5b): the spheres as scenarios, each act description at its value as an
// act with its photos, firsts per description in dated sessions, sphere peaks, and the profile (steps reached per
// strand, the combinations of a Penetration).
const RUN = `psi${Date.now().toString(36)}`;
const ids: Record<string, string> = {};
let cat: SpheresCatalog;
const strand = (n: string) => cat.strands.find((s) => s.name === n)!;
const step = (n: string, c: string) => strand(n).steps.find((s) => s.code === c)!.id;
const photo = async (key: string, session: string) => (ids[key] = (await prisma.mediaItem.create({
  data: { sessionId: ids[session]!, mediaType: "PHOTO", filename: `${RUN}-${key}.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1 },
})).id);

beforeAll(async () => {
  cat = await getSpheresCatalog();
  ids.ada = (await prisma.person.create({ data: { icgId: `${RUN}-ADA`.toUpperCase(), sexAtBirth: "female" } })).id;
  ids.s1 = (await prisma.session.create({ data: { name: `${RUN} early`, date: new Date("2020-01-01"), datePrecision: "DAY", menOnCamera: 2 } })).id;
  ids.s2 = (await prisma.session.create({ data: { name: `${RUN} late`, date: new Date("2021-01-01"), datePrecision: "DAY", menOnCamera: 2 } })).id;
  ids.c1 = (await prisma.sessionContribution.create({ data: { sessionId: ids.s1!, personId: ids.ada!, roleDefinitionId: "crd_model" } })).id;
  ids.c2 = (await prisma.sessionContribution.create({ data: { sessionId: ids.s2!, personId: ids.ada!, roleDefinitionId: "crd_model" } })).id;
  await photo("a", "s1"); await photo("b", "s2"); await photo("c", "s2");
  const showing = (c: string, m: string, s: string) => createPhotoAct({ sessionId: ids[s]!, mediaItemId: ids[m]!, strandId: strand("Showing herself").id, stepId: step("Showing herself", "D4"),
    participants: [{ contributionId: ids[c]!, role: "SELF" }], men: [], optionIds: [] });
  await showing("c1", "a", "s1");
  await showing("c2", "b", "s2");
  const dp = cat.presets.find((p) => p.name === "DP")!;
  await createPhotoAct({ sessionId: ids.s2!, mediaItemId: ids.c!, strandId: dp.strandId, stepId: null,
    participants: [{ contributionId: ids.c2!, role: "RECEIVES" }], men: [1, 2], optionIds: [],
    fills: [{ opening: "PUSSY", manPosition: 1, fillingId: null }, { opening: "ANUS", manPosition: 2, fillingId: null }] });
});

afterAll(async () => {
  await prisma.photoAct.deleteMany({ where: { sessionId: { in: [ids.s1!, ids.s2!] } } });
  await prisma.mediaItem.deleteMany({ where: { filename: { startsWith: RUN } } });
  await prisma.sessionContribution.deleteMany({ where: { personId: ids.ada } });
  await prisma.session.deleteMany({ where: { id: { in: [ids.s1!, ids.s2!] } } });
  await prisma.person.deleteMany({ where: { id: ids.ada } });
});

describe("a person's intensity in the spheres model", () => {
  it("builds sessions, firsts, sphere peaks, acts with photos and the profile", async () => {
    const r = await getPersonSphereIntensity(ids.ada!);
    expect(r.summary.sessions.map((s) => [s.sessionName, s.value])).toEqual([[`${RUN} early`, 2], [`${RUN} late`, 8]]);
    // Showing is new in the early session only; the DP is new in the late one
    expect(r.summary.sessions[0]!.firsts).toEqual(["Display · Showing herself · Showing|2"]);
    expect(r.summary.sessions[1]!.firsts).toEqual(["Sexual · DP|8"]);
    expect(r.summary.peak).toEqual({ value: 8, sessionId: ids.s2 });
    expect(r.summary.scenarioPeaks.DISPLAY?.value).toBe(2);
    expect(r.summary.scenarioPeaks.SEXUAL?.value).toBe(8);
    expect(r.scenarios.find((s) => s.id === "SEXUAL")!.acts).toEqual([{ id: "Sexual · DP|8", name: "Sexual · DP", description: null, level: 8 }]);
    expect(r.evidence["Display · Showing herself · Showing|2"]!.map((p) => p.id).sort()).toEqual([ids.a, ids.b].sort());
    const display = r.profile.find((p) => p.sphere === "DISPLAY")!;
    expect(display.peak).toBe(2);
    const d4 = display.strands.find((s) => s.name === "Showing herself")!.steps.find((s) => s.code === "D4")!;
    expect([d4.count, d4.best]).toEqual([2, 2]);
    const pen = r.profile.find((p) => p.sphere === "SEXUAL")!.strands.find((s) => s.name === "Penetration")!;
    expect(pen.combos.map((c) => [c.label, c.best, c.photoIds])).toEqual([["DP", 8, [ids.c]]]);
    expect(r.profile.find((p) => p.sphere === "ABUSE")!.peak).toBeNull();
  });
});
