import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import {
  getSessionIntensity,
  setContributionActExtras,
  setContributionActNote,
  setContributionAct,
  setContributionExtras,
} from "@/lib/services/intensity-service";
import { mergeSessionsRecord } from "@/lib/services/session-service";

// Intensity on sessions (ADR-0036, slice 2): extras per person per session, acts
// ticked, an act's own extras stored as departures, and a session merge that
// keeps all of it.
const RUN = `isv${Date.now().toString(36)}`;
const ids: Record<string, string> = {};

async function person(key: string, sex: string) {
  ids[key] = (await prisma.person.create({ data: { icgId: `${RUN}-${key}`.toUpperCase(), sexAtBirth: sex } })).id;
  await prisma.personAlias.create({ data: { personId: ids[key]!, name: `${RUN} ${key}`, isCommon: true } });
}

async function contribution(session: string, who: string, role = "crd_model") {
  return (await prisma.sessionContribution.create({ data: { sessionId: ids[session]!, personId: ids[who]!, roleDefinitionId: role } })).id;
}

beforeAll(async () => {
  await person("anna", "female");
  await person("bea", "female");
  await person("carl", "male");
  ids.s1 = (await prisma.session.create({ data: { name: `${RUN} one` } })).id;
  ids.s2 = (await prisma.session.create({ data: { name: `${RUN} two` } })).id;
  ids.scenario = (await prisma.intensityScenario.create({ data: { name: `${RUN} scenario`, sortOrder: 99 } })).id;
  ids.act1 = (await prisma.intensityAct.create({ data: { scenarioId: ids.scenario!, name: "one", level: 3 } })).id;
  ids.act2 = (await prisma.intensityAct.create({ data: { scenarioId: ids.scenario!, name: "two", level: 5 } })).id;
  ids.group = (await prisma.intensityExtraGroup.create({ data: { name: `${RUN} where` } })).id;
  ids.semi = (await prisma.intensityExtra.create({ data: { name: `${RUN} semi`, points: 1, groupId: ids.group } })).id;
  ids.pub = (await prisma.intensityExtra.create({ data: { name: `${RUN} public`, points: 2, groupId: ids.group } })).id;
  ids.first = (await prisma.intensityExtra.create({ data: { name: `${RUN} first`, points: 1 } })).id;
});

afterAll(async () => {
  const persons = [ids.anna, ids.bea, ids.carl, ids.dora, ids.erin, ids.fay, ids.gina, ids.hana, ids.ines, ids.jana, ids.kim, ids.lea, ids.mia].filter(Boolean) as string[];
  await prisma.sessionContribution.deleteMany({ where: { personId: { in: persons } } });
  await prisma.mediaItem.deleteMany({ where: { filename: { startsWith: RUN } } });
  await prisma.session.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.personAlias.deleteMany({ where: { personId: { in: persons } } });
  await prisma.person.deleteMany({ where: { id: { in: persons } } });
  await prisma.intensityExtra.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.intensityExtraGroup.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.intensityScenario.deleteMany({ where: { name: { startsWith: RUN } } });
});

describe("a session's intensity", () => {
  it("suggests scenarios from the on-camera cast only", async () => {
    ids.c1 = await contribution("s1", "anna");
    ids.cPhoto = await contribution("s1", "carl", "crd_photographer");
    let rows = await getSessionIntensity(ids.s1!);
    expect(rows.map((r) => r.person.name)).toEqual([`${RUN} anna`]); // the photographer is behind the camera
    expect(rows[0]!.suggestedScenarioIds).toEqual(["dsit-solo"]);

    await contribution("s1", "bea");
    rows = await getSessionIntensity(ids.s1!);
    expect(rows.map((r) => r.suggestedScenarioIds)).toEqual([["dsit-gg"], ["dsit-gg"]]);
  });

  it("allows one extra per group", async () => {
    await expect(setContributionExtras(ids.c1!, [ids.semi!, ids.pub!])).rejects.toThrow(/one extra per group/);
    await setContributionExtras(ids.c1!, [ids.semi!, ids.first!]);
    const [row] = await getSessionIntensity(ids.s1!);
    expect(row!.extraIds.sort()).toEqual([ids.semi, ids.first].sort());
  });

  it("stores an act's extras as departures from the session's", async () => {
    await setContributionAct(ids.c1!, ids.act1!, true);
    const actId = (await prisma.contributionAct.findFirstOrThrow({ where: { contributionId: ids.c1 } })).id;
    // This act: public instead of semi, without first time
    await setContributionActExtras(actId, [ids.pub!]);
    const overrides = await prisma.contributionActExtra.findMany({ where: { contributionActId: actId }, orderBy: { mode: "asc" } });
    expect(overrides.map((o) => [o.mode, o.extraId])).toEqual(
      expect.arrayContaining([["ADD", ids.pub], ["DROP", ids.semi], ["DROP", ids.first]]),
    );
    // Back to the session's extras: no departures
    await setContributionActExtras(actId, [ids.semi!, ids.first!]);
    expect(await prisma.contributionActExtra.count({ where: { contributionActId: actId } })).toBe(0);
  });
});

