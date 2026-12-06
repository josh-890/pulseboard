import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import {
  parseTagQuery,
  PREDICATE_SUPPORT,
  normalizeToneValue,
  resolveTerm,
  type CatalogTag,
  type QueryPredicate,
  type ResolvedPredicate,
} from "@/lib/tag-query";
import type { TaggableEntity } from "@/lib/tag-domains";
import { photoSql } from "@/lib/media-role";
import { intensityCap } from "@/lib/intensity";
import { getIntensityMax, getIntensityModel } from "@/lib/services/intensity-catalog-service";

// Non-tag conditions of the query language (ADR-0033, S5): is:fav,
// is:untagged, has:workflow, rating>=N, person:ICG-ID, persontag:tag,
// label:name, type:photo|video, act:name|scenario/name, intensity>=N,
// intensity:scenario>=N. Resolved against the DB once, then turned into
// SQL per entity. A predicate a browser cannot answer is reported, never
// silently dropped into a different meaning.


const NOUN: Record<TaggableEntity, string> = {
  MEDIA_ITEM: "images",
  SET: "sets",
  SESSION: "sessions",
  PERSON: "people",
  PROJECT: "projects",
  ARCHIVE_FOLDER: "archive folders",
  CHANNEL: "channels",
  LABEL: "labels",
  ARTIST: "artists",
};

const text = (p: QueryPredicate) => `${p.key}${p.op}${p.value}`;

export async function resolvePredicates(
  predicates: QueryPredicate[],
  catalog: CatalogTag[],
  entity: TaggableEntity,
): Promise<{ resolved: ResolvedPredicate[]; problems: string[] }> {
  const resolved: ResolvedPredicate[] = [];
  const problems: string[] = [];
  for (const p of predicates) {
    const value = p.value.trim();
    let r: ResolvedPredicate | null = null;
    switch (p.key) {
      case "is":
        if (["fav", "favorite", "favourite"].includes(value.toLowerCase())) r = { kind: "fav" };
        else if (value.toLowerCase() === "untagged") r = { kind: "untagged" };
        break;
      case "has":
        if (value.toLowerCase() === "workflow") r = { kind: "workflow" };
        break;
      case "rating": {
        const n = Number(value);
        const op = p.op === ":" ? "=" : p.op;
        if (Number.isInteger(n) && n >= 0 && n <= 5) r = { kind: "rating", op, value: n };
        break;
      }
      case "tone": {
        const t = normalizeToneValue(value);
        if (t === "mixed" && entity === "MEDIA_ITEM") {
          problems.push("tone:mixed is for sets and sessions — an image is color or B&W");
          continue;
        }
        if (t) r = { kind: "tone", value: t };
        break;
      }
      case "archive":
        if (value.toLowerCase() === "stub") r = { kind: "archive", value: "stub" };
        break;
      case "type":
        if (value.toLowerCase() === "photo" || value.toLowerCase() === "video") {
          r = { kind: "type", value: value.toLowerCase() as "photo" | "video" };
        }
        break;
      case "person":
      case "cast": {
        const persons = await prisma.person.findMany({
          where: { icgId: { equals: value, mode: "insensitive" } },
          select: { id: true },
        });
        if (persons.length === 0) {
          problems.push(`No person with ICG-ID “${value}”`);
          continue;
        }
        r = { kind: p.key, personIds: persons.map((x) => x.id) };
        break;
      }
      case "persontag": {
        const term = parseTagQuery(value).query.all[0]?.any[0];
        const tagIds = term ? resolveTerm(term, catalog).parts.flatMap((x) => x.tagIds) : [];
        if (tagIds.length === 0) {
          problems.push(`No tag “${value}” for persontag:`);
          continue;
        }
        r = { kind: "persontag", tagIds };
        break;
      }
      case "label": {
        const labels = await prisma.label.findMany({
          where: { name: { equals: value, mode: "insensitive" } },
          select: { id: true },
        });
        if (labels.length === 0) {
          problems.push(`No label “${value}”`);
          continue;
        }
        r = { kind: "label", labelIds: labels.map((x) => x.id) };
        break;
      }
      case "act": {
        // An act's name, or scenario/name where several scenarios have one by that name (ADR-0036)
        const slash = value.indexOf("/");
        const scenario = slash > 0 ? value.slice(0, slash).trim() : null;
        const name = slash > 0 ? value.slice(slash + 1).trim() : value;
        let acts = await prisma.intensityAct.findMany({
          where: {
            name: { equals: name, mode: "insensitive" },
            ...(scenario ? { scenario: { name: { equals: scenario, mode: "insensitive" } } } : {}),
          },
          select: { id: true },
        });
        // A "/" may belong to the act's own name
        if (acts.length === 0 && scenario) {
          acts = await prisma.intensityAct.findMany({ where: { name: { equals: value, mode: "insensitive" } }, select: { id: true } });
        }
        if (acts.length === 0) {
          problems.push(`No act “${value}”`);
          continue;
        }
        r = { kind: "act", actIds: acts.map((x) => x.id) };
        break;
      }
      case "actlet": {
        // An actlet's name, or act/actlet where several acts have one by that name (2026-11-29)
        const slash = value.lastIndexOf("/");
        const act = slash > 0 ? value.slice(0, slash).trim() : null;
        const name = slash > 0 ? value.slice(slash + 1).trim() : value;
        let actlets = await prisma.intensityActlet.findMany({
          where: { name: { equals: name, mode: "insensitive" }, ...(act ? { act: { name: { equals: act, mode: "insensitive" } } } : {}) },
          select: { id: true },
        });
        if (actlets.length === 0 && act) {
          actlets = await prisma.intensityActlet.findMany({ where: { name: { equals: value, mode: "insensitive" } }, select: { id: true } });
        }
        if (actlets.length === 0) {
          problems.push(`No actlet “${value}”`);
          continue;
        }
        r = { kind: "actlet", actletIds: actlets.map((x) => x.id) };
        break;
      }
      case "intensity": {
        // intensity>=6 overall; intensity:G-G>=5 within a scenario; intensity:6 means =6
        let op: string = p.op;
        let num = value;
        let scenario: string | null = null;
        if (p.op === ":") {
          const m = /^(.*?)(>=|<=|>|<|=)\s*(.+)$/.exec(value);
          if (m) {
            scenario = m[1].trim() || null;
            op = m[2];
            num = m[3].trim();
          } else op = "=";
        }
        const n = Number(num);
        const max = await getIntensityMax();
        if (num === "" || !Number.isFinite(n) || n < 0 || n > max || !RATING_OPS.has(op)) break;
        if (await usesSpheres()) {
          // The spheres model: "display>=4" narrows to a sphere as "scenario>=N" did
          const sphere = scenario ? SPHERE_NAMES.find((x) => x.toLowerCase() === scenario!.toLowerCase()) : null;
          if (scenario && !sphere) {
            problems.push(`No sphere “${scenario}” — Display, Use, Sexual or Abuse`);
            continue;
          }
          r = { kind: "intensity", op: op as "=", value: n, scenarioIds: null, max, spheres: true, sphere: sphere?.toUpperCase() ?? null };
          break;
        }
        let scenarioIds: string[] | null = null;
        if (scenario) {
          const found = await prisma.intensityScenario.findMany({
            where: { name: { equals: scenario, mode: "insensitive" } },
            select: { id: true },
          });
          if (found.length === 0) {
            problems.push(`No scenario “${scenario}”`);
            continue;
          }
          scenarioIds = found.map((x) => x.id);
        }
        r = { kind: "intensity", op: op as "=", value: n, scenarioIds, max };
        break;
      }
      case "rated": {
        const v = value.toLowerCase();
        // review / done are the retired confirm states (2026-11-28): both had something recorded
        const spheres = await usesSpheres();
        if (v === "unrated") r = { kind: "rated", value: "unrated", spheres };
        else if (v === "rated" || v === "review" || v === "done") r = { kind: "rated", value: "rated", spheres };
        break;
      }
    }
    if (!r) {
      problems.push(`Cannot read “${text(p)}”`);
      continue;
    }
    if (!PREDICATE_SUPPORT[r.kind].includes(entity)) {
      problems.push(`“${text(p)}” does not apply to ${NOUN[entity]} — ignored`);
      continue;
    }
    resolved.push(r);
  }
  return { resolved, problems };
}

