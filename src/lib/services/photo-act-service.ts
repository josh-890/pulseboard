import { prisma } from "@/lib/db";
import { recomputeSphereValues } from "@/lib/services/photo-act-value-service";
import type { Prisma } from "@/generated/prisma/client";
import { OPENINGS, rolesOpen, type Opening, type PhotoActRoleName } from "@/lib/intensity-spheres";
import { parseConditions } from "@/lib/modifier-conditions";

// A rated act (ADR-0036 round 6, S1): one pass of the rating card — a transaction on a photo, with the women in it
// and their roles, the men (by M-position), the modifiers and, in a penetration, what fills each opening. Written
// whole in one transaction and checked against the strand's role schema and the step's role cells.

export type PhotoActInput = {
  sessionId: string;
  /** null: a session-level act without a photo */
  mediaItemId: string | null;
  strandId: string;
  /** null only for an OPENINGS strand */
  stepId: string | null;
  participants: { contributionId: string; role: PhotoActRoleName; placeStepId?: string | null; optionIds?: string[] }[];
  /** M-positions of the men in this act */
  men: number[];
  optionIds: string[];
  /** contributionId: a woman of the act penetrating with the object — a strap-on (2026-12-08) */
  fills?: { opening: Opening; manPosition?: number | null; fillingId?: string | null; objectId?: string | null; contributionId?: string | null }[];
  /** The object used, on a strand whose means is a catalogue object */
  objectId?: string | null;
  exposure?: number | null;
  details?: number | null;
  exposureChecked?: boolean;
  abuseStepId?: string | null;
  dehumanising?: boolean;
  mouthDeep?: boolean;
  /** The sentences — who · action · where (person + site) · with what — on a strand that reads them (2026-12-09) */
  contacts?: PhotoActContactInput[];
  /** Several partners one after another: how many (≥ 2), or null */
  inTurn?: number | null;
  /** The preset it was set from (2026-12-10); null when it no longer matches one */
  presetId?: string | null;
};
/** A person in a contact: a woman of the act by contribution, or a man by M-position */
export type ContactPersonInput = { contributionId: string } | { manPosition: number };
export type PhotoActContactInput = {
  actor: ContactPersonInput;
  target: ContactPersonInput;
  siteId: string;
  actionId: string;
  objectId?: string | null;
  instrument?: string | null;
  extraOptionIds?: string[];
};

export class PhotoActError extends Error {}
const fail = (msg: string): never => {
  throw new PhotoActError(msg);
};