describe("session merge", () => {
  it("re-points a contribution the surviving session lacks, with its acts and extras", async () => {
    const c = await contribution("s2", "carl");
    await setContributionExtras(c, [ids.pub!]);
    await setContributionAct(c, ids.act2!, true);
    ids.s3 = (await prisma.session.create({ data: { name: `${RUN} three` } })).id;
    await mergeSessionsRecord(ids.s3!, ids.s2!);
    const moved = await prisma.sessionContribution.findUniqueOrThrow({
      where: { id: c },
      select: { sessionId: true, intensityActs: { select: { actId: true } }, intensityExtras: { select: { extraId: true } } },
    });
    expect(moved).toEqual({ sessionId: ids.s3, intensityActs: [{ actId: ids.act2 }], intensityExtras: [{ extraId: ids.pub }] });
  });

  it("merges into the same person and role: missing acts come over, the target's group choice stays", async () => {
    const target = await contribution("s3", "anna");
    await setContributionExtras(target, [ids.semi!]);
    await setContributionAct(target, ids.act1!, true);
    const s4 = (await prisma.session.create({ data: { name: `${RUN} four` } })).id;
    ids.s4 = s4;
    const source = (await prisma.sessionContribution.create({ data: { sessionId: s4, personId: ids.anna!, roleDefinitionId: "crd_model" } })).id;
    await setContributionExtras(source, [ids.pub!, ids.first!]);
    await setContributionAct(source, ids.act1!, true);
    await setContributionAct(source, ids.act2!, true);
    const sourceAct1 = await prisma.contributionAct.findFirstOrThrow({ where: { contributionId: source, actId: ids.act1 } });
    await setContributionActNote(sourceAct1.id, "  first time on a beach  ");

    await mergeSessionsRecord(ids.s3!, s4);
    const merged = await prisma.sessionContribution.findUniqueOrThrow({
      where: { id: target },
      select: { intensityActs: { select: { actId: true } }, intensityExtras: { select: { extraId: true } } },
    });
    expect(merged.intensityActs.map((a) => a.actId).sort()).toEqual([ids.act1, ids.act2].sort());
    expect(merged.intensityExtras.map((e) => e.extraId).sort()).toEqual([ids.semi, ids.first].sort());
    // The surviving act had no note: the merged-in one's comes along, trimmed
    const kept = await prisma.contributionAct.findFirstOrThrow({ where: { contributionId: target, actId: ids.act1 } });
    expect(kept.notes).toBe("first time on a beach");
  });
});

describe("several people, undo", () => {
  it("ticks for several, restores an act with its note and departures", async () => {
    const { setContributionsAct, setContributionsExtras, restoreContributionActs, getContributionsSessionId } =
      await import("@/lib/services/intensity-service");
    const s5 = (await prisma.session.create({ data: { name: `${RUN} five` } })).id;
    const x = (await prisma.sessionContribution.create({ data: { sessionId: s5, personId: ids.anna!, roleDefinitionId: "crd_model" } })).id;
    const y = (await prisma.sessionContribution.create({ data: { sessionId: s5, personId: ids.bea!, roleDefinitionId: "crd_model" } })).id;
    expect(await getContributionsSessionId([x, y])).toBe(s5);
    await expect(getContributionsSessionId([x, ids.c1!])).rejects.toThrow(/share one session/);

    await setContributionsAct([x, y], ids.act1!, true);
    await setContributionsAct([x, y], ids.act1!, true); // twice is harmless
    expect(await prisma.contributionAct.count({ where: { contributionId: { in: [x, y] } } })).toBe(2);
    await setContributionsExtras([{ contributionId: x, extraIds: [ids.pub!] }, { contributionId: y, extraIds: [ids.semi!] }]);

    await setContributionsAct([x], ids.act1!, false);
    await restoreContributionActs([{ contributionId: x, actId: ids.act1!, notes: "back", overrides: [{ extraId: ids.first!, mode: "ADD" }] }]);
    const back = await prisma.contributionAct.findFirstOrThrow({ where: { contributionId: x, actId: ids.act1 }, include: { extras: true } });
    expect(back.notes).toBe("back");
    expect(back.extras.map((e) => [e.mode, e.extraId])).toEqual([["ADD", ids.first]]);
  });
});

