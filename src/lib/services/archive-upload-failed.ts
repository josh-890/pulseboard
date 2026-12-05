import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

// The files the archive upload agent could not upload (Set.archiveUploadFailed,
// 2026-10-10), shown on the dashboard until they are dealt with (2026-10-17):
// a file of that name arriving in the set — by hand or by the agent — takes its
// entry off, and Dismiss clears the rest. Entries read "<file name> (<reason>)".

type Db = Prisma.TransactionClient | typeof prisma;

/** Whether an entry is about this file name — case-insensitive, as on the Windows archive drive */
export function failedEntryIs(entry: string, filename: string): boolean {
  const e = entry.toLowerCase();
  const f = filename.toLowerCase();
  return e === f || e.startsWith(`${f} (`);
}

/** The entries left once these file names are in the set */
export function withoutArrived(entries: string[], filenames: Iterable<string>): string[] {
  const names = [...filenames];
  return entries.filter((e) => !names.some((n) => failedEntryIs(e, n)));
}

/** Files of these names arrived in the set: take their entries off its list */
export async function pruneArchiveUploadFailed(db: Db, setId: string, filenames: string[]): Promise<void> {
  if (filenames.length === 0) return;
  const set = await db.set.findUnique({ where: { id: setId }, select: { archiveUploadFailed: true } });
  if (!set || set.archiveUploadFailed.length === 0) return;
  const left = withoutArrived(set.archiveUploadFailed, filenames);
  if (left.length !== set.archiveUploadFailed.length) {
    await db.set.update({ where: { id: setId }, data: { archiveUploadFailed: left } });
  }
}

/**
 * The lists of these sets, minus files that are in the set by now — written back where
 * that changed (2026-12-05). Catches every route that never pruned: a request the agent
 * saw time out although the server stored the file, a browser upload stopped as a
 * duplicate of that copy, a replaced file, entries from before pruning existed.
 */
export async function reconcileArchiveUploadFailed(
  sets: { id: string; archiveUploadFailed: string[] }[],
): Promise<Map<string, string[]>> {
  const out = new Map(sets.map((s) => [s.id, s.archiveUploadFailed]));
  const open = sets.filter((s) => s.archiveUploadFailed.length > 0);
  if (open.length === 0) return out;
  const inSets = await prisma.setMediaItem.findMany({
    where: { setId: { in: open.map((s) => s.id) } },
    select: { setId: true, mediaItem: { select: { filename: true } } },
  });
  const names = new Map<string, string[]>();
  for (const r of inSets) names.set(r.setId, [...(names.get(r.setId) ?? []), r.mediaItem.filename]);
  for (const s of open) {
    const left = withoutArrived(s.archiveUploadFailed, names.get(s.id) ?? []);
    if (left.length !== s.archiveUploadFailed.length) {
      await prisma.set.update({ where: { id: s.id }, data: { archiveUploadFailed: left } });
      out.set(s.id, left);
    }
  }
  return out;
}

/** You have seen the list and decided: it leaves the dashboard */
export async function dismissArchiveUploadFailed(setId: string): Promise<void> {
  await prisma.set.update({ where: { id: setId }, data: { archiveUploadFailed: [] } });
}
