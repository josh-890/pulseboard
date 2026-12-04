import { prisma } from "@/lib/db";
import { buildUrl } from "@/lib/media-url";
import { normalizeForSearch } from "@/lib/normalize";
import { getHeadshotsForPersons } from "@/lib/services/media-service";
import type { RelationshipType } from "@/generated/prisma/client";
import type { TxClient } from "./cascade-helpers";
import { buildContactSearchNorm } from "@/lib/services/contact-service";
import { rebuildSetParticipantsFromContributions } from "@/lib/services/contribution-service";
import { contributorKindForRoleGroup } from "@/lib/services/session-contributors";

// ── Held work co-occurrence ─────────────────────────────────────────────────
// Computed (not stored): people who actually share a Set with the subject —
// **proven by the set, not a co-model list**. Includes both promoted Sets
// (SetParticipant) and not-yet-promoted staged Sets (StagingSet.participantIcgIds,
// resolved to Persons). Staged co-participants who aren't curated Persons yet are
// not shown here (they live in the Contacts register).

export type PersonCoOccurrence = {
  personId: string;
  commonAlias: string | null;
  icgId: string;
  sharedSetCount: number; // promoted + staged
  promotedCount: number;
  stagedCount: number;
  avatarUrl: string | null;
  focalX: number | null;
  focalY: number | null;
};

export async function getPersonCoOccurrence(personId: string): Promise<PersonCoOccurrence[]> {
  const personSel = {
    id: true,
    icgId: true,
    aliases: { where: { isCommon: true }, take: 1, select: { name: true } },
  } as const;

  type Entry = { id: string; icgId: string; commonAlias: string | null; promoted: Set<string>; staged: Set<string> };
  const byPerson = new Map<string, Entry>();
  const ensure = (p: { id: string; icgId: string; aliases: { name: string }[] }): Entry => {
    let e = byPerson.get(p.id);
    if (!e) {
      e = { id: p.id, icgId: p.icgId, commonAlias: p.aliases[0]?.name ?? null, promoted: new Set(), staged: new Set() };
      byPerson.set(p.id, e);
    }
    return e;
  };

  // Promoted Sets (real SetParticipant rows).
  const mine = await prisma.setParticipant.findMany({ where: { personId }, select: { setId: true } });
  const setIds = [...new Set(mine.map((m) => m.setId))];
  if (setIds.length > 0) {
    const others = await prisma.setParticipant.findMany({
      where: { setId: { in: setIds }, personId: { not: personId } },
      select: { setId: true, person: { select: personSel } },
    });
    for (const o of others) ensure(o.person).promoted.add(o.setId);
  }

  // Staged Sets (not yet promoted) — co-occurrence is proven by the staged set.
  const self = await prisma.person.findUnique({ where: { id: personId }, select: { icgId: true } });
  if (self?.icgId) {
    const staged = await prisma.stagingSet.findMany({
      where: { participantIcgIds: { has: self.icgId }, status: { in: ["PENDING", "REVIEWING", "APPROVED"] } },
      select: { id: true, participantIcgIds: true },
    });
    const otherIcgs = [...new Set(staged.flatMap((s) => s.participantIcgIds).filter((i) => i && i !== self.icgId))];
    if (otherIcgs.length > 0) {
      const persons = await prisma.person.findMany({ where: { icgId: { in: otherIcgs } }, select: personSel });
      const personByIcg = new Map(persons.map((p) => [p.icgId, p]));
      for (const s of staged) {
        for (const icg of new Set(s.participantIcgIds)) {
          if (!icg || icg === self.icgId) continue;
          const p = personByIcg.get(icg);
          if (p) ensure(p).staged.add(s.id);
        }
      }
    }
  }

  // Real avatar (Headshot representative, ADR-0016) for each co-person — falls
  // back to a letter avatar in the UI when a person has none.
  const headshots = await getHeadshotsForPersons([...byPerson.keys()]);

  return [...byPerson.values()]
    .map((e) => {
      const h = headshots.get(e.id);
      return {
        personId: e.id,
        icgId: e.icgId,
        commonAlias: e.commonAlias,
        promotedCount: e.promoted.size,
        stagedCount: e.staged.size,
        sharedSetCount: e.promoted.size + e.staged.size,
        avatarUrl: h?.thumbUrl ?? null,
        focalX: h?.focalX ?? null,
        focalY: h?.focalY ?? null,
      };
    })
    .sort((a, b) => b.sharedSetCount - a.sharedSetCount);
}