describe("photos as evidence (slice 3b)", () => {
  const photo = async (session: string, n: string) =>
    (
      await prisma.mediaItem.create({
        data: { sessionId: session, mediaType: "PHOTO", filename: `${RUN}-${n}.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1 },
      })
    ).id;

  it("links photos of the act's session only; unticking takes them along, undo brings them back; a merge keeps them", async () => {
    const { setActsEvidence, setContributionsAct, restoreContributionActs, getContributionActsSessionId } = await import(
      "@/lib/services/intensity-service"
    );
    const s6 = (await prisma.session.create({ data: { name: `${RUN} six` } })).id;
    const s7 = (await prisma.session.create({ data: { name: `${RUN} seven` } })).id;
    const c = (await prisma.sessionContribution.create({ data: { sessionId: s6, personId: ids.anna!, roleDefinitionId: "crd_model" } })).id;
    const [p1, p2, elsewhere] = [await photo(s6, "p1"), await photo(s6, "p2"), await photo(s7, "x")];
    await setContributionsAct([c], ids.act1!, true);
    const ca = (await prisma.contributionAct.findFirstOrThrow({ where: { contributionId: c } })).id;
    expect(await getContributionActsSessionId([ca])).toBe(s6);

    await setActsEvidence([ca], [p1, p2, elsewhere], true);
    await setActsEvidence([ca], [p1], true); // twice is harmless
    let rows = await getSessionIntensity(s6);
    expect(rows[0]!.acts[0]!.mediaIds.sort()).toEqual([p1, p2].sort()); // the other session's photo is not evidence here

    await setActsEvidence([ca], [p1], false);
    rows = await getSessionIntensity(s6);
    expect(rows[0]!.acts[0]!.mediaIds).toEqual([p2]);

    await setContributionsAct([c], ids.act1!, false);
    expect(await prisma.contributionActMedia.count({ where: { mediaItemId: p2 } })).toBe(0);
    await restoreContributionActs([{ contributionId: c, actId: ids.act1!, notes: null, overrides: [], mediaIds: [p2] }]);
    rows = await getSessionIntensity(s6);
    expect(rows[0]!.acts[0]!.mediaIds).toEqual([p2]);

    // Merge into a session where Anna ticked the same act: the photo joins the act that stays
    const target = (await prisma.sessionContribution.create({ data: { sessionId: s7, personId: ids.anna!, roleDefinitionId: "crd_model" } })).id;
    await setContributionsAct([target], ids.act1!, true);
    await mergeSessionsRecord(s7, s6);
    const kept = await prisma.contributionAct.findFirstOrThrow({ where: { contributionId: target, actId: ids.act1 }, include: { media: true } });
    expect(kept.media.map((m) => m.mediaItemId)).toEqual([p2]);

    // A deleted photo is evidence no more
    await prisma.mediaItem.delete({ where: { id: p2 } });
    expect(await prisma.contributionActMedia.count({ where: { contributionActId: kept.id } })).toBe(0);
  });
});

describe("intensity in the query (slice 4)", () => {
  it("compares a session's, a set's, a person's peak and an image's act value — overall and within a scenario", async () => {
    const { resolveTagFilterParam, findTagMatchIds } = await import("@/lib/services/tag-filter-service");
    const { setContributionsAct, setActsEvidence, getPersonIntensity } = await import("@/lib/services/intensity-service");
    const max = await prisma.intensityExtra.findFirst({ where: { isMax: true } });
    if (!max) throw new Error("the catalog has no Max extra");
    await person("dora", "female");
    const s8 = (await prisma.session.create({ data: { name: `${RUN} eight`, date: new Date("2020-01-01"), datePrecision: "DAY" } })).id;
    const s9 = (await prisma.session.create({ data: { name: `${RUN} nine`, date: new Date("2020-02-01"), datePrecision: "DAY" } })).id;
    const c8 = (await prisma.sessionContribution.create({ data: { sessionId: s8, personId: ids.dora!, roleDefinitionId: "crd_model" } })).id;
    const c9 = (await prisma.sessionContribution.create({ data: { sessionId: s9, personId: ids.dora!, roleDefinitionId: "crd_model" } })).id;
    // s8: semi + first time; act one goes public instead and drops first time → 3 + 2 = 5; act two inherits → 5 + 1 + 1 = 7
    await setContributionExtras(c8, [ids.semi!, ids.first!]);
    await setContributionsAct([c8], ids.act1!, true);
    await setContributionsAct([c8], ids.act2!, true);
    const one = (await prisma.contributionAct.findFirstOrThrow({ where: { contributionId: c8, actId: ids.act1 } })).id;
    await setContributionActExtras(one, [ids.pub!]);
    // s9: Max, nothing ticked → 10 overall, nothing within a scenario
    await setContributionExtras(c9, [max.id]);
    const photo = (
      await prisma.mediaItem.create({
        data: { sessionId: s8, mediaType: "PHOTO", filename: `${RUN}-q.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1 },
      })
    ).id;
    await setActsEvidence([one], [photo], true);
    const set = (await prisma.set.create({ data: { type: "photo", title: `${RUN} set` } })).id;
    await prisma.setSession.create({ data: { setId: set, sessionId: s8 } });

    const match = async (entity: "SESSION" | "SET" | "PERSON" | "MEDIA_ITEM", text: string, within: string[]) => {
      const filter = await resolveTagFilterParam(text, entity);
      if (!filter) throw new Error("empty filter");
      expect(filter.problems).toEqual([]);
      return (await findTagMatchIds(entity, filter.resolved, within)).sort();
    };
    const sc = `intensity:"${RUN} scenario`;
    try {
      expect(await match("SESSION", "intensity>=7", [s8, s9])).toEqual([s8, s9].sort());
      expect(await match("SESSION", "intensity>7", [s8, s9])).toEqual([s9]);
      expect(await match("SESSION", "intensity:7", [s8, s9])).toEqual([s8]);
      expect(await match("SESSION", `${sc}>=7"`, [s8, s9])).toEqual([s8]);
      expect(await match("SESSION", `${sc}>7"`, [s8, s9])).toEqual([]);
      expect(await match("SET", "intensity>=7", [set])).toEqual([set]);
      expect(await match("SET", "intensity>7", [set])).toEqual([]);
      expect(await match("MEDIA_ITEM", "intensity=5", [photo])).toEqual([photo]);
      expect(await match("MEDIA_ITEM", "intensity>=6", [photo])).toEqual([]);
      expect(await match("PERSON", "intensity>=10", [ids.dora!])).toEqual([ids.dora]);
      expect(await match("PERSON", `${sc}=7"`, [ids.dora!])).toEqual([ids.dora]);
      expect(await match("PERSON", "intensity<10", [ids.dora!])).toEqual([]); // the peak, not any session

      // The SQL agrees with the person's tab
      const summary = await getPersonIntensity(ids.dora!);
      expect(summary.peak?.value).toBe(10);
      expect(summary.scenarioPeaks[ids.scenario!]?.value).toBe(7);

      const bad = await resolveTagFilterParam("intensity:Nope-Nothing>=3 intensity>=x", "SESSION");
      expect(bad!.problems).toEqual(["No scenario “Nope-Nothing”", "Cannot read “intensity>=x”"]);
    } finally {
      await prisma.setSession.deleteMany({ where: { setId: set } });
      await prisma.set.delete({ where: { id: set } });
    }
  });
});

