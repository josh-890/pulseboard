import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { normalizeForSearch } from "@/lib/normalize";
import {
  recomputeMatchesAfterSetDeleted,
  recomputeMatchesPointingTo,
  refreshMatchesForTitle,
} from "@/lib/services/import/match-refresh-service";

// DB-integration test (DEV database) for the targeted match refreshes that replaced the daily full
// refresh (2026-12-28): confirmed matches (1.0) are never touched; a deleted Set's staged sets lose
// their stale confidence / details; a merge rewrites the details of the repointed unconfirmed ones.

const PREFIX = "TGR-TEST";
afterEach(async () => {
  await prisma.stagingSet.deleteMany({ where: { title: { startsWith: PREFIX } } });
  await prisma.set.deleteMany({ where: { title: { startsWith: PREFIX } } });
  await prisma.channel.deleteMany({ where: { name: { startsWith: PREFIX } } });
});

const channel = () => prisma.channel.create({ data: { name: `${PREFIX} Channel ${Math.random().toString(36).slice(2, 7)}` } });
const set = (title: string, channelId: string) =>
  prisma.set.create({ data: { title: `${PREFIX} ${title}`, titleNorm: normalizeForSearch(`${PREFIX} ${title}`), type: "photo", channelId } });
const staged = (title: string, ch: { id: string; name: string }, match?: { setId: string; confidence: number; details?: string }) =>
  prisma.stagingSet.create({
    data: {
      title: `${PREFIX} ${title}`, titleNorm: normalizeForSearch(`${PREFIX} ${title}`), channelName: ch.name, channelId: ch.id,
      isVideo: false, status: "PENDING",
      matchedSetId: match?.setId ?? null, matchConfidence: match?.confidence ?? null, matchDetails: match?.details ?? null,
    },
  });
const row = (id: string) => prisma.stagingSet.findUniqueOrThrow({ where: { id } });

describe("targeted match refreshes", () => {
  it("a new Set is found by its channel's open staged sets — a confirmed one keeps its match", async () => {
    const ch = await channel();
    const other = await set("Somewhere Else Entirely", ch.id);
    const open = await staged("Golden Meadow Morning", ch);
    const confirmed = await staged("Golden Meadow Morning", ch, { setId: other.id, confidence: 1 });
    const created = await set("Golden Meadow Morning", ch.id);
    await refreshMatchesForTitle(created.title, ch.id);
    expect((await row(open.id)).matchedSetId).toBe(created.id);
    expect((await row(confirmed.id)).matchedSetId).toBe(other.id);
  });

  it("after a delete: stale confidence and details are cleared", async () => {
    const ch = await channel();
    const gone = await set("Quiet Harbour Lights", ch.id);
    const s = await staged("Quiet Harbour Lights", ch, { setId: gone.id, confidence: 0.7, details: "Title-only match" });
    await prisma.set.delete({ where: { id: gone.id } });
    await recomputeMatchesAfterSetDeleted([s.id]);
    const after = await row(s.id);
    expect([after.matchedSetId, after.matchConfidence, after.matchDetails]).toEqual([null, null, null]);
  });

  it("after a merge: the repointed unconfirmed staged set gets fresh details, the confirmed one is left", async () => {
    const ch = await channel();
    const survivor = await set("Silver River Bend", ch.id);
    const fuzzy = await staged("Silver River Bend", ch, { setId: survivor.id, confidence: 0.5, details: "Title-only match: \"absorbed\"" });
    const confirmed = await staged("Silver River Bend", ch, { setId: survivor.id, confidence: 1, details: "confirmed" });
    await recomputeMatchesPointingTo(survivor.id, { force: true, ids: [fuzzy.id, confirmed.id] });
    expect((await row(fuzzy.id)).matchDetails).toContain(survivor.title);
    expect((await row(confirmed.id)).matchDetails).toBe("confirmed");
  });
});
