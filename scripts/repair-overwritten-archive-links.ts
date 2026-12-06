/**
 * Repair archive links the matching pass overwrote (2026-12-06).
 *
 * A pass that loaded its folders before you confirmed a link upserted SUGGESTED
 * over it (fixed in `writeArchiveSuggestion`). The row kept its `confirmedAt`,
 * which is how an overwritten confirmation is recognised. Sometimes the pass also
 * moved the folder to another target; the original target is not stored.
 *
 *   restore — an overwritten link whose target agrees with the folder (same day ±1, same
 *             channel or a channel of the same Label, and the title — word similarity
 *             of the normalised titles ≥ 0.6) and has no other confirmed folder: back to
 *             CONFIRMED (a link on a promoted staging set goes to its Set).
 *   move back — a folder the pass moved to another set of the same day: if exactly one
 *             promoted set without a folder agrees with it best, the link goes back there.
 *             A Label publishes several sets a day — day and channel alone would have
 *             confirmed "Black Thong" on "Couchcum".
 *   review  — everything else, listed with a likely folder: links no set clearly agrees
 *             with, two folders on one target, promoted sets still without a folder.
 *   The other folders' suggestions for a restored target are dropped.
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
  /** Day and channel agree, and the title (word similarity on normalised titles) */
  agrees: boolean;
  other_confirmed: boolean;
  /** Promoted sets without a folder that agree with this folder, best first */
  orphans: { id: string; title: string; ws: number }[] | null;
};

/** A folder and a target agree on the day (±1 for time zones) and the channel (or its Label) */
const SAME_DAY_CHANNEL = (f: string, t: string, c: string) => `(
  ${f}."parsedDate" IS NOT NULL AND ${t}."releaseDate" IS NOT NULL
  AND abs(extract(epoch FROM (${f}."parsedDate" - ${t}."releaseDate"))) < 129600
  AND (lower(${c}."shortName") = lower(${f}."parsedShortName")
       OR EXISTS (SELECT 1 FROM "Channel" fc WHERE lower(fc."shortName") = lower(${f}."parsedShortName")
                   AND fc."labelId" IS NOT NULL AND fc."labelId" = ${c}."labelId"))
)`;
/** Title agreement: a Label publishes several sets a day, so day and channel alone moved links to the wrong set */
const NORM = (x: string) => `lower(regexp_replace(COALESCE(${x}, ''), '[^[:alnum:]]+', ' ', 'g'))`;
const WS = (title: string, f: string) => `word_similarity(${NORM(title)}, ${NORM(`${f}."parsedTitle"`)})`;
const TITLE_MIN = 0.6;
const AGREES = (f: string, t: string, c: string) => `(${SAME_DAY_CHANNEL(f, t, c)} AND ${WS(`${t}.title`, f)} >= ${TITLE_MIN})`;

