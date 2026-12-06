import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import {
  confirmArchiveFolderLink,
  getArchiveSuggestionsForSet,
  runMatchingPass,
  runMatchingPassForItem,
  writeArchiveSuggestion,
} from "@/lib/services/archive-service";
import { mergeSetRecords } from "@/lib/services/set-merge-service";
import { normalizeForSearch } from "@/lib/normalize";
import { escapeLike } from "@/lib/prisma-like";

// A confirmed archive link is never turned back into a suggestion (2026-12-06).
//
// On xpulse a matching pass ran for two hours while links were confirmed in the
// staging view; it had loaded its folders before, upserted SUGGESTED over 139
// confirmed links, and the promoted sets lost their folder — the upload agent
// passed them by. Runs against the DEV database; codes and paths are unique here.

const PREFIX = "LINKRACE-TEST";
const TENANT = "linkrace-test";
const DAY = new Date("2010-10-12T00:00:00.000Z");

let channelId = "";

async function cleanup() {
  const folders = await prisma.archiveFolder.findMany({
    where: { fullPath: { startsWith: escapeLike(`X:\\${PREFIX}`) } },
    select: { id: true },
  });
  const ids = folders.map((f) => f.id);
  if (ids.length) {
    await prisma.archiveLink.deleteMany({ where: { archiveFolderId: { in: ids } } });
    await prisma.archiveFolder.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.stagingSet.deleteMany({ where: { channelName: { startsWith: PREFIX } } });
  await prisma.set.deleteMany({ where: { title: { startsWith: PREFIX } } });
  await prisma.channel.deleteMany({ where: { name: { startsWith: PREFIX } } });
}

beforeEach(async () => {
  await cleanup();
  channelId = (await prisma.channel.create({ data: { name: `${PREFIX} FemJoy`, shortName: "LRFJ" } })).id;
});

afterEach(cleanup);

function seedFolder(person: string, title: string) {
  const name = `2010-10-12-LRFJ ${person} - ${title}`;
  return prisma.archiveFolder.create({
    data: {
      fullPath: `X:\\${PREFIX}\\LRFJ-FemJoy\\2010\\${name}`,
      folderName: name,
      chanFolderName: "LRFJ-FemJoy",
      relativePath: `LRFJ-FemJoy\\2010\\${name}`,
      isVideo: false,
      scannedAt: new Date(),
      tenant: TENANT,
      parsedDate: DAY,
      parsedTitle: title,
      parsedShortName: "LRFJ",
    },
  });
}

function seedStaging(title: string) {
  return prisma.stagingSet.create({
    data: {
      title,
      titleNorm: normalizeForSearch(title),
      channelName: `${PREFIX} set`,
      channelId,
      releaseDate: DAY,
      isVideo: false,
      participantNamesNorm: "jessica",
    },
  });
}

function seedSet(title: string) {
  return prisma.set.create({
    data: { title: `${PREFIX} ${title}`, titleNorm: normalizeForSearch(title), type: "photo", channelId, releaseDate: DAY },
  });
}

const linkOf = (folderId: string) => prisma.archiveLink.findUnique({ where: { archiveFolderId: folderId } });

describe("a matching pass that started before you confirmed", () => {
  it("leaves a staged set's confirmed link alone", async () => {
    const staged = await seedStaging("The Best Of Me");
    const folder = await seedFolder("Jessica", "The Best Of Me");
    await prisma.archiveLink.create({
      data: { archiveFolderId: folder.id, stagingSetId: staged.id, status: "SUGGESTED", confidence: "HIGH", tenant: TENANT },
    });

    // The pass has loaded its folders (the folder is unconfirmed) — now you confirm
    await runMatchingPass(TENANT, async ({ processed }) => {
      if (processed === 0) await confirmArchiveFolderLink(folder.id, staged.id, "staging");
    });

    expect(await linkOf(folder.id)).toMatchObject({ stagingSetId: staged.id, status: "CONFIRMED" });
  });

  it("does not move a confirmed folder to another set", async () => {
    // Two staged sets the folder could go to; you confirm the one the pass would not pick
    const best = await seedStaging("The Best Of Me");
    const other = await seedStaging("Something Else");
    const folder = await seedFolder("Jessica", "The Best Of Me");
    await prisma.archiveLink.create({
      data: { archiveFolderId: folder.id, stagingSetId: best.id, status: "SUGGESTED", confidence: "HIGH", tenant: TENANT },
    });

    await runMatchingPass(TENANT, async ({ processed }) => {
      if (processed === 0) await confirmArchiveFolderLink(folder.id, other.id, "staging");
    });

    expect(await linkOf(folder.id)).toMatchObject({ stagingSetId: other.id, status: "CONFIRMED" });
  });

  it("keeps a promoted set's confirmed link", async () => {
    const set = await seedSet("The Best Of Me");
    const folder = await seedFolder("Jessica", "The Best Of Me");
    await prisma.archiveLink.create({
      data: { archiveFolderId: folder.id, setId: set.id, status: "SUGGESTED", confidence: "HIGH", tenant: TENANT },
    });

    await runMatchingPass(TENANT, async ({ processed }) => {
      if (processed === 0) await confirmArchiveFolderLink(folder.id, set.id, "set");
    });

    expect(await linkOf(folder.id)).toMatchObject({ setId: set.id, status: "CONFIRMED" });
  });
});

describe("writeArchiveSuggestion", () => {
  it("creates, replaces a suggestion, and refuses a confirmed link", async () => {
    const a = await seedStaging("A");
    const b = await seedStaging("B");
    const folder = await seedFolder("Jessica", "A");
    expect(await writeArchiveSuggestion(folder.id, { stagingSetId: a.id }, "HIGH", TENANT)).toBe(true);
    expect(await writeArchiveSuggestion(folder.id, { stagingSetId: b.id }, "MEDIUM", TENANT)).toBe(true);
    expect(await linkOf(folder.id)).toMatchObject({ stagingSetId: b.id, status: "SUGGESTED", confidence: "MEDIUM" });
    await confirmArchiveFolderLink(folder.id, a.id, "staging");
    expect(await writeArchiveSuggestion(folder.id, { stagingSetId: b.id }, "HIGH", TENANT)).toBe(false);
    expect(await linkOf(folder.id)).toMatchObject({ stagingSetId: a.id, status: "CONFIRMED", confidence: null });
  });

  it("the single-item rematch takes no folder confirmed since its query", async () => {
    const staged = await seedStaging("The Best Of Me");
    const folder = await seedFolder("Jessica", "The Best Of Me");
    expect(await runMatchingPassForItem(staged.id, "staging", TENANT)).toMatchObject({ matched: true });
    const elsewhere = await seedStaging("Elsewhere");
    await confirmArchiveFolderLink(folder.id, elsewhere.id, "staging");
    await prisma.archiveLink.deleteMany({ where: { stagingSetId: staged.id, status: "SUGGESTED" } });
    // The folder is confirmed now: the rematch finds nothing and writes nothing
    expect(await runMatchingPassForItem(staged.id, "staging", TENANT)).toMatchObject({ matched: false });
    expect(await linkOf(folder.id)).toMatchObject({ stagingSetId: elsewhere.id, status: "CONFIRMED" });
  });
});

describe("confirming settles the target", () => {
  it("drops the other folders' suggestions for the same set", async () => {
    const staged = await seedStaging("The Best Of Me");
    const right = await seedFolder("Jessica", "The Best Of Me");
    const wrong = await seedFolder("Jessica", "Needing You");
    await prisma.archiveLink.create({
      data: { archiveFolderId: wrong.id, stagingSetId: staged.id, status: "SUGGESTED", confidence: "MEDIUM", tenant: TENANT },
    });
    await confirmArchiveFolderLink(right.id, staged.id, "staging");
    expect(await linkOf(wrong.id)).toBeNull();
    expect(await linkOf(right.id)).toMatchObject({ stagingSetId: staged.id, status: "CONFIRMED" });
  });

  it("a set with a confirmed folder offers no possible matches", async () => {
    const set = await seedSet("The Best Of Me");
    const right = await seedFolder("Jessica", "The Best Of Me");
    const wrong = await seedFolder("Jessica", "Needing You");
    await prisma.archiveLink.create({
      data: { archiveFolderId: wrong.id, setId: set.id, status: "SUGGESTED", confidence: "MEDIUM", tenant: TENANT },
    });
    expect(await getArchiveSuggestionsForSet(set.id)).toHaveLength(1);
    // Confirmed beside a leftover suggestion (as before the fix): the page shows the folder
    await prisma.archiveLink.create({
      data: { archiveFolderId: right.id, setId: set.id, status: "CONFIRMED", tenant: TENANT, archivePath: "x" },
    });
    expect(await getArchiveSuggestionsForSet(set.id)).toEqual([]);
  });
});

describe("merging sets", () => {
  it("carries a suggestion to the surviving set and drops it when that set is linked", async () => {
    const a = await seedSet("Merge A");
    const b = await seedSet("Merge B");
    const fa = await seedFolder("Jessica", "Merge A");
    const fb = await seedFolder("Jessica", "Merge B");
    // b holds only a suggestion; a and b score equal, so a survives
    await prisma.archiveLink.create({
      data: { archiveFolderId: fb.id, setId: b.id, status: "SUGGESTED", confidence: "HIGH", tenant: TENANT },
    });
    await mergeSetRecords(a.id, b.id);
    expect(await linkOf(fb.id)).toMatchObject({ setId: a.id, status: "SUGGESTED" });

    const c = await seedSet("Merge C");
    await prisma.archiveLink.create({
      data: { archiveFolderId: fa.id, setId: a.id, status: "CONFIRMED", tenant: TENANT, archivePath: "x" },
    });
    await prisma.archiveLink.update({ where: { archiveFolderId: fb.id }, data: { setId: c.id } });
    // a is linked and survives; c's suggestion is settled
    await mergeSetRecords(a.id, c.id);
    expect(await linkOf(fb.id)).toBeNull();
    expect(await linkOf(fa.id)).toMatchObject({ setId: a.id, status: "CONFIRMED" });
  });
});