const RATING_OPS = new Set([">=", "<=", ">", "<", "="]);

/**
 * People shown in image `x` (ADR-0023): a lead of its session not hidden on it, someone
 * only appearing (support) marked shown on it, or linked directly — `imageShownIds`.
 * `leadsOnly` (person:) leaves the support out; cast: takes them in.
 */
function imageShows(x: Prisma.Sql, people: Prisma.Sql, leadsOnly = false): Prisma.Sql {
  return Prisma.sql`(
    EXISTS (
      SELECT 1 FROM "MediaItem" mi
      JOIN "SessionContribution" sc ON sc."sessionId" = mi."sessionId"
      JOIN "ContributionRoleDefinition" rd ON rd.id = sc."roleDefinitionId"
      JOIN "ContributionRoleGroup" rg ON rg.id = rd."groupId"
      WHERE mi.id = ${x} AND sc."personId" IN (${people}) AND rg.kind = 'ON_CAMERA'
        ${leadsOnly ? Prisma.sql`AND rd.presence = 'LEAD'` : Prisma.empty}
        AND CASE rd.presence
          WHEN 'LEAD' THEN NOT EXISTS (SELECT 1 FROM media_item_hidden_person h WHERE h."mediaItemId" = ${x} AND h."personId" = sc."personId")
          ELSE EXISTS (SELECT 1 FROM media_item_shown_person s WHERE s."mediaItemId" = ${x} AND s."personId" = sc."personId")
        END
    )
    OR EXISTS (SELECT 1 FROM "PersonMediaLink" pml WHERE pml."mediaItemId" = ${x} AND pml."personId" IN (${people}))
  )`;
}

/**
 * The cast includes one of `people`: the leads by default (person:, persontag:) —
 * with `support` (cast:) also someone only appearing (2026-10-24). On camera either way.
 */