describe("negative points in the query (2026-10-23)", () => {
  it("take off in SQL as in the app, and never below 0", async () => {
    const { resolveTagFilterParam, findTagMatchIds } = await import("@/lib/services/tag-filter-service");
    const { setContributionsAct } = await import("@/lib/services/intensity-service");
    const calm = (await prisma.intensityExtra.create({ data: { name: `${RUN} familiar`, points: -1 } })).id;
    const deep = (await prisma.intensityExtra.create({ data: { name: `${RUN} very familiar`, points: -5 } })).id;
    const s = (await prisma.session.create({ data: { name: `${RUN} calm` } })).id;
    const t = (await prisma.session.create({ data: { name: `${RUN} deep` } })).id;
    const ca = (await prisma.sessionContribution.create({ data: { sessionId: s, personId: ids.anna!, roleDefinitionId: "crd_model" } })).id;
    const cb = (await prisma.sessionContribution.create({ data: { sessionId: t, personId: ids.anna!, roleDefinitionId: "crd_model" } })).id;
    await setContributionExtras(ca, [calm]); // act two (5) − 1 = 4
    await setContributionsAct([ca], ids.act2!, true);
    await setContributionExtras(cb, [deep]); // act one (3) − 5 → 0
    await setContributionsAct([cb], ids.act1!, true);
    const match = async (text: string) => {
      const filter = (await resolveTagFilterParam(text, "SESSION"))!;
      return (await findTagMatchIds("SESSION", filter.resolved, [s, t])).sort();
    };
    expect(await match("intensity:4")).toEqual([s]);
    expect(await match("intensity>=4.5")).toEqual([]);
    expect(await match("intensity:0")).toEqual([t]);
    expect(await match("intensity<0")).toEqual([]);
    const rows = await getSessionIntensity(t);
    expect(rows[0]!.acts).toHaveLength(1);
  });
});

describe("extras for some scenarios only (2026-10-23)", () => {
  it("an extra turned off for the act's scenario does not count — in SQL, on the person, in the panel", async () => {
    const { resolveTagFilterParam, findTagMatchIds } = await import("@/lib/services/tag-filter-service");
    const { setContributionsAct, getPersonIntensity } = await import("@/lib/services/intensity-service");
    const { setIntensityGroupScenariosOff, setIntensityExtraScenariosOff, getIntensityCatalog } = await import(
      "@/lib/services/intensity-catalog-service"
    );
    const { personView } = await import("@/components/sessions/intensity/panel-state");
    await person("erin", "female");
    const s = (await prisma.session.create({ data: { name: `${RUN} scoped`, date: new Date("2021-01-01"), datePrecision: "DAY" } })).id;
    const c = (await prisma.sessionContribution.create({ data: { sessionId: s, personId: ids.erin!, roleDefinitionId: "crd_model" } })).id;
    await setContributionExtras(c, [ids.semi!, ids.first!]); // act two 5 + semi 1 + first 1 = 7
    await setContributionsAct([c], ids.act2!, true);
    const match = async (text: string) => {
      const filter = (await resolveTagFilterParam(text, "SESSION"))!;
      return (await findTagMatchIds("SESSION", filter.resolved, [s])).sort();
    };
    const panel = async () => {
      const cat = await getIntensityCatalog();
      const sc = cat.scenarios.find((x) => x.id === ids.scenario)!;
      const acts = new Map(sc.acts.map((a) => [a.id, { level: a.level, name: a.name, scenarioId: sc.id, scenario: sc.name }]));
      const view = personView(
        { extraIds: [ids.semi!, ids.first!], acts: [{ id: "x", actId: ids.act2!, notes: null, overrides: [], mediaIds: [] }] },
        { scenarios: [], groups: cat.groups, extras: cat.extras, max: cat.max },
        acts,
      );
      return view.ticked.get(ids.act2!)!;
    };
    try {
      expect(await match("intensity:7")).toEqual([s]);
      expect((await panel()).value).toBe(7);

      await setIntensityGroupScenariosOff(ids.group!, [ids.scenario!]); // the group's extras (semi) not here
      expect(await match("intensity:6")).toEqual([s]);
      expect((await panel()).value).toBe(6);
      expect((await panel()).explain).toContain(`(${RUN} semi — not in ${RUN} scenario)`);

      await setIntensityExtraScenariosOff(ids.first!, [ids.scenario!]); // and the free one
      expect(await match("intensity:5")).toEqual([s]);
      expect((await panel()).value).toBe(5);
      const p = await getPersonIntensity(ids.erin!);
      expect(p.peak?.value).toBe(5);

      await expect(setIntensityExtraScenariosOff(ids.semi!, [ids.scenario!])).rejects.toThrow("set it on the group");
    } finally {
      await setIntensityGroupScenariosOff(ids.group!, []);
      await setIntensityExtraScenariosOff(ids.first!, []);
    }
    expect(await match("intensity:7")).toEqual([s]);
  });
});

