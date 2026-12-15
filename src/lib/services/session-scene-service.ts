import { prisma } from "@/lib/db";
import { descriptionsTouchedBy, writeDescriptionCaches } from "@/lib/services/scene-description-service";
import { getSphereValues } from "@/lib/services/photo-act-value-service";

// The Szenen of a session (scene-description S4d, decided 2026-12-15): the strip above the gallery and the Szene
// inspector. Szene 1 is the default — every photo without an assignment is in it. Every change to a Szene's frames
// re-derives the described photos of that Szene at once (S2: "saving a Szene re-derives its photos").

type Who = { w: string } | { m: number };

export type SceneSummary = {
  id: string;
  number: number;
  name: string | null;
  photos: number;
  /** the photos assigned (Szene 1: those without an assignment are its too) */
  mediaItemIds: string[];
  absent: Who[];
  publicId: string | null;
  played: { id: string; roleId: string; a: Who; b: Who }[];
  moods: Record<string, string>;
  marks: Record<string, string[]>;
  /** the highest value per woman on the Szene's photos */
  peaks: Record<string, number>;
  hasDescription: boolean;
};

export type SessionScenes = {
  sessionId: string;
  sessionPublicId: string | null;
  women: { id: string; label: string }[];
  men: { position: number; label: string }[];
  scenes: SceneSummary[];
  publicGrades: { id: string; name: string; points: number }[];
  playedRoles: { id: string; sideA: string; sideB: string }[];
  moods: { id: string; name: string }[];
  marks: { id: string; name: string }[];
};

const who = (w: string | null, m: number | null): Who | null => (w ? { w } : m != null ? { m } : null);

/** Szene 1 exists once anything is set on Szenen */
export async function ensureSceneOne(sessionId: string): Promise<string> {
  const had = await prisma.sessionScene.findUnique({ where: { sessionId_number: { sessionId, number: 1 } }, select: { id: true } });
  return had?.id ?? (await prisma.sessionScene.create({ data: { sessionId, number: 1 }, select: { id: true } })).id;
}