function castIncludes(entity: TaggableEntity, x: Prisma.Sql, people: Prisma.Sql, support = false): Prisma.Sql {
  const presence = support ? Prisma.empty : Prisma.sql`AND rd.presence = 'LEAD'`;
  switch (entity) {
    case "MEDIA_ITEM":
      return imageShows(x, people, !support);
    case "SET":
      return Prisma.sql`EXISTS (SELECT 1 FROM "SetParticipant" sp
        JOIN "ContributionRoleDefinition" rd ON rd.id = sp."roleDefinitionId"
        JOIN "ContributionRoleGroup" rg ON rg.id = rd."groupId"
        WHERE sp."setId" = ${x} AND sp."personId" IN (${people}) AND rg.kind = 'ON_CAMERA' ${presence})`;
    case "SESSION":
      return Prisma.sql`EXISTS (SELECT 1 FROM "SessionContribution" sc
        JOIN "ContributionRoleDefinition" rd ON rd.id = sc."roleDefinitionId"
        JOIN "ContributionRoleGroup" rg ON rg.id = rd."groupId"
        WHERE sc."sessionId" = ${x} AND sc."personId" IN (${people}) AND rg.kind = 'ON_CAMERA' ${presence})`;
    case "PERSON":
      return Prisma.sql`${x} IN (${people})`;
    case "PROJECT":
    case "ARCHIVE_FOLDER":
    case "CHANNEL":
    case "LABEL":
    case "ARTIST":
      return Prisma.sql`FALSE`;
  }
}

const OWN_TAGS: Record<Exclude<TaggableEntity, "ARCHIVE_FOLDER">, { table: string; column: string }> = {
  MEDIA_ITEM: { table: "media_item_tag", column: "mediaItemId" },
  SET: { table: "set_tag", column: "setId" },
  SESSION: { table: "session_tag", column: "sessionId" },
  PERSON: { table: "person_tag", column: "personId" },
  PROJECT: { table: "project_tag", column: "projectId" },
  CHANNEL: { table: "channel_tag", column: "channelId" },
  LABEL: { table: "label_tag", column: "labelId" },
  ARTIST: { table: "artist_tag", column: "artistId" },
};

/** The tag ids row `x` carries directly — a folder's own, or its confirmed Set's (ADR-0034) */
function ownTagIds(entity: TaggableEntity, x: Prisma.Sql): Prisma.Sql {
  if (entity === "ARCHIVE_FOLDER") {
    return Prisma.sql`SELECT "tagDefinitionId" AS tid FROM archive_folder_tag WHERE "archiveFolderId" = ${x}
      UNION ALL SELECT st."tagDefinitionId" FROM "ArchiveLink" l JOIN set_tag st ON st."setId" = l."setId"
      WHERE l."archiveFolderId" = ${x} AND l.status = 'CONFIRMED'`;
  }
  const own = OWN_TAGS[entity];
  return Prisma.sql`SELECT "tagDefinitionId" AS tid FROM ${Prisma.raw(`"${own.table}"`)} WHERE ${Prisma.raw(`"${own.column}"`)} = ${x}`;
}

/** An image is marked with the actlet; a session, set or person has it ticked (2026-11-29) */
function actletSql(entity: TaggableEntity, actlets: Prisma.Sql, x: Prisma.Sql): Prisma.Sql {
  const ticked = Prisma.sql`SELECT 1 FROM "ContributionActActlet" t JOIN "ContributionAct" ca ON ca.id = t."contributionActId"
    JOIN "SessionContribution" sc ON sc.id = ca."contributionId" WHERE t."actletId" IN (${actlets})`;
  switch (entity) {
    case "MEDIA_ITEM":
      return Prisma.sql`EXISTS (SELECT 1 FROM "ContributionActMediaActlet" mk WHERE mk."mediaItemId" = ${x} AND mk."actletId" IN (${actlets}))`;
    case "SESSION":
      return Prisma.sql`EXISTS (${ticked} AND sc."sessionId" = ${x})`;
    case "SET":
      return Prisma.sql`EXISTS (${ticked} AND sc."sessionId" IN (SELECT "sessionId" FROM "SetSession" WHERE "setId" = ${x}))`;
    case "PERSON":
      return Prisma.sql`EXISTS (${ticked} AND sc."personId" = ${x})`;
    case "PROJECT":
    case "ARCHIVE_FOLDER":
    case "CHANNEL":
    case "LABEL":
    case "ARTIST":
      return Prisma.sql`FALSE`;
  }
}

/** An image is evidence for the act; a session, set or person has it ticked (ADR-0036) */
function actSql(entity: TaggableEntity, acts: Prisma.Sql, x: Prisma.Sql): Prisma.Sql {
  switch (entity) {
    case "MEDIA_ITEM":
      return Prisma.sql`EXISTS (SELECT 1 FROM "ContributionActMedia" cam JOIN "ContributionAct" ca ON ca.id = cam."contributionActId"
        WHERE cam."mediaItemId" = ${x} AND ca."actId" IN (${acts}))`;
    case "SESSION":
      return Prisma.sql`EXISTS (SELECT 1 FROM "ContributionAct" ca JOIN "SessionContribution" sc ON sc.id = ca."contributionId"
        WHERE sc."sessionId" = ${x} AND ca."actId" IN (${acts}))`;
    case "SET":
      return Prisma.sql`EXISTS (SELECT 1 FROM "SetSession" ss JOIN "SessionContribution" sc ON sc."sessionId" = ss."sessionId"
        JOIN "ContributionAct" ca ON ca."contributionId" = sc.id WHERE ss."setId" = ${x} AND ca."actId" IN (${acts}))`;
    case "PERSON":
      return Prisma.sql`EXISTS (SELECT 1 FROM "ContributionAct" ca JOIN "SessionContribution" sc ON sc.id = ca."contributionId"
        WHERE sc."personId" = ${x} AND ca."actId" IN (${acts}))`;
    case "PROJECT":
    case "ARCHIVE_FOLDER":
    case "CHANNEL":
    case "LABEL":
    case "ARTIST":
      return Prisma.sql`FALSE`;
  }
}