// ── Connections tab data ─────────────────────────────────────────────────────

export type ConnectionCounterpart =
  | { kind: "person"; id: string; name: string; icgId: string | null; avatarUrl: string | null; focalX: number | null; focalY: number | null }
  | { kind: "ref"; id: string; name: string; icgId: string | null };

export type PersonalRelationshipRow = {
  id: string;
  roleLabel: string; // role.name from this person's side, role.inverseName from the other
  roleSlug: string; // stable role identity for distinct rendering (e.g. "twin" vs "sibling")
  category: RelationshipType;
  counterpart: ConnectionCounterpart;
  note: string | null;
};

export type ClaimedRow = {
  id: string;
  counterpart: ConnectionCounterpart;
  direction: "outgoing" | "incoming"; // this person claimed it / someone claimed it about them
};

export type ConnectionsData = {
  personal: PersonalRelationshipRow[];
  workHeld: PersonCoOccurrence[];
  claimed: ClaimedRow[];
};

type PersonLite = {
  id: string;
  icgId: string;
  aliases: { name: string }[];
};
type HeadshotLite = { thumbUrl: string; focalX: number | null; focalY: number | null };
function personCounterpart(p: PersonLite, headshots: Map<string, HeadshotLite>): ConnectionCounterpart {
  const h = headshots.get(p.id);
  return {
    kind: "person",
    id: p.id,
    name: p.aliases[0]?.name ?? p.icgId,
    icgId: p.icgId,
    avatarUrl: h?.thumbUrl ?? null,
    focalX: h?.focalX ?? null,
    focalY: h?.focalY ?? null,
  };
}
function refCounterpart(r: { id: string; name: string; icgId: string | null }): ConnectionCounterpart {
  return { kind: "ref", id: r.id, name: r.name, icgId: r.icgId };
}