describe("intensity on sets (2026-10-24)", () => {
  it("a set shows the acts on its photos and those with no photo — in its view, the SQL filter and the card peaks (derived 2026-12-02)", async () => {
    const { resolveTagFilterParam, findTagMatchIds } = await import("@/lib/services/tag-filter-service");
    const { setContributionsAct, getSetIntensity, setActsEvidence } = await import("@/lib/services/intensity-service");
    const { setIntensityPeaks } = await import("@/lib/services/tag-predicates");
    await person("fay", "female");
    const s = (await prisma.session.create({ data: { name: `${RUN} split` } })).id;
    const c = (await prisma.sessionContribution.create({ data: { sessionId: s, personId: ids.fay!, roleDefinitionId: "crd_model" } })).id;
    await setContributionsAct([c], ids.act1!, true); // 3
    await setContributionsAct([c], ids.act2!, true); // 5
    const two = (await prisma.contributionAct.findFirstOrThrow({ where: { contributionId: c, actId: ids.act2 } })).id;
    // Two releases of the one session; the explicit photo is only in the second
    const photo = (
      await prisma.mediaItem.create({
        data: { sessionId: s, mediaType: "PHOTO", filename: `${RUN}-split.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1 },
      })
    ).id;
    await setActsEvidence([two], [photo], true);
    const tame = (await prisma.set.create({ data: { type: "photo", title: `${RUN} tame` } })).id;
    const full = (await prisma.set.create({ data: { type: "photo", title: `${RUN} full` } })).id;
    await prisma.setSession.createMany({ data: [{ setId: tame, sessionId: s }, { setId: full, sessionId: s }] });
    await prisma.setMediaItem.create({ data: { setId: full, mediaItemId: photo } });
    const match = async (text: string) => {
      const filter = (await resolveTagFilterParam(text, "SET"))!;
      return (await findTagMatchIds("SET", filter.resolved, [tame, full])).sort();
    };
    try {
      const view = await getSetIntensity(tame);
      expect(view.sessions).toHaveLength(1);
      expect(view.sessions[0]!.shared).toBe(true);
      // Act two's only photo is in the other release: not in this one; act one has no photo — in both
      expect(view.notInSet).toEqual([two]);
      expect((await getSetIntensity(full)).notInSet).toEqual([]);
      expect(await match("intensity:5")).toEqual([full]);
      expect(await match("intensity:3")).toEqual([tame]);
      const peaks = await setIntensityPeaks([tame, full], 10);
      expect(peaks.get(tame)).toBe(3);
      expect(peaks.get(full)).toBe(5);

      // Linked to a photo of the first release too: in both
      const second = (
        await prisma.mediaItem.create({
          data: { sessionId: s, mediaType: "PHOTO", filename: `${RUN}-split2.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1 },
        })
      ).id;
      await prisma.setMediaItem.create({ data: { setId: tame, mediaItemId: second } });
      await setActsEvidence([two], [second], true);
      expect((await setIntensityPeaks([tame], 10)).get(tame)).toBe(5);
      expect((await getSetIntensity(tame)).notInSet).toEqual([]);
    } finally {
      await prisma.setMediaItem.deleteMany({ where: { setId: { in: [tame, full] } } });
      await prisma.setSession.deleteMany({ where: { setId: { in: [tame, full] } } });
      await prisma.set.deleteMany({ where: { id: { in: [tame, full] } } });
    }
  });
});