async function validate(db: Prisma.TransactionClient, input: PhotoActInput) {
  const session = await db.session.findUnique({ where: { id: input.sessionId }, select: { id: true, menOnCamera: true } });
  if (!session) fail("Session not found");
  if (input.mediaItemId) {
    const m = await db.mediaItem.findUnique({ where: { id: input.mediaItemId }, select: { sessionId: true } });
    if (!m || m.sessionId !== input.sessionId) fail("The photo does not belong to the session");
  }
  const strand = await db.intensityStrand.findUnique({
    where: { id: input.strandId },
    include: { steps: true, modifiers: { include: { options: { select: { id: true, needsMen: true } } } } },
  });
  if (!strand) return fail("Strand not found");

  // People: women are the participants (contributions of this session), men their M-positions
  if (!input.participants.length) fail("Choose who takes part");
  const contribIds = input.participants.map((p) => p.contributionId);
  if (new Set(contribIds).size !== contribIds.length) fail("A woman is chosen twice");
  const contribs = await db.sessionContribution.findMany({ where: { id: { in: contribIds } }, select: { id: true, sessionId: true } });
  if (contribs.length !== contribIds.length || contribs.some((c) => c.sessionId !== input.sessionId)) fail("A participant is not in the session");
  if (new Set(input.men).size !== input.men.length || input.men.some((n) => !Number.isInteger(n) || n < 1)) fail("Men are M-positions 1, 2 …");
  if (session!.menOnCamera != null && input.men.some((n) => n > session!.menOnCamera!)) fail(`The session has ${session!.menOnCamera} men on camera`);
  const women = input.participants.length, men = input.men.length, others = women + men - 1;
  if (strand.minWomen != null && women < strand.minWomen) fail(`${strand.name} needs ${strand.minWomen} woman/women`);
  if (strand.maxWomen != null && women > strand.maxWomen) fail(`${strand.name} takes at most ${strand.maxWomen} woman/women`);
  if (strand.minMen != null && men < strand.minMen) fail(`${strand.name} needs a man`);
  if (strand.minOthers != null && others < strand.minOthers) fail(`${strand.name} needs another person`);

  // Step and roles
  let step = null as (typeof strand.steps)[number] | null;
  if (strand.kind === "OPENINGS" && strand.usesContacts) {
    if (input.stepId) step = strand.steps.find((s) => s.id === input.stepId) ?? fail("The step is not of this strand");
    if (input.participants.some((p) => p.role !== "RECEIVES" && p.role !== "GIVES")) fail("In a penetration she receives or gives");
  } else if (strand.kind === "OPENINGS") {
    if (input.stepId) step = strand.steps.find((s) => s.id === input.stepId) ?? fail("The step is not of this strand");
    // one receives; a woman who gives penetrates with a strap-on (2026-12-08)
    const strapOn = new Set((input.fills ?? []).flatMap((f) => (f.contributionId ? [f.contributionId] : [])));
    if (input.participants.filter((p) => p.role === "RECEIVES").length !== 1) fail("In a penetration one woman receives");
    for (const p of input.participants) {
      if (p.role === "GIVES" && !strapOn.has(p.contributionId)) fail("A woman who gives fills an opening with a strap-on");
      if (p.role !== "RECEIVES" && p.role !== "GIVES") fail("In a penetration she receives or gives");
    }
  } else {
    if (!input.stepId) fail("Choose a step");
    step = strand.steps.find((s) => s.id === input.stepId) ?? fail("The step is not of this strand");
    const open = rolesOpen(step!, others, { selfWithOthers: strand.sphere === "DISPLAY" || strand.sphere === "ABUSE" });
    for (const p of input.participants) if (!open.includes(p.role)) fail(`${p.role.toLowerCase()} is not possible on ${step!.name} with these people`);
    if (strand.kind === "PLACES") {
      for (const p of input.participants) if (p.placeStepId && !strand.steps.some((s) => s.id === p.placeStepId)) fail("The place is not of this strand");
    } else if (input.participants.some((p) => p.placeStepId)) fail("A place belongs to a Finish");
  }

  // Modifiers
  const optionOf = new Map(strand.modifiers.flatMap((m) => m.options.map((o) => [o.id, { mod: m, opt: o }] as const)));
  const chosen = new Set(input.optionIds);
  for (const id of input.optionIds) {
    const hit = optionOf.get(id) ?? fail("A modifier is not of this strand");
    if (hit!.mod.perPerson) fail(`${hit!.mod.name} belongs to a person, not the act`);
    if (hit!.opt.needsMen && men === 0) fail("That option needs a man");
    // its option conditions (Throat ← Region Mouth) must hold — as before; steps, openings and men only hide it in the card
    const unmet = parseConditions(hit!.mod.conditions).some((c) => c.kind === "option" && !c.optionIds.some((o) => chosen.has(o)));
    if (unmet) fail(`${hit!.mod.name} needs its condition`);
  }
  for (const m of strand.modifiers) {
    const n = m.options.filter((o) => chosen.has(o.id)).length;
    if ((m.kind === "ONE" || m.kind === "TOGGLE") && n > 1) fail(`${m.name}: one only`);
  }
  for (const p of input.participants) for (const id of p.optionIds ?? []) {
    const hit = optionOf.get(id) ?? fail("A modifier is not of this strand");
    if (!hit!.mod.perPerson) fail(`${hit!.mod.name} belongs to the act, not a person`);
  }

  // Fillings (penetration only)
  const fills = input.fills ?? [];
  if ((strand.kind !== "OPENINGS" || strand.usesContacts) && fills.length) fail("Fillings belong to a penetration without contacts");
  if (strand.kind === "OPENINGS" && !strand.usesContacts) {
    for (const f of fills) {
      if (!(OPENINGS as readonly string[]).includes(f.opening)) fail("Unknown opening");
      if (f.contributionId != null) {
        if (!f.objectId || f.manPosition != null || f.fillingId != null) fail("A woman fills an opening with an object (a strap-on)");
        if (!input.participants.some((p) => p.contributionId === f.contributionId && p.role === "GIVES")) fail("The woman with the strap-on gives");
      } else {
        const things = [f.manPosition != null, f.fillingId != null, f.objectId != null].filter(Boolean).length;
        if (things !== 1) fail("An opening is filled by a man or an object");
      }
      if (f.manPosition != null && !input.men.includes(f.manPosition)) fail(`M${f.manPosition} is not in the act`);
      if ((f.fillingId != null || f.objectId != null) && f.opening === "MOUTH") fail("The mouth takes a man");
    }
    if (!fills.some((f) => (f.manPosition != null || f.contributionId != null) && f.opening !== "MOUTH")) fail("A partner in her pussy or anus");
    const fillingIds = [...new Set(fills.flatMap((f) => (f.fillingId ? [f.fillingId] : [])))];
    if (fillingIds.length && (await db.intensityFilling.count({ where: { id: { in: fillingIds } } })) !== fillingIds.length) fail("Unknown filling");
  }
  const objectIds = [...new Set([...(input.objectId ? [input.objectId] : []), ...fills.flatMap((f) => (f.objectId ? [f.objectId] : []))])];
  if (objectIds.length && (await db.intensityObject.count({ where: { id: { in: objectIds } } })) !== objectIds.length) fail("Unknown object");
  if (input.objectId && !strand.objectPicker) fail(`${strand.name} takes no object`);

  // the sentences (2026-12-09)
  const contacts = input.contacts ?? [];
  if (!strand.usesContacts && contacts.length) fail(`${strand.name} does not read contacts`);
  if (input.inTurn != null && !(Number.isInteger(input.inTurn) && input.inTurn >= 2)) fail("In turn is a number of partners, 2 or more");
  if (contacts.length) {
    const [sites, actions, siteActions] = await Promise.all([
      db.intensitySite.findMany({ select: { id: true, owner: true, opening: true } }),
      db.intensityAction.findMany({ select: { id: true, name: true, fills: true, instruments: true, extraGroups: { select: { siteIds: true, options: { select: { id: true } } } } } }),
      db.intensitySiteAction.findMany({ select: { siteId: true, actionId: true } }),
    ]);
    const allowed = new Set(siteActions.map((x) => `${x.siteId}|${x.actionId}`));
    const women = new Set(input.participants.map((p) => p.contributionId));
    const person = (p: ContactPersonInput, what: string) => {
      if ("contributionId" in p) { if (!women.has(p.contributionId)) fail(`The ${what} is not a woman of the act`); return "WOMAN"; }
      if (!input.men.includes(p.manPosition)) fail(`M${p.manPosition} is not in the act`);
      return "MAN";
    };
    for (const c of contacts) {
      const site = sites.find((x) => x.id === c.siteId) ?? fail("Unknown site");
      const action = actions.find((x) => x.id === c.actionId) ?? fail("Unknown action");
      if (!allowed.has(`${c.siteId}|${c.actionId}`)) fail(`${action!.name} is not possible at that site`);
      person(c.actor, "one who acts");
      const owner = person(c.target, "one whose site it is");
      if (site!.owner !== "BOTH" && site!.owner !== owner) fail(owner === "MAN" ? "That is a woman's site" : "That is a man's site");
      if (c.instrument && !action!.instruments.includes(c.instrument)) fail(`${c.instrument} is not one of ${action!.name}'s instruments`);
      const options = new Set(action!.extraGroups.filter((g) => !g.siteIds.length || g.siteIds.includes(c.siteId)).flatMap((g) => g.options.map((o) => o.id)));
      if ((c.extraOptionIds ?? []).some((id) => !options.has(id))) fail(`An extra is not ${action!.name}'s at that site`);
    }
    const objIds = [...new Set(contacts.flatMap((c) => (c.objectId ? [c.objectId] : [])))];
    if (objIds.length && (await db.intensityObject.count({ where: { id: { in: objIds } } })) !== objIds.length) fail("Unknown object");
    if (strand.kind === "OPENINGS") {
      const lower = new Set(sites.filter((x) => x.opening === "PUSSY" || x.opening === "ANUS").map((x) => x.id));
      const fillsIds = new Set(actions.filter((a) => a.fills).map((a) => a.id));
      const partner = contacts.some((c) => fillsIds.has(c.actionId) && lower.has(c.siteId)
        && !("contributionId" in c.actor && "contributionId" in c.target && c.actor.contributionId === c.target.contributionId));
      if (!partner) fail("A partner in her pussy or anus");
    }
  } else if (strand.kind === "OPENINGS" && strand.usesContacts) fail("A partner in her pussy or anus");

  if (input.abuseStepId) {
    const a = await db.intensityStep.findUnique({ where: { id: input.abuseStepId }, select: { strand: { select: { sphere: true } } } });
    if (a?.strand.sphere !== "ABUSE") fail("The frame is an Abuse treatment");
  }
  if (input.exposure != null && !(Number.isInteger(input.exposure) && input.exposure >= 0 && input.exposure <= 3)) fail("Exposure is 0–3");
  if (input.details != null && !(Number.isInteger(input.details) && input.details >= 0 && input.details <= 6)) fail("Details is 0–6");

  // Exposure × Details are always stored where the strand has a matrix (2026-12-08): left open, the act confirms the
  // default valid now — a later change of the default does not move it
  return strand.matrix == null
    ? { exposure: null, details: null }
    : { exposure: input.exposure ?? strand.defaultExposure, details: input.details ?? strand.defaultDetails };
}