export async function getConnectionsForPerson(personId: string): Promise<ConnectionsData> {
  const personSelect = {
    id: true,
    icgId: true,
    aliases: { where: { isCommon: true }, take: 1, select: { name: true } },
  } as const;

  const [rels, claimsOut, claimsIn, workHeld] = await Promise.all([
    prisma.personRelationship.findMany({
      where: { OR: [{ personId }, { toPersonId: personId }] },
      include: {
        role: true,
        person: { select: personSelect },
        toPerson: { select: personSelect },
        toRef: { select: { id: true, name: true, icgId: true } },
      },
    }),
    prisma.claimedCollaboration.findMany({
      where: { subjectPersonId: personId },
      include: { counterpartPerson: { select: personSelect }, counterpartRef: { select: { id: true, name: true, icgId: true } } },
    }),
    prisma.claimedCollaboration.findMany({
      where: { counterpartPersonId: personId },
      include: { subjectPerson: { select: personSelect } },
    }),
    getPersonCoOccurrence(personId),
  ]);

  // Avatars (Headshot representative) for every Person counterpart across all
  // three sections, so "Personal", "Mentioned" and the graph can show real images.
  const counterpartIds = new Set<string>();
  for (const r of rels) {
    counterpartIds.add(r.personId);
    if (r.toPersonId) counterpartIds.add(r.toPersonId);
  }
  for (const c of claimsOut) if (c.counterpartPersonId) counterpartIds.add(c.counterpartPersonId);
  for (const c of claimsIn) counterpartIds.add(c.subjectPersonId);
  counterpartIds.delete(personId);
  const cpHeadshots = await getHeadshotsForPersons([...counterpartIds]);

  const personal: PersonalRelationshipRow[] = rels.map((r) => {
    const isFrom = r.personId === personId;
    const counterpart: ConnectionCounterpart = isFrom
      ? r.toPerson
        ? personCounterpart(r.toPerson, cpHeadshots)
        : refCounterpart(r.toRef!)
      : personCounterpart(r.person, cpHeadshots);
    return {
      id: r.id,
      roleLabel: isFrom ? r.role.name : r.role.inverseName,
      roleSlug: r.role.slug,
      category: r.role.category,
      counterpart,
      note: r.label ?? r.context,
    };
  });

  // Claimed = "worked-with" assertions NOT already proven by a held/staged set.
  // A counterpart who shares a real set (workHeld) is shown under Work instead, and
  // each counterpart appears once even if claimed reciprocally (A→B and B→A).
  const heldPersonIds = new Set(workHeld.map((w) => w.personId));
  const claimedByKey = new Map<string, ClaimedRow>();
  const addClaim = (id: string, direction: "outgoing" | "incoming", counterpart: ConnectionCounterpart) => {
    if (counterpart.kind === "person" && heldPersonIds.has(counterpart.id)) return; // proven → Work
    const key = `${counterpart.kind}:${counterpart.id}`;
    if (!claimedByKey.has(key)) claimedByKey.set(key, { id, direction, counterpart });
  };
  for (const c of claimsOut) {
    addClaim(c.id, "outgoing", c.counterpartPerson ? personCounterpart(c.counterpartPerson, cpHeadshots) : refCounterpart(c.counterpartRef!));
  }
  for (const c of claimsIn) {
    addClaim(c.id, "incoming", personCounterpart(c.subjectPerson, cpHeadshots));
  }
  const claimed: ClaimedRow[] = [...claimedByKey.values()];

  return { personal, workHeld, claimed };
}

export async function getRelationshipRoles() {
  return prisma.relationshipRole.findMany({ orderBy: { sortOrder: "asc" } });
}

// ── Relationship authoring ───────────────────────────────────────────────────

export type CreateRelationshipInput = {
  personId: string;
  roleId: string;
  /** Exactly one of these three identifies the counterpart. */
  counterpartPersonId?: string;
  counterpartRefId?: string;
  newRefName?: string; // create a name-only Contact (e.g. a non-industry contact)
  note?: string;
};

export async function createRelationship(input: CreateRelationshipInput): Promise<{ id: string }> {
  return prisma.$transaction(async (tx) => {
    const toPersonId = input.counterpartPersonId ?? null;
    let toRefId = input.counterpartRefId ?? null;

    if (!toPersonId && !toRefId && input.newRefName?.trim()) {
      const name = input.newRefName.trim();
      const ref = await tx.contact.create({
        // Created by hand: the user named her (ADR-0038) — no file or import renames her
        data: {
          name,
          nameNorm: normalizeForSearch(name),
          searchNorm: buildContactSearchNorm({ name }),
          source: "manual",
          nameSetByUser: true,
        },
      });
      toRefId = ref.id;
    }
    if (!toPersonId && !toRefId) throw new Error("No counterpart specified");
    if (toPersonId && toPersonId === input.personId) {
      throw new Error("A person cannot be related to themselves");
    }

    const rel = await tx.personRelationship.create({
      data: {
        personId: input.personId,
        toPersonId,
        toRefId,
        roleId: input.roleId,
        source: "manual",
        label: input.note?.trim() || null,
      },
    });
    return { id: rel.id };
  });
}

export async function deleteRelationship(id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.relationshipEvent.deleteMany({ where: { relationshipId: id } });
    await tx.personRelationship.delete({ where: { id } });
  });
}

// ── Contacts register ────────────────────────────────────────────────────────