/**
 * The value of each ticked act that `where` picks (alias ca, act a), as in
 * `src/lib/intensity.ts`: the contribution's extras minus the act's DROPs and
 * minus those a grouped ADD replaces, plus its ADDs; Max → the tenant's Max,
 * else level + points (negative ones too) capped half a step below, never below 0. Computed on read, like everywhere else.
 * Aliases stay clear of the caller's row alias (`e`).
 */
/**
 * An extra `ie` counts for act `a` unless its scenario is turned off — for its
 * group, or for itself while it has none (2026-10-23); Max counts everywhere.
 */
const countsHere = Prisma.sql`(ie."isMax" OR NOT EXISTS (
    SELECT 1 FROM "IntensityExtraGroupScenarioOff" gx WHERE gx."groupId" = ie."groupId" AND gx."scenarioId" = a."scenarioId"
  ) AND NOT EXISTS (
    SELECT 1 FROM "IntensityExtraScenarioOff" ex WHERE ex."extraId" = ie.id AND ie."groupId" IS NULL AND ex."scenarioId" = a."scenarioId"
  ))`;

/**
 * What an act's actlets add (2026-11-29), as `actletBonus` in `src/lib/intensity.ts`:
 * the best occurrence — each evidence photo (the sum of the actlets marked on it,
 * plus the signs marked there for the person, 2026-11-30; only `photo` when given)
 * or each actlet ticked but marked on no photo; 0 without any.
 */
/**
 * The relation on an act occurrence (2026-12-03, as `relationPoints`): of the
 * men in it — where a man takes part (the act marked *Man* on the photo, or men
 * named), the named ones, else all of the session's — and of the women doing it
 * with her (the same act on the same photo), from the Connections. Most points;
 * none: 0.
 */
const relationSql = Prisma.sql`COALESCE(GREATEST(
  (SELECT max(rx.points) FROM "SessionMan" sm
      JOIN "IntensityExtra" rx ON rx.id = sm."relationExtraId"
      JOIN "SessionContribution" scm ON scm.id = ca."contributionId"
    WHERE sm."sessionId" = scm."sessionId"
      AND (cardinality(cam.men) = 0 OR sm.position = ANY(cam.men))
      AND (cardinality(cam.men) > 0 OR EXISTS (
        SELECT 1 FROM "ContributionActMediaActlet" mkm
          JOIN "IntensityActlet" ilm ON ilm.id = mkm."actletId"
          JOIN "IntensityActletGroup" gm ON gm.id = ilm."groupId"
        WHERE mkm."contributionActId" = cam."contributionActId" AND mkm."mediaItemId" = cam."mediaItemId" AND gm."isPartner" AND ilm.name = 'Man'))),
  (SELECT max(rw.points) FROM "ContributionActMedia" camw
      JOIN "ContributionAct" caw ON caw.id = camw."contributionActId" AND caw."actId" = ca."actId" AND caw."contributionId" <> ca."contributionId"
      JOIN "SessionContribution" scw ON scw.id = caw."contributionId"
      JOIN "SessionContribution" scme ON scme.id = ca."contributionId" AND scme."sessionId" = scw."sessionId"
      JOIN "PersonRelationship" prw ON (prw."personId" = scme."personId" AND prw."toPersonId" = scw."personId")
                                    OR (prw."personId" = scw."personId" AND prw."toPersonId" = scme."personId")
      JOIN "RelationshipRole" rrw ON rrw.id = prw."roleId"
      JOIN "IntensityExtra" rw ON rw.id = rrw."intensityExtraId"
    WHERE camw."mediaItemId" = cam."mediaItemId")
), 0)`;

/**
 * Presentation on an occurrence `cam` of act `a` (2026-12-04, round 4): the cell
 * of its ladder's matrix — Exposure row (unmarked: Clear, 1), Details column
 * (unmarked: M, 3); a ladder without presentation adds nothing. Mirrors
 * `presentationPoints` in lib/intensity-presentation.ts.
 */
const presentationSql = Prisma.sql`COALESCE((SELECT (lp."presentationMatrix" -> COALESCE(cam.exposure, 1) ->> COALESCE(cam.details, 3))::float8
    FROM "IntensityLadder" lp WHERE lp.id = a."ladderId" AND lp.presentation), 0)`;

