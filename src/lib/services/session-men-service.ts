import { prisma } from "@/lib/db";

/** The men of a session (2026-12-16): M1 … Mn from "Men on camera" and every man told apart (with his note) — a man
 * counted but never described was missing from the description editor */
export async function getSessionMen(sessionId: string): Promise<{ position: number; note: string | null }[]> {
  const [session, told] = await Promise.all([
    prisma.session.findUnique({ where: { id: sessionId }, select: { menOnCamera: true } }),
    prisma.sessionMan.findMany({ where: { sessionId }, orderBy: { position: "asc" }, select: { position: true, note: true } }),
  ]);
  const byPosition = new Map<number, string | null>();
  for (let m = 1; m <= (session?.menOnCamera ?? 0); m++) byPosition.set(m, null);
  for (const t of told) byPosition.set(t.position, t.note);
  return [...byPosition].sort((a, b) => a[0] - b[0]).map(([position, note]) => ({ position, note }));
}