function children(input: PhotoActInput) {
  return {
    participants: {
      create: input.participants.map((p) => ({
        contributionId: p.contributionId,
        role: p.role,
        placeStepId: p.placeStepId ?? null,
        options: { create: (p.optionIds ?? []).map((optionId) => ({ optionId })) },
      })),
    },
    men: { create: input.men.map((position) => ({ position })) },
    options: { create: input.optionIds.map((optionId) => ({ optionId })) },
    fills: { create: (input.fills ?? []).map((f) => ({ opening: f.opening, manPosition: f.manPosition ?? null, fillingId: f.fillingId ?? null, objectId: f.objectId ?? null, contributionId: f.contributionId ?? null })) },
    contacts: {
      create: (input.contacts ?? []).map((c, i) => ({
        actorContributionId: "contributionId" in c.actor ? c.actor.contributionId : null,
        actorManPosition: "manPosition" in c.actor ? c.actor.manPosition : null,
        targetContributionId: "contributionId" in c.target ? c.target.contributionId : null,
        targetManPosition: "manPosition" in c.target ? c.target.manPosition : null,
        siteId: c.siteId, actionId: c.actionId, objectId: c.objectId ?? null, instrument: c.instrument ?? null, extraOptionIds: c.extraOptionIds ?? [], sortOrder: i,
      })),
    },
  };
}