function actletBonusSql(photo: Prisma.Sql | null): Prisma.Sql {
  const onPhoto = photo ? Prisma.sql` AND cam."mediaItemId" = ${photo}` : Prisma.empty;
  const tickOnly = photo
    ? Prisma.empty
    : Prisma.sql` UNION ALL SELECT il.points FROM "ContributionActActlet" t JOIN "IntensityActlet" il ON il.id = t."actletId"
        WHERE t."contributionActId" = ca.id
          AND NOT EXISTS (SELECT 1 FROM "ContributionActMediaActlet" mk WHERE mk."contributionActId" = ca.id AND mk."actletId" = t."actletId")`;
  return Prisma.sql`COALESCE((SELECT max(o.b) FROM (
      SELECT COALESCE((SELECT sum(il.points) FILTER (WHERE NOT COALESCE(ig."isRegion", false)) FROM "ContributionActMediaActlet" mk JOIN "IntensityActlet" il ON il.id = mk."actletId"
          LEFT JOIN "IntensityActletGroup" ig ON ig.id = il."groupId"
        WHERE mk."contributionActId" = cam."contributionActId" AND mk."mediaItemId" = cam."mediaItemId"), 0)
        -- Of the Region's actlets marked together the highest counts (2026-12-04)
        + COALESCE((SELECT max(il.points) FROM "ContributionActMediaActlet" mk JOIN "IntensityActlet" il ON il.id = mk."actletId"
          JOIN "IntensityActletGroup" ig ON ig.id = il."groupId" AND ig."isRegion"
        WHERE mk."contributionActId" = cam."contributionActId" AND mk."mediaItemId" = cam."mediaItemId"), 0)
        + COALESCE((SELECT sum(sg.points) FROM "ContributionMediaSign" ms JOIN "IntensitySign" sg ON sg.id = ms."signId"
        WHERE ms."contributionId" = ca."contributionId" AND ms."mediaItemId" = cam."mediaItemId"), 0)
        + ${relationSql}
        + ${presentationSql} AS b
      FROM "ContributionActMedia" cam WHERE cam."contributionActId" = ca.id${onPhoto}${tickOnly}
    ) o), 0)`;
}

/**
 * A contribution's session extras (2026-11-30), as `sessionExtraIds`: those set
 * on it, and the person's standing extras unless switched off for it
 */
function sessionExtrasOf(contribution: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`SELECT ce0."extraId" FROM "ContributionExtra" ce0 WHERE ce0."contributionId" = ${contribution}
    UNION SELECT pe."extraId" FROM "PersonIntensityExtra" pe JOIN "SessionContribution" psc ON psc."personId" = pe."personId"
      WHERE psc.id = ${contribution}
        AND NOT EXISTS (SELECT 1 FROM "ContributionStandingExtraOff" xo WHERE xo."contributionId" = psc.id AND xo."extraId" = pe."extraId")`;
}

function actValues(where: Prisma.Sql, max: number, photo: Prisma.Sql | null = null, keyed = false): Prisma.Sql {
  const key = keyed ? Prisma.sql`ca.id AS "contributionActId", ca."contributionId" AS "contributionId", ` : Prisma.empty;
  return Prisma.sql`SELECT ${key}CASE WHEN bool_or(ivx."isMax") THEN ${max}::float8
      ELSE GREATEST(0::float8, LEAST(${intensityCap(max)}::float8, a.level + ${actletBonusSql(photo)} + COALESCE(sum(ivx.points), 0))) END AS value
    FROM "ContributionAct" ca
    JOIN "IntensityAct" a ON a.id = ca."actId"
    LEFT JOIN LATERAL (
      SELECT ie.id, ie.points, ie."isMax" FROM (${sessionExtrasOf(Prisma.sql`ca."contributionId"`)}) ce JOIN "IntensityExtra" ie ON ie.id = ce."extraId"
      WHERE ${countsHere}
        AND NOT EXISTS (SELECT 1 FROM "ContributionActExtra" o WHERE o."contributionActId" = ca.id AND o."extraId" = ie.id AND o.mode = 'DROP')
        AND NOT EXISTS (SELECT 1 FROM "ContributionActExtra" o JOIN "IntensityExtra" oe ON oe.id = o."extraId"
          WHERE o."contributionActId" = ca.id AND o.mode = 'ADD' AND ie."groupId" IS NOT NULL AND oe."groupId" = ie."groupId" AND oe.id <> ie.id)
      UNION
      SELECT ie.id, ie.points, ie."isMax" FROM "ContributionActExtra" o JOIN "IntensityExtra" ie ON ie.id = o."extraId"
      WHERE o."contributionActId" = ca.id AND o.mode = 'ADD' AND ${countsHere}
    ) ivx ON TRUE
    WHERE ${where}
    GROUP BY ca.id, a.level, a."ladderId"`;
}

/**
 * Every ticked act's value with its tick and contribution (2026-11-30) — for a
 * catalogue migration to compare every value before and after, in its own
 * transaction. The same math as everywhere else.
 */
export function tickValuesSql(max: number): Prisma.Sql {
  return actValues(Prisma.sql`TRUE`, max, null, true);
}

/**
 * An act set `set` shows (2026-12-02, derived from the photos): linked to one of
 * its photos — or to no photo at all (it counts everywhere, flagged "no photo")
 */
function notLeftOutBy(set: Prisma.Sql): Prisma.Sql {
  return Prisma.sql` AND (NOT EXISTS (SELECT 1 FROM "ContributionActMedia" ev WHERE ev."contributionActId" = ca.id)
    OR EXISTS (SELECT 1 FROM "ContributionActMedia" ev JOIN "SetMediaItem" sm ON sm."mediaItemId" = ev."mediaItemId"
      WHERE ev."contributionActId" = ca.id AND sm."setId" = ${set}))`;
}

/**
 * Each set's intensity — the highest value of its sessions' acts it shows, or
 * Max where someone has the Max extra — for the set cards (2026-10-24); sets
 * without anything ticked are absent.
 */