describe("the men's relation (2026-12-03)", () => {
  it("counts where a man takes part — the named men, else all; the same in SQL, the panel and the person", async () => {
    const { tickValuesSql } = await import("@/lib/services/tag-predicates");
    const { personView, initialPanelState } = await import("@/components/sessions/intensity/panel-state");
    const { getIntensityMax } = await import("@/lib/services/intensity-catalog-service");
    const { getPersonIntensity } = await import("@/lib/services/intensity-service");
    await person("gina", "female");
    const s = (await prisma.session.create({ data: { name: `${RUN} men`, menOnCamera: 2 } })).id;
    const c = (await prisma.sessionContribution.create({ data: { sessionId: s, personId: ids.gina!, roleDefinitionId: "crd_model" } })).id;
    const act = (await prisma.intensityAct.create({ data: { scenarioId: ids.scenario!, name: "with him", level: 5 } })).id;
    const with_ = (await prisma.intensityActletGroup.create({ data: { actId: act, name: "With", isPartner: true } })).id;
    const man = (await prisma.intensityActlet.create({ data: { actId: act, name: "Man", points: 0, groupId: with_ } })).id;
    const rel = (await prisma.intensityExtraGroup.create({ data: { name: `${RUN} rel` } })).id;
    const partner = (await prisma.intensityExtra.create({ data: { name: `${RUN} life partner`, points: -0.5, groupId: rel } })).id;
    const anon = (await prisma.intensityExtra.create({ data: { name: `${RUN} anonymous`, points: 0.5, groupId: rel } })).id;
    await prisma.sessionMan.createMany({ data: [{ sessionId: s, position: 1, relationExtraId: partner }, { sessionId: s, position: 2, relationExtraId: anon }] });
    const photo = (
      await prisma.mediaItem.create({ data: { sessionId: s, mediaType: "PHOTO", filename: `${RUN}-men.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1 } })
    ).id;
    const ca = (await prisma.contributionAct.create({ data: { contributionId: c, actId: act } })).id;
    await prisma.contributionActMedia.create({ data: { contributionActId: ca, mediaItemId: photo } });
    const max = await getIntensityMax();
    const sql = async () => (await prisma.$queryRaw<{ contributionActId: string; value: number }[]>(tickValuesSql(max))).find((r) => r.contributionActId === ca)!.value;
    const panel = async () => {
      const rows = await getSessionIntensity(s);
      const cat = await (await import("@/lib/services/intensity-catalog-service")).getIntensityCatalog();
      const { sessionIntensityCatalog } = await import("@/components/sessions/intensity/catalog-view");
      const view = sessionIntensityCatalog(cat)!;
      const acts = new Map(view.scenarios.flatMap((sc) => sc.acts.map((a) => [a.id, { level: a.level, name: a.name, scenarioId: sc.id, scenario: sc.name }] as const)));
      return personView(initialPanelState(rows)[c]!, view, acts).ticked.get(act)!.value;
    };
    try {
      // Not marked with a man, nobody named: no relation
      expect(await sql()).toBe(5);
      // Marked Man, nobody named: all men — the most points (anonymous +0.5)
      await prisma.contributionActMediaActlet.create({ data: { contributionActId: ca, mediaItemId: photo, actletId: man } });
      expect(await sql()).toBe(5.5);
      expect(await panel()).toBe(5.5);
      // M1 named: her life partner −0.5
      await prisma.contributionActMedia.update({ where: { contributionActId_mediaItemId: { contributionActId: ca, mediaItemId: photo } }, data: { men: [1] } });
      expect(await sql()).toBe(4.5);
      expect(await panel()).toBe(4.5);
      expect((await getPersonIntensity(ids.gina!)).peak?.value).toBe(4.5);
    } finally {
      await prisma.contributionAct.deleteMany({ where: { contributionId: c } });
      await prisma.intensityAct.delete({ where: { id: act } });
      await prisma.intensityExtra.deleteMany({ where: { groupId: rel } });
      await prisma.intensityExtraGroup.delete({ where: { id: rel } });
    }
  });
});

describe("the women's relation from the Connections (2026-12-03)", () => {
  it("counts only in an act they do together — the same act on the same photo; in SQL, the panel and the person", async () => {
    const { tickValuesSql } = await import("@/lib/services/tag-predicates");
    const { personView, initialPanelState } = await import("@/components/sessions/intensity/panel-state");
    const { getIntensityMax, getIntensityCatalog } = await import("@/lib/services/intensity-catalog-service");
    const { sessionIntensityCatalog } = await import("@/components/sessions/intensity/catalog-view");
    const { getPersonIntensity } = await import("@/lib/services/intensity-service");
    await person("ines", "female");
    await person("jana", "female");
    const s = (await prisma.session.create({ data: { name: `${RUN} sisters` } })).id;
    const ci = (await prisma.sessionContribution.create({ data: { sessionId: s, personId: ids.ines!, roleDefinitionId: "crd_model" } })).id;
    const cj = (await prisma.sessionContribution.create({ data: { sessionId: s, personId: ids.jana!, roleDefinitionId: "crd_model" } })).id;
    const act = (await prisma.intensityAct.create({ data: { scenarioId: ids.scenario!, name: "together", level: 4 } })).id;
    const rel = (await prisma.intensityExtraGroup.create({ data: { name: `${RUN} rel2` } })).id;
    const sib = (await prisma.intensityExtra.create({ data: { name: `${RUN} sibling`, points: 1.5, groupId: rel } })).id;
    const role = (await prisma.relationshipRole.create({ data: { name: `${RUN} sister`, slug: `${RUN}-sister`, inverseName: "sister", isSymmetric: true, intensityExtraId: sib } })).id;
    await prisma.personRelationship.create({ data: { personId: ids.ines!, toPersonId: ids.jana!, roleId: role } });
    const photo = async (n: string) =>
      (await prisma.mediaItem.create({ data: { sessionId: s, mediaType: "PHOTO", filename: `${RUN}-sis-${n}.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1 } })).id;
    const [both, alone] = [await photo("both"), await photo("alone")];
    const ti = (await prisma.contributionAct.create({ data: { contributionId: ci, actId: act } })).id;
    const tj = (await prisma.contributionAct.create({ data: { contributionId: cj, actId: act } })).id;
    const max = await getIntensityMax();
    const sql = async (ca: string) => (await prisma.$queryRaw<{ contributionActId: string; value: number }[]>(tickValuesSql(max))).find((r) => r.contributionActId === ca)!.value;
    const panel = async (c: string) => {
      const rows = await getSessionIntensity(s);
      const view = sessionIntensityCatalog(await getIntensityCatalog())!;
      const acts = new Map(view.scenarios.flatMap((sc) => sc.acts.map((a) => [a.id, { level: a.level, name: a.name, scenarioId: sc.id, scenario: sc.name }] as const)));
      return personView(initialPanelState(rows)[c]!, view, acts).ticked.get(act)!.value;
    };
    try {
      // Ines alone on a photo: no relation
      await prisma.contributionActMedia.create({ data: { contributionActId: ti, mediaItemId: alone } });
      expect(await sql(ti)).toBe(4);
      expect(await panel(ci)).toBe(4);
      // Both on the same photo with the same act: sisters, +1.5 — for each of them
      await prisma.contributionActMedia.createMany({ data: [{ contributionActId: ti, mediaItemId: both }, { contributionActId: tj, mediaItemId: both }] });
      expect(await sql(ti)).toBe(5.5);
      expect(await sql(tj)).toBe(5.5);
      expect(await panel(ci)).toBe(5.5);
      expect(await panel(cj)).toBe(5.5);
      expect((await getPersonIntensity(ids.jana!)).peak?.value).toBe(5.5);
    } finally {
      await prisma.contributionAct.deleteMany({ where: { contributionId: { in: [ci, cj] } } });
      await prisma.personRelationship.deleteMany({ where: { roleId: role } });
      await prisma.relationshipRole.delete({ where: { id: role } });
      await prisma.intensityAct.delete({ where: { id: act } });
      await prisma.intensityExtra.deleteMany({ where: { groupId: rel } });
      await prisma.intensityExtraGroup.delete({ where: { id: rel } });
    }
  });
});