function scalars(input: PhotoActInput) {
  return {
    sessionId: input.sessionId,
    mediaItemId: input.mediaItemId,
    strandId: input.strandId,
    stepId: input.stepId,
    exposure: input.exposure ?? null,
    details: input.details ?? null,
    exposureChecked: input.exposureChecked ?? true,
    abuseStepId: input.abuseStepId ?? null,
    dehumanising: input.dehumanising ?? false,
    mouthDeep: input.mouthDeep ?? false,
    objectId: input.objectId ?? null,
    inTurn: input.inTurn ?? null,
    presetId: input.presetId ?? null,
  };
}

const INCLUDE = {
  participants: { include: { options: { select: { optionId: true } } } },
  men: { select: { position: true }, orderBy: { position: "asc" } },
  options: { select: { optionId: true } },
  fills: { select: { opening: true, manPosition: true, fillingId: true, objectId: true, contributionId: true } },
  contacts: { orderBy: { sortOrder: "asc" } },
} satisfies Prisma.PhotoActInclude;

export type PhotoActRow = Prisma.PhotoActGetPayload<{ include: typeof INCLUDE }>;

/** The act as stored after the recompute — with her value written (the panel shows it at once) */
const reread = (id: string): Promise<PhotoActRow> => prisma.photoAct.findUniqueOrThrow({ where: { id }, include: INCLUDE });