export async function setIntensityPeaks(setIds: string[], max: number): Promise<Map<string, number>> {
  if (setIds.length === 0) return new Map();
  if (await usesSpheres()) {
    const rows = await prisma.$queryRaw<{ setId: string; value: number }[]>`
      SELECT ss."setId", max(v.value)::float8 AS value
      FROM "SetSession" ss
      JOIN LATERAL (
        ${sphereValues(Prisma.sql`SELECT sc.id FROM "SessionContribution" sc WHERE sc."sessionId" = ss."sessionId"`, Prisma.sql`ss."setId"`, null, null)}
        UNION ALL ${maxExtraValues(Prisma.sql`SELECT sc.id FROM "SessionContribution" sc WHERE sc."sessionId" = ss."sessionId"`, max)}
      ) v ON TRUE
      WHERE ss."setId" IN (${Prisma.join(setIds)})
      GROUP BY ss."setId"`;
    return new Map(rows.map((r) => [r.setId, r.value]));
  }
  const acts = actValues(
    Prisma.sql`ca."contributionId" IN (SELECT sc.id FROM "SessionContribution" sc WHERE sc."sessionId" = ss."sessionId")${notLeftOutBy(Prisma.sql`ss."setId"`)}`,
    max,
  );
  const rows = await prisma.$queryRaw<{ setId: string; value: number }[]>`
    SELECT ss."setId", max(v.value)::float8 AS value
    FROM "SetSession" ss
    JOIN LATERAL (
      ${acts}
      UNION ALL SELECT ${max}::float8 FROM "ContributionExtra" ce
        JOIN "IntensityExtra" ie ON ie.id = ce."extraId"
        JOIN "SessionContribution" sc ON sc.id = ce."contributionId"
        WHERE ie."isMax" AND sc."sessionId" = ss."sessionId"
    ) v ON TRUE
    WHERE ss."setId" IN (${Prisma.join(setIds)})
    GROUP BY ss."setId"`;
  return new Map(rows.map((r) => [r.setId, r.value]));
}

/** The contributions behind row `x`: a session's, its sets' sessions', a person's */
function contributionsOf(entity: TaggableEntity, x: Prisma.Sql): Prisma.Sql {
  switch (entity) {
    case "SESSION":
      return Prisma.sql`SELECT id FROM "SessionContribution" WHERE "sessionId" = ${x}`;
    case "SET":
      return Prisma.sql`SELECT sc.id FROM "SetSession" ss JOIN "SessionContribution" sc ON sc."sessionId" = ss."sessionId" WHERE ss."setId" = ${x}`;
    case "PERSON":
      return Prisma.sql`SELECT id FROM "SessionContribution" WHERE "personId" = ${x}`;
    default:
      return Prisma.sql`SELECT NULL::text WHERE FALSE`;
  }
}

const SPHERE_NAMES = ["Display", "Use", "Sexual", "Abuse"] as const;

/** Whether this tenant reads the spheres model (Setting intensity-model, ADR-0036 round 6, S5) */
async function usesSpheres(): Promise<boolean> {
  return (await getIntensityModel()) === "spheres";
}

/**
 * The cached values of photo acts (PhotoActParticipant.value) of the given contributions: within a set only acts on
 * its photos or on no photo; on one photo only its acts; within a sphere only that sphere's strands.
 */
function sphereValues(contributions: Prisma.Sql, set: Prisma.Sql | null, photo: Prisma.Sql | null, sphere: string | null): Prisma.Sql {
  return Prisma.sql`SELECT pp.value::float8 AS value FROM "PhotoActParticipant" pp
      JOIN "PhotoAct" pa ON pa.id = pp."photoActId"
      ${sphere ? Prisma.sql`JOIN "IntensityStrand" st ON st.id = pa."strandId" AND st.sphere::text = ${sphere}` : Prisma.empty}
     WHERE pp.value IS NOT NULL AND pp."contributionId" IN (${contributions})
       ${set ? Prisma.sql`AND (pa."mediaItemId" IS NULL OR EXISTS (SELECT 1 FROM "SetMediaItem" sm WHERE sm."setId" = ${set} AND sm."mediaItemId" = pa."mediaItemId"))` : Prisma.empty}
       ${photo ? Prisma.sql`AND pa."mediaItemId" = ${photo}` : Prisma.empty}`;
}

/** Max for those with the Max extra in the session — as in the acts model */
function maxExtraValues(contributions: Prisma.Sql, max: number): Prisma.Sql {
  return Prisma.sql`SELECT ${max}::float8 FROM "ContributionExtra" ce JOIN "IntensityExtra" ie ON ie.id = ce."extraId"
    WHERE ie."isMax" AND ce."contributionId" IN (${contributions})`;
}

function sphereIntensitySql(entity: TaggableEntity, p: Extract<ResolvedPredicate, { kind: "intensity" }>, x: Prisma.Sql): Prisma.Sql {
  const op = Prisma.raw(RATING_OPS.has(p.op) ? p.op : "=");
  const sphere = p.sphere ?? null;
  if (entity === "MEDIA_ITEM") {
    const all = Prisma.sql`SELECT pp2."contributionId" FROM "PhotoActParticipant" pp2 JOIN "PhotoAct" pa2 ON pa2.id = pp2."photoActId" WHERE pa2."mediaItemId" = ${x}`;
    return Prisma.sql`(SELECT max(v.value) FROM (${sphereValues(all, null, x, sphere)}) v) ${op} ${p.value}`;
  }
  const contributions = contributionsOf(entity, x);
  const values = sphereValues(contributions, entity === "SET" ? x : null, null, sphere);
  const withMax = sphere ? values : Prisma.sql`${values} UNION ALL ${maxExtraValues(contributions, p.max)}`;
  return Prisma.sql`(SELECT max(v.value) FROM (${withMax}) v) ${op} ${p.value}`;
}