export async function getSessionScenes(sessionId: string): Promise<SessionScenes> {
  const [session, contributions, men, scenes, photos, publicGroup, playedRoles, moods, marks] = await Promise.all([
    prisma.session.findUniqueOrThrow({ where: { id: sessionId }, select: { scenePublicId: true } }),
    prisma.sessionContribution.findMany({
      where: { sessionId, person: { sexAtBirth: { not: "male" } } }, orderBy: { createdAt: "asc" },
      select: { id: true, person: { select: { icgId: true, aliases: { where: { isCommon: true }, select: { name: true }, take: 1 } } } },
    }),
    prisma.sessionMan.findMany({ where: { sessionId }, orderBy: { position: "asc" }, select: { position: true, note: true } }),
    prisma.sessionScene.findMany({
      where: { sessionId }, orderBy: { number: "asc" },
      include: { absent: true, played: true, moods: true, marks: true, assignments: { select: { mediaItemId: true } }, description: { select: { id: true } } },
    }),
    prisma.mediaItem.findMany({ where: { sessionId }, select: { id: true } }),
    prisma.intensityExtraGroup.findUnique({ where: { name: "Public" }, select: { extras: { orderBy: { sortOrder: "asc" }, select: { id: true, name: true, points: true } } } }),
    prisma.intensityPlayedRole.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, sideA: true, sideB: true } }),
    prisma.intensityMood.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    prisma.intensityMark.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
  ]);
  // the photos of each Szene: assigned ones, the rest Szene 1's
  const assigned = new Map<string, string>();
  for (const s of scenes) for (const a of s.assignments) assigned.set(a.mediaItemId, s.id);
  const one = scenes.find((s) => s.number === 1)?.id ?? "one";
  const photosOf = new Map<string, string[]>();
  for (const p of photos) { const s = assigned.get(p.id) ?? one; photosOf.set(s, [...(photosOf.get(s) ?? []), p.id]); }
  // the peaks per woman and Szene
  const sceneOfPhoto = new Map<string, string>();
  for (const [s, ids] of photosOf) for (const id of ids) sceneOfPhoto.set(id, s);
  const peaks = new Map<string, Record<string, number>>();
  for (const rows of (await getSphereValues([sessionId])).values())
    for (const r of rows) for (const a of r.acts) {
      if (!a.mediaItemId) continue;
      const s = sceneOfPhoto.get(a.mediaItemId);
      if (!s) continue;
      const p = peaks.get(s) ?? {};
      p[r.contributionId] = Math.max(p[r.contributionId] ?? 0, a.value);
      peaks.set(s, p);
    }
  const summary = (s: (typeof scenes)[number] | null, id: string, number: number): SceneSummary => ({
    id, number, name: s?.name ?? null, photos: photosOf.get(id)?.length ?? 0, mediaItemIds: photosOf.get(id) ?? [],
    absent: (s?.absent ?? []).flatMap((a) => { const x = who(a.contributionId, a.manPosition); return x ? [x] : []; }),
    publicId: s?.publicId ?? null,
    played: (s?.played ?? []).flatMap((p) => { const a = who(p.aContributionId, p.aManPosition), b = who(p.bContributionId, p.bManPosition); return a && b ? [{ id: p.id, roleId: p.roleId, a, b }] : []; }),
    moods: Object.fromEntries((s?.moods ?? []).map((m) => [m.contributionId, m.moodId])),
    marks: (s?.marks ?? []).reduce<Record<string, string[]>>((o, m) => ({ ...o, [m.contributionId]: [...(o[m.contributionId] ?? []), m.markId] }), {}),
    peaks: peaks.get(id) ?? {},
    hasDescription: !!s?.description,
  });
  const list = scenes.map((s) => summary(s, s.id, s.number));
  if (!scenes.some((s) => s.number === 1)) list.unshift(summary(null, "one", 1));
  return {
    sessionId, sessionPublicId: session.scenePublicId,
    women: contributions.map((c) => ({ id: c.id, label: `${c.person.aliases[0]?.name ?? "?"} (${c.person.icgId})` })),
    men: men.map((m) => ({ position: m.position, label: `M${m.position}${m.note ? ` ${m.note}` : ""}` })),
    scenes: list, publicGrades: publicGroup?.extras ?? [], playedRoles, moods, marks,
  };
}

/** The Szene's id — "one" stands for a Szene 1 not made yet */
async function sceneIdOf(sessionId: string, sceneId: string): Promise<string> {
  return sceneId === "one" ? ensureSceneOne(sessionId) : sceneId;
}

async function rederiveScene(sceneId: string): Promise<void> {
  const ids = await descriptionsTouchedBy({ sceneId });
  if (ids.length) await writeDescriptionCaches(ids);
}

/** Photos into a Szene ("new": a new one; Szene 1: their assignment goes) — their descriptions re-derive */
export async function assignPhotosToScene(sessionId: string, mediaItemIds: string[], sceneId: string | "new", name?: string): Promise<{ sceneId: string }> {
  await ensureSceneOne(sessionId);
  let target = sceneId;
  if (sceneId === "new") {
    const last = await prisma.sessionScene.aggregate({ where: { sessionId }, _max: { number: true } });
    target = (await prisma.sessionScene.create({ data: { sessionId, number: (last._max.number ?? 1) + 1, name: name?.trim() || null }, select: { id: true } })).id;
  } else target = await sceneIdOf(sessionId, sceneId);
  const scene = await prisma.sessionScene.findUniqueOrThrow({ where: { id: target }, select: { number: true, sessionId: true } });
  if (scene.sessionId !== sessionId) throw new Error("The Szene belongs to another session");
  const ids = (await prisma.mediaItem.findMany({ where: { id: { in: mediaItemIds }, sessionId }, select: { id: true } })).map((m) => m.id);
  await prisma.sceneAssignment.deleteMany({ where: { mediaItemId: { in: ids } } });
  if (scene.number !== 1) await prisma.sceneAssignment.createMany({ data: ids.map((mediaItemId) => ({ mediaItemId, sceneId: target })) });
  const touched = (await prisma.photoDescription.findMany({ where: { mediaItemId: { in: ids } }, select: { id: true } })).map((d) => d.id);
  if (touched.length) await writeDescriptionCaches(touched);
  return { sceneId: target };
}