describe("presentation (2026-12-04, round 4)", () => {
  it("adds its ladder matrix's cell per photo act — unmarked Clear · M; the same in SQL, the panel and the person", async () => {
    const { tickValuesSql } = await import("@/lib/services/tag-predicates");
    const { personView, initialPanelState } = await import("@/components/sessions/intensity/panel-state");
    const { getIntensityMax, getIntensityCatalog } = await import("@/lib/services/intensity-catalog-service");
    const { getPersonIntensity } = await import("@/lib/services/intensity-service");
    const { sessionIntensityCatalog } = await import("@/components/sessions/intensity/catalog-view");
    const { DISPLAY_MATRIX, scaledMatrix } = await import("@/lib/intensity-presentation");
    await person("hana", "female");
    const s = (await prisma.session.create({ data: { name: `${RUN} shown` } })).id;
    const c = (await prisma.sessionContribution.create({ data: { sessionId: s, personId: ids.hana!, roleDefinitionId: "crd_model" } })).id;
    const ladder = (await prisma.intensityLadder.create({ data: { name: `${RUN} display`, presentation: true, presentationMatrix: DISPLAY_MATRIX } })).id;
    const weak = (await prisma.intensityLadder.create({ data: { name: `${RUN} action`, presentation: true, presentationMatrix: scaledMatrix(DISPLAY_MATRIX, 0.5) } })).id;
    const showing = (await prisma.intensityAct.create({ data: { scenarioId: ids.scenario!, name: "showing", level: 2, ladderId: ladder } })).id;
    const stim = (await prisma.intensityAct.create({ data: { scenarioId: ids.scenario!, name: "stim", level: 4, ladderId: weak } })).id;
    const photo = (
      await prisma.mediaItem.create({ data: { sessionId: s, mediaType: "PHOTO", filename: `${RUN}-shown.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1 } })
    ).id;
    const ca = (await prisma.contributionAct.create({ data: { contributionId: c, actId: showing } })).id;
    const cb = (await prisma.contributionAct.create({ data: { contributionId: c, actId: stim } })).id;
    await prisma.contributionActMedia.createMany({ data: [{ contributionActId: ca, mediaItemId: photo }, { contributionActId: cb, mediaItemId: photo }] });
    const max = await getIntensityMax();
    const sql = async (id: string) => (await prisma.$queryRaw<{ contributionActId: string; value: number }[]>(tickValuesSql(max))).find((r) => r.contributionActId === id)!.value;
    const panel = async (actId: string) => {
      const view = sessionIntensityCatalog(await getIntensityCatalog())!;
      const acts = new Map(view.scenarios.flatMap((sc) => sc.acts.map((a) => [a.id, { level: a.level, name: a.name, scenarioId: sc.id, scenario: sc.name }] as const)));
      return personView(initialPanelState(await getSessionIntensity(s))[c]!, view, acts).ticked.get(actId)!.value;
    };
    const set = (id: string, exposure: number | null, details: number | null) =>
      prisma.contributionActMedia.update({ where: { contributionActId_mediaItemId: { contributionActId: id, mediaItemId: photo } }, data: { exposure, details } });
    try {
      // Nothing said: Clear · M = ±0
      expect(await sql(ca)).toBe(2);
      expect(await panel(showing)).toBe(2);
      // Maximal · XXL: +2
      await set(ca, 3, 6);
      expect(await sql(ca)).toBe(4);
      expect(await panel(showing)).toBe(4);
      // Restrained · XXS: −1
      await set(ca, 0, 0);
      expect(await sql(ca)).toBe(1);
      expect(await panel(showing)).toBe(1);
      // The weaker ladder: Emphasised · XXL = 1.5 × 0.5 → +1 on the 0.5 grid
      await set(cb, 2, 6);
      expect(await sql(cb)).toBe(5);
      expect(await panel(stim)).toBe(5);
      // Only XL said, Exposure unmarked: Clear · XL = +0.5
      await set(cb, null, 5);
      expect(await sql(cb)).toBe(4.5);
      expect((await getPersonIntensity(ids.hana!)).peak?.value).toBe(4.5);
      // Without presentation on the ladder: nothing
      await prisma.intensityLadder.update({ where: { id: weak }, data: { presentation: false } });
      expect(await sql(cb)).toBe(4);
      expect(await panel(stim)).toBe(4);
    } finally {
      await prisma.contributionAct.deleteMany({ where: { contributionId: c } });
      await prisma.intensityAct.deleteMany({ where: { id: { in: [showing, stim] } } });
      await prisma.intensityLadder.deleteMany({ where: { id: { in: [ladder, weak] } } });
    }
  });
});

describe("presentation set from the card (2026-12-04)", () => {
  it("stores Exposure and Details checked, leaves them when not said, and the undo puts them back", async () => {
    const { setPhotoActState, undoSetPhotoActState } = await import("@/lib/services/intensity-service");
    await person("kim", "female");
    const s = (await prisma.session.create({ data: { name: `${RUN} card` } })).id;
    const c = (await prisma.sessionContribution.create({ data: { sessionId: s, personId: ids.kim!, roleDefinitionId: "crd_model" } })).id;
    const act = (await prisma.intensityAct.create({ data: { scenarioId: ids.scenario!, name: "card act", level: 2 } })).id;
    const photo = (
      await prisma.mediaItem.create({ data: { sessionId: s, mediaType: "PHOTO", filename: `${RUN}-card.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1 } })
    ).id;
    const row = async () =>
      prisma.contributionActMedia.findFirstOrThrow({ where: { mediaItemId: photo, contributionAct: { contributionId: c } }, select: { exposure: true, details: true, exposureChecked: true, contributionActId: true } });
    try {
      await setPhotoActState([{ personId: ids.kim!, actId: act, actletIds: [] }], [photo]);
      const { contributionActId } = await row();
      // As the migration leaves it: provisional, unchecked
      await prisma.contributionActMedia.update({ where: { contributionActId_mediaItemId: { contributionActId, mediaItemId: photo } }, data: { exposure: 3, exposureChecked: false } });
      // Not said: left as it is
      await setPhotoActState([{ personId: ids.kim!, actId: act, actletIds: [] }], [photo]);
      expect(await row()).toMatchObject({ exposure: 3, details: null, exposureChecked: false });
      // Said: stored and checked
      const r = await setPhotoActState([{ personId: ids.kim!, actId: act, actletIds: [], exposure: 2, details: 5 }], [photo]);
      expect(await row()).toMatchObject({ exposure: 2, details: 5, exposureChecked: true });
      await undoSetPhotoActState(r.undo);
      expect(await row()).toMatchObject({ exposure: 3, details: null, exposureChecked: false });
    } finally {
      await prisma.contributionAct.deleteMany({ where: { contributionId: c } });
      await prisma.intensityAct.delete({ where: { id: act } });
    }
  });
});

