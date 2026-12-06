/**
 * Repair archive links the matching pass overwrote (2026-12-06).
 *
 * A pass that loaded its folders before you confirmed a link upserted SUGGESTED
 * over it (fixed in `writeArchiveSuggestion`). The row kept its `confirmedAt`,
 * which is how an overwritten confirmation is recognised. Sometimes the pass also
 * moved the folder to another target; the original target is not stored.
 *
 *   restore — an overwritten link whose target agrees with the folder (same day ±1,
 *             same channel or a channel of the same Label) and has no other confirmed
 *             folder: back to CONFIRMED (a link on a promoted staging set goes to its
 *             Set), the other folders' suggestions for that target are dropped.
 *   review  — everything else, listed with a likely folder: overwritten links whose
 *             target does not agree, and promoted sets still without a folder.
 *
 *     npx tsx scripts/repair-overwritten-archive-links.ts --dev [--apply]
 *     npx tsx scripts/repair-overwritten-archive-links.ts xpulse [--apply]   # after a backup
 *
 * Without --apply it only reports. Run it when no scan or matching pass is running.
 */

import dotenv from "dotenv";
import { Client } from "pg";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const tenant = args.filter((a) => !a.startsWith("--"))[0];
if (!dev && !tenant) {
  console.error("usage: npx tsx scripts/repair-overwritten-archive-links.ts --dev | <tenant> [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });
const url = dev ? process.env.DATABASE_URL : process.env[`TENANT_${tenant!.toUpperCase()}_DATABASE_URL`];
if (!url) {
  console.error(`no database URL for ${dev ? "dev" : tenant}`);
  process.exit(1);
}

type Overwritten = {
  link_id: string;
  folder_id: string;
  folder_name: string;
  target_kind: "set" | "staging";
  target_id: string;
  target_title: string;
  agrees: boolean;
  other_confirmed: boolean;
};

/** A folder and a target agree: same day (±1 for time zones), same channel or same Label */
const AGREES = (f: string, t: string, c: string) => `(
  ${f}."parsedDate" IS NOT NULL AND ${t}."releaseDate" IS NOT NULL
  AND abs(extract(epoch FROM (${f}."parsedDate" - ${t}."releaseDate"))) < 129600
  AND (lower(${c}."shortName") = lower(${f}."parsedShortName")
       OR EXISTS (SELECT 1 FROM "Channel" fc WHERE lower(fc."shortName") = lower(${f}."parsedShortName")
                   AND fc."labelId" IS NOT NULL AND fc."labelId" = ${c}."labelId"))
)`;

async function main() {
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    // Overwritten confirmations, resolved to their effective target (a promoted
    // staging set's link belongs to its Set)
    const rows = (
      await db.query<Overwritten>(`
        WITH o AS (
          SELECT a.id AS link_id, a."archiveFolderId" AS folder_id,
                 CASE WHEN a."setId" IS NOT NULL THEN 'set'
                      WHEN ss.status = 'PROMOTED' AND ss."promotedSetId" IS NOT NULL THEN 'set'
                      ELSE 'staging' END AS target_kind,
                 COALESCE(a."setId", CASE WHEN ss.status = 'PROMOTED' THEN ss."promotedSetId" END, a."stagingSetId") AS target_id
            FROM "ArchiveLink" a
            LEFT JOIN staging_set ss ON ss.id = a."stagingSetId"
           WHERE a.status = 'SUGGESTED' AND a."confirmedAt" IS NOT NULL
             AND (a."setId" IS NOT NULL OR a."stagingSetId" IS NOT NULL)
        )
        SELECT o.*, f."folderName" AS folder_name,
               COALESCE(s.title, ss.title) AS target_title,
               CASE WHEN o.target_kind = 'set' THEN ${AGREES("f", "s", "sc")} ELSE ${AGREES("f", "ss", "ssc")} END AS agrees,
               EXISTS (SELECT 1 FROM "ArchiveLink" x
                        WHERE x.status = 'CONFIRMED' AND x."archiveFolderId" <> o.folder_id
                          AND (CASE WHEN o.target_kind = 'set' THEN x."setId" ELSE x."stagingSetId" END) = o.target_id) AS other_confirmed
          FROM o
          JOIN archive_folder f ON f.id = o.folder_id
          LEFT JOIN "Set" s ON o.target_kind = 'set' AND s.id = o.target_id
          LEFT JOIN "Channel" sc ON sc.id = s."channelId"
          LEFT JOIN staging_set ss ON o.target_kind = 'staging' AND ss.id = o.target_id
          LEFT JOIN "Channel" ssc ON ssc.id = ss."channelId"
         ORDER BY f."folderName"`)
    ).rows;

    // Two overwritten folders on one target cannot both be confirmed
    const perTarget = new Map<string, number>();
    for (const r of rows) perTarget.set(r.target_id, (perTarget.get(r.target_id) ?? 0) + 1);
    const restore = rows.filter((r) => r.agrees && !r.other_confirmed && perTarget.get(r.target_id) === 1);
    const review = rows.filter((r) => !restore.includes(r));

    console.log(`${dev ? "dev" : tenant}: ${rows.length} overwritten confirmations`);
    console.log(`  restore: ${restore.length} (${restore.filter((r) => r.target_kind === "set").length} on sets, ${restore.filter((r) => r.target_kind === "staging").length} on staged sets)`);
    console.log(`  review:  ${review.length}`);
    for (const r of review) {
      const why = !r.agrees ? "folder and target disagree (moved?)" : r.other_confirmed ? "target has another confirmed folder" : "several folders on one target";
      console.log(`    ${r.folder_name}  →  ${r.target_kind} "${r.target_title}"  — ${why}`);
    }

    // Promoted sets still without a folder once the restore is done, with the
    // folders of their day and channel — the likely one first
    const restoredSets = restore.filter((r) => r.target_kind === "set").map((r) => r.target_id);
    const orphans = (
      await db.query<{ set_id: string; title: string; day: string; candidates: string | null }>(`
        SELECT s.id AS set_id, s.title, to_char(s."releaseDate", 'YYYY-MM-DD') AS day,
               (SELECT string_agg(f."folderName" || ' [' || COALESCE(l.status::text, 'no link')
                                  || COALESCE(' → ' || COALESCE(ls.title, lss.title), '')
                                  || CASE WHEN l."confirmedAt" IS NOT NULL AND l.status = 'SUGGESTED' THEN ', overwritten' ELSE '' END || ']',
                                  ' | ' ORDER BY similarity(lower(f."parsedTitle"), lower(s.title)) DESC)
                  FROM archive_folder f
                  LEFT JOIN "ArchiveLink" l ON l."archiveFolderId" = f.id
                  LEFT JOIN "Set" ls ON ls.id = l."setId"
                  LEFT JOIN staging_set lss ON lss.id = l."stagingSetId"
                 WHERE f."isVideo" = (s.type = 'video') AND f."missingOnDisk" = false
                   AND ${AGREES("f", "s", "c")}) AS candidates
          FROM "Set" s
          JOIN "Channel" c ON c.id = s."channelId"
         WHERE EXISTS (SELECT 1 FROM staging_set ss WHERE ss."promotedSetId" = s.id AND ss.status = 'PROMOTED')
           AND NOT EXISTS (SELECT 1 FROM "ArchiveLink" a WHERE a."setId" = s.id AND a.status = 'CONFIRMED')
           AND NOT (s.id = ANY($1::text[]))
         ORDER BY s."createdAt" DESC`,
        [restoredSets],
      )
    ).rows;
    console.log(`  promoted sets still without a folder: ${orphans.length}`);
    for (const o of orphans) console.log(`    ${o.day} "${o.title}"  —  ${o.candidates ?? "no folder of that day and channel"}`);

    if (!apply) {
      console.log("\n(dry run — nothing written; add --apply)");
      return;
    }

    await db.query("BEGIN");
    for (const r of restore) {
      const target = r.target_kind === "set" ? `"setId" = $2, "stagingSetId" = NULL` : `"stagingSetId" = $2, "setId" = NULL`;
      await db.query(
        `UPDATE "ArchiveLink" a
            SET status = 'CONFIRMED', confidence = NULL, ${target},
                "archivePath" = COALESCE(f."relativePath", f."fullPath"),
                "archiveStatus" = CASE WHEN f."missingOnDisk" THEN 'MISSING'::"ArchiveStatus" ELSE 'OK'::"ArchiveStatus" END,
                "archiveFileCount" = f."fileCount", "archiveVideoPresent" = f."videoPresent", "updatedAt" = now()
           FROM archive_folder f
          WHERE a.id = $1 AND f.id = a."archiveFolderId"`,
        [r.link_id, r.target_id],
      );
      const col = r.target_kind === "set" ? `"setId"` : `"stagingSetId"`;
      await db.query(
        `DELETE FROM "ArchiveLink" WHERE status = 'SUGGESTED' AND ${col} = $1 AND "archiveFolderId" <> $2`,
        [r.target_id, r.folder_id],
      );
    }
    await db.query("COMMIT");
    console.log(`\nrestored ${restore.length} links`);
  } catch (err) {
    await db.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await db.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