export type ContactRow = {
  id: string;
  icgId: string | null;
  name: string;
  /** Lookup aids from her catalogue file (ADR-0038) — tell namesakes apart */
  birthYear: number | null;
  nationality: string | null;
  thumbUrl: string | null;
  note: string | null;
  ignoredAt: Date | null;
  claimCount: number;
  relationshipCount: number;
  mentionCount: number;
  /** Archive folders confirmed as this person — evidence the register would otherwise miss. */
  archiveFolderCount: number;
  /**
   * A face, from the catalogue portrait.
   *
   * NOT `Contact.thumbUrl`. That is a URL on the source site
   * (`static.thenude.com`), and the site is hotlink-protected: it answers 200 to
   * a request with no `Referer` and **403 to a browser**, which always sends one.
   * All 1,376 stored thumbnails are therefore undisplayable — rendering them
   * produces a broken-image icon, which is worse than initials. The field stays
   * as import provenance; it is not a rendering source.
   */
  avatarUrl: string | null;
  // Approved, archive-linked staging sets where THIS contact is the only
  // not-yet-curated participant — adding it unlocks that many sets for promotion.
  unlocksSetCount: number;
  subjects: string[]; // sample of subjects who mention this person
  /** Her catalogue file is stored — the row offers Develop (the full import), not a bare Add as Person */
  hasCatalogueFile: boolean;
};

// Map icgId → number of APPROVED, CONFIRMED-archive-linked staging sets where
// that icgId is the single participant without a curated Person (the sole
// blocker to promotion). Participant "known-ness" is derived live from Person,
// not the (possibly stale) participantStatuses cache.
async function computeUnlockCounts(): Promise<Map<string, number>> {
  const sets = await prisma.stagingSet.findMany({
    where: { status: "APPROVED", archiveLinks: { some: { status: "CONFIRMED" } } },
    select: { participantIcgIds: true },
  });
  if (sets.length === 0) return new Map();

  const allIcgs = [...new Set(sets.flatMap((s) => s.participantIcgIds).filter(Boolean))];
  const known = new Set(
    (await prisma.person.findMany({ where: { icgId: { in: allIcgs } }, select: { icgId: true } })).map(
      (p) => p.icgId,
    ),
  );

  const counts = new Map<string, number>();
  for (const s of sets) {
    const unknown = [...new Set(s.participantIcgIds.filter(Boolean))].filter((icg) => !known.has(icg));
    if (unknown.length === 1) {
      counts.set(unknown[0], (counts.get(unknown[0]) ?? 0) + 1);
    }
  }
  return counts;
}

export const CONTACTS_PAGE_SIZE = 50;

const contactInclude = {
  // `attributions` counts archive folders confirmed as this person (plan slice 5/6).
  // Without it a contact created purely by archive confirmation reads as "0
  // mentions" — an empty row with no visible reason to exist, even when it is one
  // of the best-evidenced identities in the register.
  _count: { select: { claims: true, relationshipsTo: true, attributions: true } },
  claims: {
    take: 3,
    include: {
      subjectPerson: { select: { aliases: { where: { isCommon: true }, take: 1, select: { name: true } } } },
    },
  },
} as const;

type ContactWithCounts = {
  id: string;
  icgId: string | null;
  name: string;
  birthYear: number | null;
  nationality: string | null;
  portraitKey: string | null;
  thumbUrl: string | null;
  note: string | null;
  ignoredAt: Date | null;
  _count: { claims: number; relationshipsTo: number; attributions: number };
  claims: { subjectPerson: { aliases: { name: string }[] } }[];
};

function buildContactRow(r: ContactWithCounts, unlock: number): ContactRow {
  return {
    id: r.id,
    icgId: r.icgId,
    name: r.name,
    birthYear: r.birthYear,
    nationality: r.nationality,
    thumbUrl: r.thumbUrl,
    note: r.note,
    ignoredAt: r.ignoredAt,
    claimCount: r._count.claims,
    relationshipCount: r._count.relationshipsTo,
    mentionCount: r._count.claims + r._count.relationshipsTo,
    archiveFolderCount: r._count.attributions,
    // A portrait the user chose wins; else withCatalogueFacts fills it in.
    avatarUrl: r.portraitKey ? buildUrl(r.portraitKey) : null,
    unlocksSetCount: unlock,
    hasCatalogueFile: false, // withCatalogueFacts fills it in
    subjects: r.claims.map((c) => c.subjectPerson.aliases[0]?.name).filter((n): n is string => !!n),
  };
}