/**
 * The highest intensity behind row `x`, compared: a session's (its best
 * person), a set's (its sessions'), a person's peak; an image's — the best act
 * it is evidence for. Within scenarios only acts there count; overall, Max
 * among someone's session extras makes it Max. Nothing ticked → no match.
 */
function intensitySql(entity: TaggableEntity, p: Extract<ResolvedPredicate, { kind: "intensity" }>, x: Prisma.Sql): Prisma.Sql {
  if (entity === "PROJECT" || entity === "ARCHIVE_FOLDER") return Prisma.sql`FALSE`;
  if (p.spheres) return sphereIntensitySql(entity, p, x);
  const op = Prisma.raw(RATING_OPS.has(p.op) ? p.op : "=");
  const inScenarios = p.scenarioIds ? Prisma.sql` AND a."scenarioId" IN (${Prisma.join(p.scenarioIds)})` : Prisma.empty;
  if (entity === "MEDIA_ITEM") {
    // An image's value: its act with the actlets marked on this photo only
    const acts = actValues(
      Prisma.sql`ca.id IN (SELECT "contributionActId" FROM "ContributionActMedia" WHERE "mediaItemId" = ${x})${inScenarios}`,
      p.max,
      x,
    );
    return Prisma.sql`(SELECT max(v.value) FROM (${acts}) v) ${op} ${p.value}`;
  }
  const contributions = contributionsOf(entity, x);
  // A set shows its sessions' acts, minus those it leaves out (2026-10-24)
  const shown = entity === "SET" ? notLeftOutBy(x) : Prisma.empty;
  const acts = actValues(Prisma.sql`ca."contributionId" IN (${contributions})${inScenarios}${shown}`, p.max);
  const sessionMax = p.scenarioIds
    ? Prisma.empty
    : Prisma.sql` UNION ALL SELECT ${p.max}::float8 FROM "ContributionExtra" ce JOIN "IntensityExtra" ie ON ie.id = ce."extraId"
        WHERE ie."isMax" AND ce."contributionId" IN (${contributions})`;
  return Prisma.sql`(SELECT max(v.value) FROM (${acts}${sessionMax}) v) ${op} ${p.value}`;
}

/**
 * The models (on camera, lead) behind a session or a set's sessions, each with
 * whether their intensity is rated (`rec`): an act ticked, or the Max extra
 */
function leadReview(entity: "SESSION" | "SET", x: Prisma.Sql, spheres = false): Prisma.Sql {
  const sessions =
    entity === "SESSION" ? Prisma.sql`sc."sessionId" = ${x}` : Prisma.sql`sc."sessionId" IN (SELECT "sessionId" FROM "SetSession" WHERE "setId" = ${x})`;
  return Prisma.sql`SELECT
      (${spheres
        ? Prisma.sql`EXISTS (SELECT 1 FROM "PhotoActParticipant" pp WHERE pp."contributionId" = sc.id)`
        : Prisma.sql`EXISTS (SELECT 1 FROM "ContributionAct" ca WHERE ca."contributionId" = sc.id)`}
        OR EXISTS (SELECT 1 FROM "ContributionExtra" ce JOIN "IntensityExtra" ie ON ie.id = ce."extraId"
          WHERE ce."contributionId" = sc.id AND ie."isMax")) AS rec
    FROM "SessionContribution" sc
    JOIN "ContributionRoleDefinition" rd ON rd.id = sc."roleDefinitionId"
    JOIN "ContributionRoleGroup" rg ON rg.id = rd."groupId"
    WHERE ${sessions} AND rg.kind = 'ON_CAMERA' AND rd.presence = 'LEAD'`;
}

/**
 * Where the models' intensity stands, as `sessionReview` in `src/lib/intensity.ts`:
 * rated = one of them is rated, unrated = none is. No models → neither.
 */
export function ratedSql(entity: "SESSION" | "SET", value: "unrated" | "rated", x: Prisma.Sql, spheres = false): Prisma.Sql {
  const leads = leadReview(entity, x, spheres);
  const touched = Prisma.sql`EXISTS (SELECT 1 FROM (${leads}) l WHERE l.rec)`;
  const any = Prisma.sql`EXISTS (${leads})`;
  if (value === "rated") return touched;
  return Prisma.sql`(${any} AND NOT ${touched})`;
}

