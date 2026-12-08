import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { getSpheresCatalog, type SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { createPhotoAct } from "@/lib/services/photo-act-service";
import { getPersonSpherePeak, getSetSphereValues, getSphereValues, recomputeSphereValues } from "@/lib/services/photo-act-value-service";
import { findTagMatchIds, resolveTagFilterParam } from "@/lib/services/tag-filter-service";
import { setContributionExtras, setSignOnPhotos } from "@/lib/services/intensity-service";
import { getIntensityMax } from "@/lib/services/intensity-catalog-service";

// Values of photo acts (ADR-0036 round 6, S2) through the service: session value = the highest act, a set counts
// only its photos (plus photo-less acts), the peak, signs on the photo, extras (own, sphere-off) and the men's relation.
const RUN = `pav${Date.now().toString(36)}`;
const ids: Record<string, string> = {};
let cat: SpheresCatalog;
const strand = (n: string) => cat.strands.find((s) => s.name === n)!;
const step = (n: string, c: string) => strand(n).steps.find((s) => s.code === c)!.id;
const opt = (n: string, m: string, o: string) => strand(n).modifiers.find((x) => x.name === m)!.options.find((x) => x.name === o)!.id;
const photo = async (key: string) => (ids[key] = (await prisma.mediaItem.create({
  data: { sessionId: ids.session!, mediaType: "PHOTO", filename: `${RUN}-${key}.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1 },
})).id);

beforeAll(async () => {
  cat = await getSpheresCatalog();
  ids.ada = (await prisma.person.create({ data: { icgId: `${RUN}-ADA`.toUpperCase(), sexAtBirth: "female" } })).id;
  ids.session = (await prisma.session.create({ data: { name: `${RUN} s`, menOnCamera: 1 } })).id;
  ids.c = (await prisma.sessionContribution.create({ data: { sessionId: ids.session!, personId: ids.ada!, roleDefinitionId: "crd_model" } })).id;
  ids.set = (await prisma.set.create({ data: { title: `${RUN} set`, type: "photo" } })).id;
  await prisma.setSession.create({ data: { setId: ids.set!, sessionId: ids.session!, isPrimary: true } });
  await photo("p1"); await photo("p2");
  await prisma.setMediaItem.create({ data: { setId: ids.set!, mediaItemId: ids.p1! } }); // p2 is not in the set
  ids.extra = (await prisma.intensityExtra.create({ data: { name: `${RUN} public`, points: 2 } })).id;
  await prisma.intensityExtraSphereOff.create({ data: { extraId: ids.extra!, sphere: "ABUSE" } });
  ids.anon = (await prisma.intensityExtra.create({ data: { name: `${RUN} anonymous`, points: 0.5 } })).id;
  await prisma.sessionMan.create({ data: { sessionId: ids.session!, position: 1, relationExtraId: ids.anon! } });
});

afterAll(async () => {
  await prisma.photoAct.deleteMany({ where: { sessionId: ids.session } });
  await prisma.sessionMan.deleteMany({ where: { sessionId: ids.session } });
  await prisma.contributionExtra.deleteMany({ where: { contributionId: ids.c } });
  await prisma.setMediaItem.deleteMany({ where: { setId: ids.set } });
  await prisma.setSession.deleteMany({ where: { setId: ids.set } });
  await prisma.set.deleteMany({ where: { id: ids.set } });
  await prisma.mediaItem.deleteMany({ where: { filename: { startsWith: RUN } } });
  await prisma.sessionContribution.deleteMany({ where: { sessionId: ids.session } });
  await prisma.session.deleteMany({ where: { id: ids.session } });
  await prisma.intensityExtra.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.person.deleteMany({ where: { id: ids.ada } });
});

describe("photo act values", () => {
  it("adds up a session, a set and a peak", async () => {
    // p1: Showing with the anus (2.5 — the anus graded, 2026-12-07); p2 (not in the set): a blowjob with M1, anonymous +0.5 → 6
    await createPhotoAct({ sessionId: ids.session!, mediaItemId: ids.p1!, strandId: strand("Showing herself").id, stepId: step("Showing herself", "D4"),
      participants: [{ contributionId: ids.c!, role: "SELF" }], men: [], optionIds: [opt("Showing herself", "Region", "Anus")] });
    await createPhotoAct({ sessionId: ids.session!, mediaItemId: ids.p2!, strandId: strand("Oral").id, stepId: step("Oral", "Or"),
      participants: [{ contributionId: ids.c!, role: "GIVES" }], men: [1], optionIds: [opt("Oral", "Target", "Genital")] });
    const rows = (await getSphereValues([ids.session!])).get(ids.session!)!;
    expect(rows[0]!.acts.map((a) => a.value).sort()).toEqual([2.5, 6]);
    expect(rows[0]!.sessionValue).toBe(6);
    expect(await getSetSphereValues(ids.set!)).toEqual([{ personId: ids.ada, value: 2.5 }]); // only the set's photo
    expect(await getPersonSpherePeak(ids.ada!)).toEqual({ value: 6, sessionId: ids.session });
  });

  it("adds signs and her extras, except where an extra is off; Max sets Max", async () => {
    const arousal = await prisma.intensitySign.findFirst({ where: { name: "Signs of Arousal" }, select: { id: true, points: true } });
    if (arousal) await prisma.contributionMediaSign.create({ data: { contributionId: ids.c!, mediaItemId: ids.p1!, signId: arousal.id } });
    await prisma.contributionExtra.create({ data: { contributionId: ids.c!, extraId: ids.extra! } }); // public +2, off in Abuse
    let rows = (await getSphereValues([ids.session!])).get(ids.session!)!;
    const showing = rows[0]!.acts.find((a) => a.mediaItemId === ids.p1)!;
    expect(showing.value).toBe(2.5 + 2 + (arousal?.points ?? 0));
    // an abuse treatment on its own: the extra does not count there
    await createPhotoAct({ sessionId: ids.session!, mediaItemId: null, strandId: strand("Psychological").id, stepId: step("Psychological", "P1"),
      participants: [{ contributionId: ids.c!, role: "SELF" }], men: [], optionIds: [] });
    rows = (await getSphereValues([ids.session!])).get(ids.session!)!;
    expect(rows[0]!.acts.find((a) => a.mediaItemId === null)!.value).toBe(9);
    const max = await prisma.intensityExtra.findFirst({ where: { isMax: true }, select: { id: true } });
    if (max) {
      await prisma.contributionExtra.create({ data: { contributionId: ids.c!, extraId: max.id } });
      expect((await getSphereValues([ids.session!])).get(ids.session!)![0]!.sessionValue).toBe(await getIntensityMax());
    }
    if (arousal) await prisma.contributionMediaSign.deleteMany({ where: { contributionId: ids.c!, signId: arousal.id } });
  });

  it("caches her value per act and the filters read it (S5)", async () => {
    await prisma.contributionExtra.deleteMany({ where: { contributionId: ids.c } });
    await recomputeSphereValues([ids.session!]);
    const cached = async () => (await prisma.photoActParticipant.findMany({ where: { contributionId: ids.c }, select: { value: true } })).map((r) => r.value).sort((a, b) => a! - b!);
    expect(await cached()).toEqual([2.5, 6, 9]);
    // her extras change → the session is written again
    await setContributionExtras(ids.c!, [ids.extra!]);
    expect(await cached()).toEqual([4.5, 8, 9]); // +2, not in Abuse
    await setContributionExtras(ids.c!, []);
    // the filter in the spheres model: the set counts only its photo (and photo-less acts), a sphere narrows
    const match = async (text: string, entity: "SET" | "SESSION", within: string) => {
      const f = (await resolveTagFilterParam(text, entity))!;
      for (const p of f.resolved.predicates ?? []) if (p.kind === "intensity") Object.assign(p, { spheres: true, scenarioIds: null, sphere: text.startsWith("display") ? "DISPLAY" : null });
      return findTagMatchIds(entity, f.resolved, [within]);
    };
    expect(await match("intensity>=9", "SET", ids.set!)).toEqual([ids.set]); // the photo-less abuse act counts
    expect(await match("intensity>=9.5", "SET", ids.set!)).toEqual([]);
    expect(await match("intensity>=6", "SESSION", ids.session!)).toEqual([ids.session]);
  });

  it("places a sign where she has only a photo act, and the value follows", async () => {
    const sign = await prisma.intensitySign.create({ data: { name: `${RUN} tied`, points: 1 } });
    await setSignOnPhotos([ids.ada!], sign.id, [ids.p1!], true);
    expect(await prisma.contributionMediaSign.count({ where: { contributionId: ids.c!, mediaItemId: ids.p1!, signId: sign.id } })).toBe(1);
    const v = await prisma.photoActParticipant.findFirst({ where: { contributionId: ids.c, photoAct: { mediaItemId: ids.p1 } }, select: { value: true } });
    expect(v?.value).toBe(3.5);
    await setSignOnPhotos([ids.ada!], sign.id, [ids.p1!], false);
    await prisma.intensitySign.delete({ where: { id: sign.id } });
  });
});