export async function createPhotoAct(input: PhotoActInput): Promise<PhotoActRow> {
  return prisma.$transaction(async (tx) => {
    const pair = await validate(tx, input);
    return tx.photoAct.create({ data: { ...scalars(input), ...pair, ...children(input) }, include: INCLUDE });
  }).then(async (row) => { await recomputeSphereValues([row.sessionId]); return reread(row.id); });
}

/** Rewrites one act inside a transaction: its children go, the input's come */
async function rewriteAct(tx: Prisma.TransactionClient, id: string, input: PhotoActInput): Promise<PhotoActRow> {
  const cur = await tx.photoAct.findUnique({ where: { id }, select: { sessionId: true, isAnchor: true } });
  if (!cur) fail("Act not found");
  if (cur!.sessionId !== input.sessionId) fail("An act stays in its session");
  const pair = await validate(tx, input);
  await tx.photoActParticipant.deleteMany({ where: { photoActId: id } });
  await tx.photoActMan.deleteMany({ where: { photoActId: id } });
  await tx.photoActOption.deleteMany({ where: { photoActId: id } });
  await tx.photoActFill.deleteMany({ where: { photoActId: id } });
  await tx.photoActContact.deleteMany({ where: { photoActId: id } });
  return tx.photoAct.update({ where: { id }, data: { ...scalars(input), ...pair, ...children(input) }, include: INCLUDE });
}

export async function updatePhotoAct(id: string, input: PhotoActInput): Promise<PhotoActRow> {
  return prisma.$transaction((tx) => rewriteAct(tx, id, input))
    .then(async (row) => { await recomputeSphereValues([row.sessionId]); return reread(row.id); });
}

/** The same act on several photos changed together (2026-12-10): every act rewritten in one transaction, then the
 * values written again once */
export async function updatePhotoActs(changes: { id: string; input: PhotoActInput }[]): Promise<PhotoActRow[]> {
  if (!changes.length) return [];
  const rows = await prisma.$transaction(async (tx) => {
    const out: PhotoActRow[] = [];
    for (const c of changes) out.push(await rewriteAct(tx, c.id, c.input));
    return out;
  }, { timeout: 60_000 });
  await recomputeSphereValues([...new Set(rows.map((r) => r.sessionId))]);
  return prisma.photoAct.findMany({ where: { id: { in: rows.map((r) => r.id) } }, include: INCLUDE });
}

/** The same act on several photos at once (the panel beside the gallery): one photo act each, in one transaction */
export async function createPhotoActs(inputs: PhotoActInput[]): Promise<PhotoActRow[]> {
  if (!inputs.length) return [];
  const rows = await prisma.$transaction(async (tx) => {
    const out: PhotoActRow[] = [];
    for (const input of inputs) {
      const pair = await validate(tx, input);
      out.push(await tx.photoAct.create({ data: { ...scalars(input), ...pair, ...children(input) }, include: INCLUDE }));
    }
    return out;
  });
  await recomputeSphereValues(rows.map((r) => r.sessionId));
  return prisma.photoAct.findMany({ where: { id: { in: rows.map((r) => r.id) } }, include: INCLUDE });
}

/** Several photo acts at once — Undo of a set on several photos */
export async function deletePhotoActs(ids: string[]): Promise<void> {
  await prisma.photoAct.deleteMany({ where: { id: { in: ids } } });
}

export async function deletePhotoAct(id: string): Promise<void> {
  await prisma.photoAct.delete({ where: { id } });
  // Deleting the act deletes its values with its participants — nothing else in the session moves
}

/** The acts of one photo, or of a whole session (photo-less ones included) */
export async function listPhotoActs(where: { mediaItemId: string } | { sessionId: string }): Promise<PhotoActRow[]> {
  return prisma.photoAct.findMany({ where, include: INCLUDE, orderBy: { createdAt: "asc" } });
}
