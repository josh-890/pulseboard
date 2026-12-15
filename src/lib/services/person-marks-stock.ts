import type { Prisma } from "@/generated/prisma/client";

// The starting stock of person marks, the port Body and the way "clothed" (scene-description, 2026-12-15) — shared by
// the stock script and the templates report (which runs it in its rolled-back sandbox). Idempotent; notes what it adds.

/** The points of "ass to mouth" at her mouth (receives): so the template "Ass to mouth" reaches today's 8.0 on xpulse (7.7 without the 0.3 more) */
export const ATM_RECEIVES = 1.9;
/** The old Climax · Orgasm option */
export const ORGASM = 0.5;

export async function ensureMarksStock(tx: Prisma.TransactionClient, note: (area: string, line: string) => void = () => {}): Promise<void> {
  // ── the port Body ──
  const show = await tx.intensityAction.findUnique({ where: { name: "show" }, select: { id: true } });
  let body = await tx.intensitySite.findUnique({ where: { name: "Body" }, select: { id: true } });
  if (!body) {
    const last = await tx.intensitySite.aggregate({ _max: { sortOrder: true } });
    body = await tx.intensitySite.create({ data: { name: "Body", owner: "WOMAN", area: "Upper body", closeness: "NONE", description: "Her whole body — what she shows when no part is singled out (D1–D3)", sortOrder: (last._max.sortOrder ?? 0) + 1 }, select: { id: true } });
    note("Ports", "+ Body (woman, her whole body)");
  }
  if (show && !(await tx.intensitySiteAction.findUnique({ where: { siteId_actionId: { siteId: body.id, actionId: show.id } } }))) {
    await tx.intensitySiteAction.create({ data: { siteId: body.id, actionId: show.id, points: 0 } });
    note("Ports", "Body takes show (0 points)");
  }

  // ── ways ──
  const touch = await tx.intensityAction.findUnique({ where: { name: "touch" }, select: { id: true, manners: true } });
  if (touch && !touch.manners.includes("clothed")) { await tx.intensityAction.update({ where: { id: touch.id }, data: { manners: [...touch.manners, "clothed"] } }); note("Ways", "touch + clothed"); }

  // ── the marks ──
  const strand = async (n: string) => (await tx.intensityStrand.findFirst({ where: { name: n }, select: { id: true } }))?.id ?? null;
  const site = async (n: string) => (await tx.intensitySite.findUnique({ where: { name: n }, select: { id: true } }))?.id ?? null;
  const mark = async (name: string, description: string, sortOrder: number) => {
    const had = await tx.intensityMark.findUnique({ where: { name }, select: { id: true } });
    if (had) return null;
    note("Marks", `+ ${name}`);
    return (await tx.intensityMark.create({ data: { name, description, sortOrder }, select: { id: true } })).id;
  };
  const atm = await mark("ass to mouth", "Into her mouth from her anus — a sequence, not seen on one photo: set on the Szene", 0);
  const mouth = await site("Mouth");
  if (atm && mouth) { await tx.intensityMarkPoints.create({ data: { markId: atm, siteId: mouth, pointsReceives: ATM_RECEIVES } }); note("Marks", `ass to mouth: at Mouth · receives +${ATM_RECEIVES}`); }
  const orgasm = await mark("orgasm", "She comes — often not on one photo: set on the Szene or the photo (the old Climax · Orgasm)", 1);
  if (orgasm) for (const [i, n] of ["On the body", "Openings", "Stimulation"].entries()) {
    const id = await strand(n);
    if (!id) continue;
    await tx.intensityMarkPoints.create({ data: { markId: orgasm, strandId: id, pointsSelf: ORGASM, pointsReceives: ORGASM, sortOrder: i } });
    note("Marks", `orgasm: in ${n} · self / receives +${ORGASM}`);
  }

}