async function main() {
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    // Overwritten confirmations, resolved to their effective target (a promoted
    // staging set's link belongs to its Set), with the promoted sets still lacking
    // a folder that this folder agrees with — where a moved link came from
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
               COALESCE(CASE WHEN o.target_kind = 'set' THEN ${AGREES("f", "s", "sc")} ELSE ${AGREES("f", "ss", "ssc")} END, false) AS agrees,
               EXISTS (SELECT 1 FROM "ArchiveLink" x
                        WHERE x.status = 'CONFIRMED' AND x."archiveFolderId" <> o.folder_id
                          AND (CASE WHEN o.target_kind = 'set' THEN x."setId" ELSE x."stagingSetId" END) = o.target_id) AS other_confirmed,
               (SELECT json_agg(json_build_object('id', ps.id, 'title', ps.title, 'ws', ${WS("ps.title", "f")}) ORDER BY ${WS("ps.title", "f")} DESC)
                  FROM "Set" ps JOIN "Channel" pc ON pc.id = ps."channelId"
                 WHERE ps.type = (CASE WHEN f."isVideo" THEN 'video' ELSE 'photo' END)::"SetType"
                   AND EXISTS (SELECT 1 FROM staging_set pss WHERE pss."promotedSetId" = ps.id AND pss.status = 'PROMOTED')
                   AND NOT EXISTS (SELECT 1 FROM "ArchiveLink" pl WHERE pl."setId" = ps.id AND pl.status = 'CONFIRMED')
                   AND ${AGREES("f", "ps", "pc")}) AS orphans
          FROM o
          JOIN archive_folder f ON f.id = o.folder_id
          LEFT JOIN "Set" s ON o.target_kind = 'set' AND s.id = o.target_id
          LEFT JOIN "Channel" sc ON sc.id = s."channelId"
          LEFT JOIN staging_set ss ON o.target_kind = 'staging' AND ss.id = o.target_id
          LEFT JOIN "Channel" ssc ON ssc.id = ss."channelId"
         ORDER BY f."folderName"`)
    ).rows;

    // Decide per link: back to the promoted set it was taken from (the best-agreeing
    // set without a folder, if it is a clear best), else its current target if that
    // agrees, else review
    type Plan = { r: Overwritten; kind: "set" | "staging"; to: string; toTitle: string; moved: boolean } | { r: Overwritten; why: string };
    const plans: Plan[] = rows.map((r) => {
      const [best, second] = r.orphans ?? [];
      if (best && (!second || best.ws > second.ws)) {
        return { r, kind: "set", to: best.id, toTitle: best.title, moved: !(r.target_kind === "set" && r.target_id === best.id) };
      }
      if (best) return { r, why: `several promoted sets agree (${(r.orphans ?? []).map((o) => o.title).join(", ")})` };
      if (!r.agrees) return { r, why: "folder and target disagree, and no promoted set without a folder agrees" };
      if (r.other_confirmed) return { r, why: "target has another confirmed folder" };
      return { r, kind: r.target_kind, to: r.target_id, toTitle: r.target_title, moved: false };
    });
    // One confirmed folder per target: a target two links resolve to goes to review
    const perTarget = new Map<string, number>();
    for (const p of plans) if ("to" in p) perTarget.set(p.to, (perTarget.get(p.to) ?? 0) + 1);
    const final: Plan[] = plans.map((p) => ("to" in p && perTarget.get(p.to)! > 1 ? { r: p.r, why: `several folders resolve to "${p.toTitle}"` } : p));
    const restore = final.filter((p): p is Extract<Plan, { to: string }> => "to" in p);
    const review = final.filter((p): p is Extract<Plan, { why: string }> => "why" in p);
    const moved = restore.filter((p) => p.moved);

    console.log(`${dev ? "dev" : tenant}: ${rows.length} overwritten confirmations`);
    console.log(`  restore in place: ${restore.length - moved.length} (${restore.filter((p) => !p.moved && p.kind === "set").length} on sets, ${restore.filter((p) => !p.moved && p.kind === "staging").length} on staged sets)`);
    console.log(`  move back to the promoted set it was taken from: ${moved.length}`);
    for (const p of moved) console.log(`    ${p.r.folder_name}  :  ${p.r.target_kind} "${p.r.target_title}"  →  set "${p.toTitle}"`);
    console.log(`  review: ${review.length}`);
    for (const p of review) console.log(`    ${p.r.folder_name}  →  ${p.r.target_kind} "${p.r.target_title}"  — ${p.why}`);

    // Promoted sets still without a folder once the plan is done, with the
    // folders of their day and channel — the likely one first
    const restoredSets = restore.filter((p) => p.kind === "set").map((p) => p.to);
    const orphans = (
      await db.query<{ set_id: string; title: string; day: string; candidates: string | null }>(`
        SELECT s.id AS set_id, s.title, to_char(s."releaseDate", 'YYYY-MM-DD') AS day,
               (SELECT string_agg(f."folderName" || ' [' || COALESCE(l.status::text, 'no link')
                                  || COALESCE(' → ' || COALESCE(ls.title, lss.title), '')
                                  || CASE WHEN l."confirmedAt" IS NOT NULL AND l.status = 'SUGGESTED' THEN ', overwritten' ELSE '' END || ']',
                                  ' | ' ORDER BY ${WS("s.title", "f")} DESC)
                  FROM archive_folder f
                  LEFT JOIN "ArchiveLink" l ON l."archiveFolderId" = f.id
                  LEFT JOIN "Set" ls ON ls.id = l."setId"
                  LEFT JOIN staging_set lss ON lss.id = l."stagingSetId"
                 WHERE f."isVideo" = (s.type = 'video') AND f."missingOnDisk" = false
                   AND ${SAME_DAY_CHANNEL("f", "s", "c")}) AS candidates
          FROM "Set" s
          JOIN "Channel" c ON c.id = s."channelId"
         WHERE EXISTS (SELECT 1 FROM staging_set ss WHERE ss."promotedSetId" = s.id AND ss.status = 'PROMOTED')
           AND NOT EXISTS (SELECT 1 FROM "ArchiveLink" a WHERE a."setId" = s.id AND a.status = 'CONFIRMED')
           AND NOT (s.id = ANY($1::text[]))
         ORDER BY s."createdAt" DESC`,
        [restoredSets],
      )
    ).rows;
    console.log(`  promoted sets still without a folder afterwards: ${orphans.length}`);
    for (const o of orphans) console.log(`    ${o.day} "${o.title}"  —  ${o.candidates ?? "no folder of that day and channel"}`);

    if (!apply) {
      console.log("\n(dry run — nothing written; add --apply)");
      return;
    }

    await db.query("BEGIN");
    for (const p of restore) {
      const target = p.kind === "set" ? `"setId" = $2, "stagingSetId" = NULL` : `"stagingSetId" = $2, "setId" = NULL`;
      await db.query(
        `UPDATE "ArchiveLink" a
            SET status = 'CONFIRMED', confidence = NULL, ${target},
                "archivePath" = COALESCE(f."relativePath", f."fullPath"),
                "archiveStatus" = CASE WHEN f."missingOnDisk" THEN 'MISSING'::"ArchiveStatus" ELSE 'OK'::"ArchiveStatus" END,
                "archiveFileCount" = f."fileCount", "archiveVideoPresent" = f."videoPresent", "updatedAt" = now()
           FROM archive_folder f
          WHERE a.id = $1 AND f.id = a."archiveFolderId"`,
        [p.r.link_id, p.to],
      );
      const col = p.kind === "set" ? `"setId"` : `"stagingSetId"`;
      await db.query(
        `DELETE FROM "ArchiveLink" WHERE status = 'SUGGESTED' AND ${col} = $1 AND "archiveFolderId" <> $2`,
        [p.to, p.r.folder_id],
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