// Defensive: drop any contact whose ICG-ID already belongs to a curated Person
// (a stale orphan that should have been reconciled away). Bounded by the page.
async function takenIcgIdSet(refs: { icgId: string | null }[]): Promise<Set<string>> {
  const icgIds = refs.map((r) => r.icgId).filter((v): v is string => !!v);
  if (!icgIds.length) return new Set();
  return new Set(
    (await prisma.person.findMany({ where: { icgId: { in: icgIds } }, select: { icgId: true } })).map((p) => p.icgId),
  );
}

function contactSearchWhere(q?: string, includeIgnored?: boolean) {
  const t = q?.trim();
  return {
    ...(includeIgnored ? {} : { ignoredAt: null }),
    // searchNorm holds name, AKA, channel aliases and ICG-ID (trigram index);
    // name and ICG-ID stay for Contacts written before it existed
    ...(t
      ? {
          OR: [
            { searchNorm: { contains: normalizeForSearch(t) } },
            { name: { contains: t, mode: "insensitive" as const } },
            { icgId: { contains: t, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
}


/**
 * Give each contact a face from the catalogue portraits, and say whether her
 * catalogue file is stored.
 *
 * The only source: `Contact.thumbUrl` points at the source site and is
 * hotlink-protected, so it cannot render in a browser at all. Our own portraits
 * cover 1,378 of 1,383 contacts; the remaining five fall back to initials, which
 * is honest — we have no picture of them.
 *
 * Batched per page: two queries for the whole list, not one per row.
 */
async function withCatalogueFacts(rows: ContactRow[]): Promise<ContactRow[]> {
  const icgIds = rows.map((r) => r.icgId).filter((v): v is string => !!v);
  if (icgIds.length === 0) return rows;
  const missing = rows.filter((r) => !r.avatarUrl && r.icgId).map((r) => r.icgId!);

  const [portraits, files] = await Promise.all([
    missing.length
      ? prisma.catalogueAvatar.findMany({
          where: { icgId: { in: missing }, key: { not: null } },
          select: { icgId: true, key: true },
        })
      : [],
    // Same test as hasCatalogueFile — a Contact with a stored file is developed
    // through the import (2026-11-09: "Add as Person" here made an empty Person)
    prisma.catalogueFolder.findMany({
      where: { icgId: { in: icgIds }, goneAt: null, fileKey: { not: null }, newestFile: { not: null } },
      select: { icgId: true },
    }),
  ]);
  const byIcg = new Map(portraits.map((p) => [p.icgId, p.key!]));
  const withFile = new Set(files.map((f) => f.icgId));
  return rows.map((r) => ({
    ...r,
    avatarUrl: r.avatarUrl ?? (r.icgId && byIcg.has(r.icgId) ? buildUrl(byIcg.get(r.icgId)!) : null),
    hasCatalogueFile: !!r.icgId && withFile.has(r.icgId),
  }));
}

// Priority head: contacts that unlock ≥1 approved+archive set, ranked by impact.
// Bounded by the staging sets (small), independent of total contact count.
export async function getUnlockingContacts(opts: { q?: string; includeIgnored?: boolean } = {}): Promise<ContactRow[]> {
  const unlock = await computeUnlockCounts();
  if (unlock.size === 0) return [];
  const refs = await prisma.contact.findMany({
    where: { ...contactSearchWhere(opts.q, opts.includeIgnored), icgId: { in: [...unlock.keys()] } },
    include: contactInclude,
  });
  const taken = await takenIcgIdSet(refs);
  return (await withCatalogueFacts(
    refs
      .filter((r) => !(r.icgId && taken.has(r.icgId)))
      .map((r) => buildContactRow(r, r.icgId ? (unlock.get(r.icgId) ?? 0) : 0)),
  ))
    .sort(
      (a, b) =>
        b.unlocksSetCount - a.unlocksSetCount ||
        b.mentionCount - a.mentionCount ||
        b.archiveFolderCount - a.archiveFolderCount ||
        a.name.localeCompare(b.name),
    );
}

// Paginated tail: all other contacts, name-sorted, server-paginated by offset.
// `excludeIds` is the priority-head contact ids (excluded by id so name-only
// contacts — null icgId — are not dropped by an icgId filter).
export async function getContactsPage(opts: {
  q?: string;
  includeIgnored?: boolean;
  offset?: number;
  limit?: number;
  excludeIds?: string[];
}): Promise<{ rows: ContactRow[]; nextOffset: number | null; total: number }> {
  const offset = opts.offset ?? 0;
  const limit = opts.limit ?? CONTACTS_PAGE_SIZE;
  const where = {
    ...contactSearchWhere(opts.q, opts.includeIgnored),
    ...(opts.excludeIds?.length ? { id: { notIn: opts.excludeIds } } : {}),
  };
  const [refs, total] = await Promise.all([
    prisma.contact.findMany({
      where,
      include: contactInclude,
      orderBy: [{ nameNorm: "asc" }, { id: "asc" }],
      skip: offset,
      take: limit + 1,
    }),
    prisma.contact.count({ where }),
  ]);
  const hasMore = refs.length > limit;
  const pageRefs = hasMore ? refs.slice(0, limit) : refs;
  const taken = await takenIcgIdSet(pageRefs);
  const rows = await withCatalogueFacts(
    pageRefs.filter((r) => !(r.icgId && taken.has(r.icgId))).map((r) => buildContactRow(r, 0)),
  );
  return { rows, nextOffset: hasMore ? offset + limit : null, total };
}

export async function countActiveContacts(): Promise<number> {
  return prisma.contact.count({ where: { ignoredAt: null } });
}

export async function setContactIgnored(refId: string, ignored: boolean): Promise<void> {
  await prisma.contact.update({
    where: { id: refId },
    data: { ignoredAt: ignored ? new Date() : null },
  });
}

// ── Reconciliation ──────────────────────────────────────────────────────────
// When a Person gains an ICG-ID matching a Contact (import or manual add), the
// ref's edges repoint to the Person and the ref is retired. Deterministic —
// keyed by the canonical ICG-ID, never fuzzy. Must run inside a transaction.

/** `setsJoined`: sets credited to the Contact that entered the Person's career */
export type ReconcileResult = { reconciled: boolean; refId?: string; setsJoined?: number };

// Retire a Contact by ICG-ID: when a curated Person appears with the ref's
// ICG-ID, repoint its edges and delete it. Exact-match only.
export async function reconcileContacts(
  tx: TxClient,
  icgId: string,
  personId: string,
): Promise<ReconcileResult> {
  if (!icgId) return { reconciled: false };
  const ref = await tx.contact.findUnique({ where: { icgId } });
  if (!ref) return { reconciled: false };
  const setsJoined = await repointContactToPerson(tx, ref.id, personId);
  return { reconciled: true, refId: ref.id, setsJoined };
}

// Manual variant: link a specific ref (e.g. a name-only one, or a mismatch) to
// a user-chosen Person, repointing its edges and deleting it.
export async function linkContactToPerson(
  tx: TxClient,
  refId: string,
  personId: string,
): Promise<ReconcileResult> {
  const ref = await tx.contact.findUnique({ where: { id: refId } });
  if (!ref) return { reconciled: false };
  const setsJoined = await repointContactToPerson(tx, ref.id, personId);
  return { reconciled: true, refId: ref.id, setsJoined };
}

async function repointContactToPerson(tx: TxClient, refId: string, personId: string): Promise<number> {
  // Repoint claimed collaborations (subject ↔ ref) → (subject ↔ person),
  // dropping self-claims and merging into any pre-existing person-keyed claim.
  const claims = await tx.claimedCollaboration.findMany({ where: { counterpartRefId: refId } });
  for (const c of claims) {
    if (c.subjectPersonId === personId) {
      await tx.claimedCollaboration.delete({ where: { id: c.id } });
      continue;
    }
    const existing = await tx.claimedCollaboration.findUnique({
      where: {
        subjectPersonId_counterpartPersonId: {
          subjectPersonId: c.subjectPersonId,
          counterpartPersonId: personId,
        },
      },
    });
    if (existing) {
      await tx.claimedCollaboration.delete({ where: { id: c.id } });
    } else {
      await tx.claimedCollaboration.update({
        where: { id: c.id },
        data: { counterpartRefId: null, counterpartPersonId: personId },
      });
    }
  }

  // Repoint manual relationships (from ↔ ref) → (from ↔ person), same rules.
  const rels = await tx.personRelationship.findMany({ where: { toRefId: refId } });
  for (const rel of rels) {
    if (rel.personId === personId) {
      await tx.personRelationship.delete({ where: { id: rel.id } });
      continue;
    }
    const existing = await tx.personRelationship.findUnique({
      where: {
        personId_toPersonId_roleId: {
          personId: rel.personId,
          toPersonId: personId,
          roleId: rel.roleId,
        },
      },
    });
    if (existing) {
      await tx.personRelationship.delete({ where: { id: rel.id } });
    } else {
      await tx.personRelationship.update({
        where: { id: rel.id },
        data: { toRefId: null, toPersonId: personId },
      });
    }
  }

  // Repoint set credits (plan slice 2). A credit pinned to this contact carried
  // the ICG-ID through promotion precisely so this moment could resolve it — the
  // person now exists, so the credit becomes a resolved person credit.
  //
  // This MUST run before the delete below. The FK is onDelete: SetNull, so
  // skipping it would not fail loudly; it would silently strip the credit back to
  // a bare name — reintroducing the exact bug this slice removes.
  const credits = await tx.setCreditRaw.findMany({
    where: { resolvedContactId: refId },
    select: { setId: true, rawName: true, roleDefinitionId: true, roleDefinition: { select: { group: { select: { kind: true } } } } },
  });
  await tx.setCreditRaw.updateMany({
    where: { resolvedContactId: refId },
    data: { resolvedContactId: null, resolvedPersonId: personId, resolutionStatus: "RESOLVED" },
  });
  const setsJoined = credits.length ? await joinCreditedSets(tx, personId, credits) : 0;

  // Repoint archive attributions (plan slice 5), for exactly the same reason and
  // with exactly the same trap: the FK is onDelete: SetNull, so omitting this
  // would not fail — it would quietly leave the attribution pointing at nobody
  // while its ICG-ID still says who it is. This is the moment the archive's
  // "which folders are whose" becomes person-keyed.
  await tx.archiveFolderAttribution.updateMany({
    where: { contactId: refId },
    data: { contactId: null, personId },
  });

  // No edges reference the ref any more — retire it.
  await tx.contact.delete({ where: { id: refId } });
  return setsJoined;
}

type ContactCredit = {
  setId: string;
  rawName: string;
  roleDefinitionId: string | null;
  roleDefinition: { group: { kind: string } } | null;
};

// ADR-0038 D2.3: a set credited to her by ICG-ID (the credit was pinned to her
// Contact) joins her career once she is a Person — a contribution on every
// session of the set, as resolveCreditRaw makes it, then the participant cache.
// Role from the credit; a Contact credit carries none at promotion, so it is a
// model credit. Name-only credits never reach here: they had no Contact.
async function joinCreditedSets(tx: TxClient, personId: string, credits: ContactCredit[]): Promise<number> {
  const modelRoleId = credits.some((c) => !c.roleDefinitionId)
    ? (await tx.contributionRoleDefinition.findFirst({ where: { slug: "model" }, select: { id: true } }))?.id ?? null
    : null;
  const aliases = await tx.personAlias.findMany({ where: { personId }, select: { id: true, nameNorm: true } });
  const joined = new Set<string>();
  for (const c of credits) {
    // Behind-camera credits resolve to an Artist, never a Person (ADR-0021)
    if (c.roleDefinition && contributorKindForRoleGroup(c.roleDefinition.group.kind) === "artist") continue;
    const roleDefinitionId = c.roleDefinitionId ?? modelRoleId;
    if (!roleDefinitionId) continue;
    const links = await tx.setSession.findMany({ where: { setId: c.setId }, select: { sessionId: true } });
    if (!links.length) continue;
    const norm = normalizeForSearch(c.rawName);
    const aliasId = aliases.find((a) => a.nameNorm === norm)?.id ?? null;
    for (const link of links) {
      await tx.sessionContribution.upsert({
        where: { sessionId_personId_roleDefinitionId: { sessionId: link.sessionId, personId, roleDefinitionId } },
        create: {
          sessionId: link.sessionId,
          personId,
          roleDefinitionId,
          creditNameOverride: c.rawName,
          confidence: "CONFIRMED",
          confidenceSource: "CREDIT_MATCH",
          confirmedAt: new Date(),
          resolvedAliasId: aliasId,
        },
        update: {},
      });
    }
    joined.add(c.setId);
  }
  for (const setId of joined) await rebuildSetParticipantsFromContributions(tx, setId);
  return joined.size;
}

/** A family bond in the set hero's cast rail (2026-12-03) */
export type CastBondKind = "twin" | "sibling" | "parent" | "relative";
/** `parent`: for a parent bond, which of the two is the parent (the Connections read "B · Parent" = B is the parent) */
export type CastBond = { a: string; b: string; kind: CastBondKind; women: boolean; parent?: string };

const BOND_OF_SLUG: Record<string, CastBondKind> = { twin: "twin", sibling: "sibling", parent: "parent", child: "parent", relative: "relative" };
const BOND_RANK: CastBondKind[] = ["twin", "sibling", "parent", "relative"];

/**
 * Family bonds among a cast shown in the hero (2026-12-03): pairs recorded in
 * the Connections as Twin, Sibling, Parent / Child or Relative — each pair once,
 * the closest bond where several are recorded. `women`: both are women.
 */
export async function getCastBonds(personIds: string[]): Promise<CastBond[]> {
  if (personIds.length < 2) return [];
  const rows = await prisma.personRelationship.findMany({
    where: { personId: { in: personIds }, toPersonId: { in: personIds }, role: { slug: { in: Object.keys(BOND_OF_SLUG) } } },
    select: { personId: true, toPersonId: true, role: { select: { slug: true } }, person: { select: { sexAtBirth: true } }, toPerson: { select: { sexAtBirth: true } } },
  });
  const byPair = new Map<string, CastBond>();
  for (const r of rows) {
    if (!r.toPersonId || r.toPersonId === r.personId) continue;
    const kind = BOND_OF_SLUG[r.role.slug]!;
    const key = [r.personId, r.toPersonId].sort().join("|");
    const had = byPair.get(key);
    if (had && BOND_RANK.indexOf(had.kind) <= BOND_RANK.indexOf(kind)) continue;
    const parent = r.role.slug === "parent" ? r.toPersonId : r.role.slug === "child" ? r.personId : undefined;
    byPair.set(key, { a: r.personId, b: r.toPersonId, kind, women: r.person.sexAtBirth === "female" && r.toPerson?.sexAtBirth === "female", parent });
  }
  return [...byPair.values()].sort((x, y) => BOND_RANK.indexOf(x.kind) - BOND_RANK.indexOf(y.kind));
}