describe("the Region (2026-12-04)", () => {
  it("of the region actlets marked together the highest counts — in SQL, the panel and the person", async () => {
    const { tickValuesSql } = await import("@/lib/services/tag-predicates");
    const { personView, initialPanelState } = await import("@/components/sessions/intensity/panel-state");
    const { getIntensityMax, getIntensityCatalog } = await import("@/lib/services/intensity-catalog-service");
    const { getPersonIntensity } = await import("@/lib/services/intensity-service");
    const { sessionIntensityCatalog } = await import("@/components/sessions/intensity/catalog-view");
    await person("lea", "female");
    const s = (await prisma.session.create({ data: { name: `${RUN} region` } })).id;
    const c = (await prisma.sessionContribution.create({ data: { sessionId: s, personId: ids.lea!, roleDefinitionId: "crd_model" } })).id;
    const act = (await prisma.intensityAct.create({ data: { scenarioId: ids.scenario!, name: "region act", level: 2 } })).id;
    const g = (await prisma.intensityActletGroup.create({ data: { actId: act, name: "Region", isRegion: true } })).id;
    const other = (await prisma.intensityActlet.create({ data: { actId: act, name: "Sensual", points: 0.5 } })).id;
    const [breasts, pussy, anus, delta] = await Promise.all(
      ([["Breasts", -1], ["Pussy", 0], ["Anus", 1.5], ["Delta", 1.5]] as const).map(async ([name, points]) => (await prisma.intensityActlet.create({ data: { actId: act, name, points, groupId: g } })).id),
    );
    const photo = (
      await prisma.mediaItem.create({ data: { sessionId: s, mediaType: "PHOTO", filename: `${RUN}-region.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1 } })
    ).id;
    const ca = (await prisma.contributionAct.create({ data: { contributionId: c, actId: act } })).id;
    await prisma.contributionActMedia.create({ data: { contributionActId: ca, mediaItemId: photo } });
    const mark = async (ids_: string[]) => {
      await prisma.contributionActMediaActlet.deleteMany({ where: { contributionActId: ca } });
      await prisma.contributionActActlet.deleteMany({ where: { contributionActId: ca } });
      await prisma.contributionActActlet.createMany({ data: ids_.map((actletId) => ({ contributionActId: ca, actletId })) });
      await prisma.contributionActMediaActlet.createMany({ data: ids_.map((actletId) => ({ contributionActId: ca, mediaItemId: photo, actletId })) });
    };
    const max = await getIntensityMax();
    const values = async () => {
      const sql = (await prisma.$queryRaw<{ contributionActId: string; value: number }[]>(tickValuesSql(max))).find((r) => r.contributionActId === ca)!.value;
      const view = sessionIntensityCatalog(await getIntensityCatalog())!;
      const acts = new Map(view.scenarios.flatMap((sc) => sc.acts.map((a) => [a.id, { level: a.level, name: a.name, scenarioId: sc.id, scenario: sc.name }] as const)));
      const panel = personView(initialPanelState(await getSessionIntensity(s))[c]!, view, acts).ticked.get(act)!.value;
      const personPeak = (await getPersonIntensity(ids.lea!)).peak?.value;
      return [Number(sql), panel, personPeak];
    };
    try {
      // Delta ticks Pussy and Anus too: the highest, 1.5 — not 3
      await mark([pussy!, anus!, delta!]);
      expect(await values()).toEqual([3.5, 3.5, 3.5]);
      // Breasts alone: −1; with Pussy: Pussy's 0; others still add up
      await mark([breasts!]);
      expect(await values()).toEqual([1, 1, 1]);
      await mark([breasts!, pussy!, other]);
      expect(await values()).toEqual([2.5, 2.5, 2.5]);
    } finally {
      await prisma.contributionAct.deleteMany({ where: { contributionId: c } });
      await prisma.intensityAct.delete({ where: { id: act } });
    }
  });
});

describe("the card takes an actlet off its last photo (2026-12-04)", () => {
  it("unticks it — the act stays; marked on another photo it stays ticked; the undo brings both back", async () => {
    const { setPhotoActState, undoSetPhotoActState } = await import("@/lib/services/intensity-service");
    await person("mia", "female");
    const s = (await prisma.session.create({ data: { name: `${RUN} untick` } })).id;
    const c = (await prisma.sessionContribution.create({ data: { sessionId: s, personId: ids.mia!, roleDefinitionId: "crd_model" } })).id;
    const act = (await prisma.intensityAct.create({ data: { scenarioId: ids.scenario!, name: "untick act", level: 2 } })).id;
    const anus = (await prisma.intensityActlet.create({ data: { actId: act, name: "Anus", points: 1.5 } })).id;
    const [p1, p2] = await Promise.all(
      [1, 2].map(async (n) => (await prisma.mediaItem.create({ data: { sessionId: s, mediaType: "PHOTO", filename: `${RUN}-u${n}.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1 } })).id),
    );
    const ticked = async () => prisma.contributionActActlet.count({ where: { actletId: anus, contributionAct: { contributionId: c } } });
    const actTicked = async () => prisma.contributionAct.count({ where: { contributionId: c, actId: act } });
    try {
      await setPhotoActState([{ personId: ids.mia!, actId: act, actletIds: [anus] }], [p1!, p2!]);
      // Off one photo: still marked on the other — stays ticked
      await setPhotoActState([{ personId: ids.mia!, actId: act, actletIds: [] }], [p1!]);
      expect(await ticked()).toBe(1);
      // Off the last: unticked, the act stays
      const r = await setPhotoActState([{ personId: ids.mia!, actId: act, actletIds: [] }], [p2!]);
      expect([await ticked(), await actTicked()]).toEqual([0, 1]);
      await undoSetPhotoActState(r.undo);
      expect(await ticked()).toBe(1);
      expect(await prisma.contributionActMediaActlet.count({ where: { actletId: anus, mediaItemId: p2 } })).toBe(1);
    } finally {
      await prisma.contributionAct.deleteMany({ where: { contributionId: c } });
      await prisma.intensityAct.delete({ where: { id: act } });
    }
  });
});