export async function renameScene(sceneId: string, name: string | null): Promise<void> {
  await prisma.sessionScene.update({ where: { id: sceneId }, data: { name: name?.trim() || null } });
}

/** Deletes a Szene (not Szene 1): its photos go back to Szene 1 and re-derive */
export async function deleteScene(sceneId: string): Promise<void> {
  const s = await prisma.sessionScene.findUniqueOrThrow({ where: { id: sceneId }, select: { number: true, sessionId: true, assignments: { select: { mediaItemId: true } } } });
  if (s.number === 1) throw new Error("Szene 1 stays");
  await prisma.sessionScene.delete({ where: { id: sceneId } });
  const touched = (await prisma.photoDescription.findMany({ where: { mediaItemId: { in: s.assignments.map((a) => a.mediaItemId) } }, select: { id: true } })).map((d) => d.id);
  if (touched.length) await writeDescriptionCaches(touched);
}

/** A frame of a Szene changes — then its photos re-derive */
export type SceneFramePatch =
  | { kind: "absent"; who: Who; absent: boolean }
  | { kind: "public"; publicId: string | null }
  | { kind: "sessionPublic"; publicId: string | null }
  | { kind: "played"; roleId: string; a: Who; b: Who }
  | { kind: "unplayed"; id: string }
  | { kind: "mood"; w: string; moodId: string | null }
  | { kind: "mark"; w: string; markId: string; on: boolean };

export async function setSceneFrame(sessionId: string, sceneIdIn: string, patch: SceneFramePatch): Promise<void> {
  const sceneId = await sceneIdOf(sessionId, sceneIdIn);
  const ref = (x: Who) => ("w" in x ? { contributionId: x.w, manPosition: null } : { contributionId: null, manPosition: x.m });
  switch (patch.kind) {
    case "absent": {
      const r = ref(patch.who);
      await prisma.sceneAbsent.deleteMany({ where: { sceneId, ...r } });
      if (patch.absent) await prisma.sceneAbsent.create({ data: { sceneId, ...r } });
      break;
    }
    case "public":
      await prisma.sessionScene.update({ where: { id: sceneId }, data: { publicId: patch.publicId } });
      break;
    case "sessionPublic":
      await prisma.session.update({ where: { id: sessionId }, data: { scenePublicId: patch.publicId } });
      if (patch.publicId !== undefined) await writeDescriptionCaches(await descriptionsTouchedBy({ sessionId }));
      return;
    case "played": {
      const a = ref(patch.a), b = ref(patch.b);
      await prisma.scenePlayed.create({ data: { sceneId, roleId: patch.roleId, aContributionId: a.contributionId, aManPosition: a.manPosition, bContributionId: b.contributionId, bManPosition: b.manPosition } });
      break;
    }
    case "unplayed":
      await prisma.scenePlayed.delete({ where: { id: patch.id } });
      break;
    case "mood":
      await prisma.sceneMood.deleteMany({ where: { sceneId, contributionId: patch.w } });
      if (patch.moodId) await prisma.sceneMood.create({ data: { sceneId, contributionId: patch.w, moodId: patch.moodId } });
      break;
    case "mark":
      await prisma.sceneMark.deleteMany({ where: { sceneId, contributionId: patch.w, markId: patch.markId } });
      if (patch.on) await prisma.sceneMark.create({ data: { sceneId, contributionId: patch.w, markId: patch.markId } });
      break;
  }
  await rederiveScene(sceneId);
}