/** SQL for one resolved predicate on row `x` of the entity */
export function predicateSql(entity: TaggableEntity, p: ResolvedPredicate, x: Prisma.Sql): Prisma.Sql {
  switch (p.kind) {
    case "fav":
      return entity === "PERSON"
        ? Prisma.sql`EXISTS (SELECT 1 FROM "Person" f WHERE f.id = ${x} AND f."isFavorite")`
        : Prisma.sql`EXISTS (SELECT 1 FROM "MediaItem" f WHERE f.id = ${x} AND f."isFavorite")`;
    case "untagged":
      return Prisma.sql`NOT EXISTS (${ownTagIds(entity, x)})`;
    case "workflow":
      return Prisma.sql`EXISTS (
        SELECT 1 FROM (${ownTagIds(entity, x)}) t
        JOIN tag_definition td ON td.id = t.tid
        JOIN tag_group tg ON tg.id = td."groupId"
        WHERE tg.kind = 'WORKFLOW')`;
    case "rating": {
      const op = Prisma.raw(RATING_OPS.has(p.op) ? p.op : "=");
      const table = Prisma.raw(entity === "PERSON" ? `"Person"` : `"Set"`);
      return Prisma.sql`EXISTS (SELECT 1 FROM ${table} r WHERE r.id = ${x} AND r.rating ${op} ${p.value})`;
    }
    case "person":
      return castIncludes(entity, x, Prisma.join(p.personIds));
    case "cast":
      return castIncludes(entity, x, Prisma.join(p.personIds), true);
    case "persontag":
      return castIncludes(entity, x, Prisma.sql`SELECT "personId" FROM person_tag WHERE "tagDefinitionId" IN (${Prisma.join(p.tagIds)})`);
    case "label": {
      const labels = Prisma.join(p.labelIds);
      if (entity === "SESSION") return Prisma.sql`EXISTS (SELECT 1 FROM "Session" s WHERE s.id = ${x} AND s."labelId" IN (${labels}))`;
      if (entity === "SET")
        return Prisma.sql`EXISTS (SELECT 1 FROM "Set" st JOIN "Channel" c ON c.id = st."channelId" WHERE st.id = ${x} AND c."labelId" IN (${labels}))`;
      return Prisma.sql`(
        EXISTS (SELECT 1 FROM "MediaItem" mi JOIN "Session" s ON s.id = mi."sessionId" WHERE mi.id = ${x} AND s."labelId" IN (${labels}))
        OR EXISTS (SELECT 1 FROM "SetMediaItem" smi JOIN "Set" st ON st.id = smi."setId" JOIN "Channel" c ON c.id = st."channelId"
                   WHERE smi."mediaItemId" = ${x} AND c."labelId" IN (${labels}))
      )`;
    }
    case "type":
      return entity === "SET"
        ? Prisma.sql`EXISTS (SELECT 1 FROM "Set" st WHERE st.id = ${x} AND st.type::text = ${p.value})`
        : Prisma.sql`EXISTS (SELECT 1 FROM "MediaItem" mi WHERE mi.id = ${x} AND mi."mediaType"::text = ${p.value.toUpperCase()})`;
    case "act":
      return actSql(entity, Prisma.join(p.actIds), x);
    case "actlet":
      return actletSql(entity, Prisma.join(p.actletIds), x);
    case "intensity":
      return intensitySql(entity, p, x);
    case "rated":
      return entity === "SESSION" || entity === "SET" ? ratedSql(entity, p.value, x, p.spheres) : Prisma.sql`FALSE`;
    case "tone":
      return toneSql(entity, p.value, x);
    case "archive":
      return stubSql(entity, x);
  }
}

/**
 * The archive copy is a stub (ADR-0032). A folder: its own flag. A set: its
 * confirmed archive folder carries it.
 */
export function stubSql(entity: TaggableEntity, x: Prisma.Sql): Prisma.Sql {
  if (entity === "ARCHIVE_FOLDER")
    return Prisma.sql`EXISTS (SELECT 1 FROM archive_folder af WHERE af.id = ${x} AND af."stubSince" IS NOT NULL)`;
  if (entity === "SET")
    return Prisma.sql`EXISTS (SELECT 1 FROM "ArchiveLink" al JOIN archive_folder af ON af.id = al."archiveFolderId"
      WHERE al."setId" = ${x} AND al.status = 'CONFIRMED' AND af."stubSince" IS NOT NULL)`;
  return Prisma.sql`FALSE`;
}

/**
 * Color / B&W (ADR-0041). An image: its tone. A set or session: over its
 * measured photos (cover art and videos never count) — all color, all B&W, or
 * both; one photo of the other kind makes it mixed.
 */
export function toneSql(entity: TaggableEntity, value: "color" | "bw" | "mixed", x: Prisma.Sql): Prisma.Sql {
  if (entity === "MEDIA_ITEM") {
    if (value === "mixed") return Prisma.sql`FALSE`;
    const t = value === "bw" ? "MONO" : "COLOR";
    return Prisma.sql`EXISTS (SELECT 1 FROM "MediaItem" mi WHERE mi.id = ${x} AND mi.tone::text = ${t})`;
  }
  if (entity !== "SET" && entity !== "SESSION") return Prisma.sql`FALSE`;
  const has = (t: "MONO" | "COLOR") =>
    entity === "SET"
      ? Prisma.sql`EXISTS (SELECT 1 FROM "SetMediaItem" smi JOIN "MediaItem" mi ON mi.id = smi."mediaItemId"
          WHERE smi."setId" = ${x} AND mi."mediaType" = 'PHOTO' AND ${photoSql("mi")} AND mi.tone::text = ${t})`
      : Prisma.sql`EXISTS (SELECT 1 FROM "MediaItem" mi
          WHERE mi."sessionId" = ${x} AND mi."mediaType" = 'PHOTO' AND ${photoSql("mi")} AND mi.tone::text = ${t})`;
  if (value === "bw") return Prisma.sql`(${has("MONO")} AND NOT ${has("COLOR")})`;
  if (value === "color") return Prisma.sql`(${has("COLOR")} AND NOT ${has("MONO")})`;
  return Prisma.sql`(${has("MONO")} AND ${has("COLOR")})`;
}
