import { prisma } from "@/lib/db";
import { buildPhotoUrls } from "@/lib/media-url";
import type { PhotoVariants } from "@/lib/types";
import type { PersonIntensity, PersonIntensitySession } from "@/lib/intensity-person";
import type { Sphere } from "@/lib/intensity-spheres";
import { describeAct, fromRow, sphereName } from "@/components/intensity/rating-card/rating-card-model";
import { getSpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { getIntensityMax } from "@/lib/services/intensity-catalog-service";

// A person's intensity in the spheres model (ADR-0036 round 6, S5b — grilled 2026-12-07: "how far, in which sphere"):
// the same shape the Intensity tab's hero, ladder, course and viewer read in the acts model — the spheres stand where
// the scenarios stood, each act (its description at its value) where an act stood — plus the sphere profile: per sphere
// her highest, per strand the steps she reached with their photos (Penetration: the combinations).

export type SphereEvidencePhoto = { id: string; thumbUrl: string; focalX: number | null; focalY: number | null; sessionId: string; actletIds: string[] };
export type SphereProfileStep = { id: string; code: string; name: string; photoIds: string[]; count: number; best: number | null };
export type SphereProfileStrand = {
  id: string;
  name: string;
  kind: "STEPS" | "OPENINGS" | "PLACES";
  steps: SphereProfileStep[];
  /** Penetration: the combinations she was in (preset names or the openings), each with its photos */
  combos: { label: string; best: number; photoIds: string[]; count: number }[];
  best: number | null;
};
export type SphereProfile = { sphere: Sphere; name: string; peak: number | null; strands: SphereProfileStrand[] }[];

export type PersonSphereIntensity = {
  summary: PersonIntensity;
  scenarios: { id: string; name: string; acts: { id: string; name: string; description: string | null; level: number }[] }[];
  evidence: Record<string, SphereEvidencePhoto[]>;
  profile: SphereProfile;
};

const SPHERES: Sphere[] = ["DISPLAY", "USE", "SEXUAL", "ABUSE"];
const isDated = (r: { date: Date | null; precision: string }) => r.date !== null && r.precision !== "UNKNOWN";

export async function getPersonSphereIntensity(personId: string): Promise<PersonSphereIntensity> {
  const [cat, max, contributions] = await Promise.all([
    getSpheresCatalog(),
    getIntensityMax(),
    prisma.sessionContribution.findMany({
      where: { personId },
      select: {
        id: true,
        session: { select: { id: true, name: true, date: true, datePrecision: true } },
        intensityExtras: { where: { extra: { isMax: true } }, select: { extraId: true } },
        photoActRoles: {
          where: { value: { not: null } },
          select: {
            value: true,
            placeStepId: true,
            photoAct: {
              select: {
                id: true, strandId: true, stepId: true, exposure: true, details: true, abuseStepId: true, dehumanising: true, mouthDeep: true, objectId: true,
                mediaItemId: true, createdAt: true,
                mediaItem: { select: { id: true, variants: true, fileRef: true, focalX: true, focalY: true } },
                participants: { select: { contributionId: true, role: true, placeStepId: true, options: { select: { optionId: true } } } },
                men: { select: { position: true } },
                options: { select: { optionId: true } },
                fills: { select: { opening: true, manPosition: true, fillingId: true, objectId: true } },
              },
            },
          },
        },
      },
    }),
  ]);
  const strandOf = new Map(cat.strands.map((s) => [s.id, s]));
  const acts = new Map<string, { id: string; name: string; level: number; sphere: Sphere }>();
  const evidence: Record<string, SphereEvidencePhoto[]> = {};
  const bySession = new Map<string, PersonIntensitySession & { labels: Map<string, string> }>();
  const profile = new Map<string, { steps: Map<string, SphereProfileStep>; combos: Map<string, SphereProfileStrand["combos"][number]> }>();

  for (const c of contributions) {
    const s = c.session;
    const row = bySession.get(s.id) ?? {
      sessionId: s.id, sessionName: s.name ?? "Session", date: s.date, precision: s.datePrecision, dated: isDated({ date: s.date, precision: s.datePrecision }),
      value: null, acts: [], firsts: [], labels: new Map<string, string>(),
    };
    bySession.set(s.id, row);
    if (c.intensityExtras.length) row.value = max;
    for (const r of c.photoActRoles) {
      const a = r.photoAct;
      const strand = strandOf.get(a.strandId);
      if (!strand) continue;
      const value = r.value!;
      const label = describeAct(cat, fromRow(a));
      const key = `${label}|${value}`;
      if (!acts.has(key)) acts.set(key, { id: key, name: label, level: value, sphere: strand.sphere });
      // her best per act in the session; the label's best decides the first time
      const prev = row.acts.find((x) => x.actId === key);
      if (!prev) row.acts.push({ actId: key, value });
      const bestOfLabel = row.labels.get(label);
      if (!bestOfLabel || value > acts.get(bestOfLabel)!.level) row.labels.set(label, key);
      row.value = Math.max(row.value ?? 0, value);
      if (a.mediaItem) {
        const urls = buildPhotoUrls((a.mediaItem.variants ?? {}) as PhotoVariants, a.mediaItem.fileRef);
        const list = (evidence[key] ??= []);
        if (!list.some((p) => p.id === a.mediaItem!.id)) {
          list.push({ id: a.mediaItem.id, thumbUrl: urls.gallery_512 ?? urls.profile_256 ?? urls.original, focalX: a.mediaItem.focalX, focalY: a.mediaItem.focalY, sessionId: s.id, actletIds: [] });
        }
      }
      // the profile: the step she reached (in a Finish her own place), or the combination in a Penetration
      const p = profile.get(strand.id) ?? { steps: new Map(), combos: new Map() };
      profile.set(strand.id, p);
      const photoId = a.mediaItem?.id ?? null;
      if (strand.kind === "OPENINGS") {
        const combo = p.combos.get(label) ?? { label: label.replace(/^[^·]+· /, ""), best: 0, photoIds: [], count: 0 };
        combo.best = Math.max(combo.best, value);
        combo.count++;
        if (photoId && !combo.photoIds.includes(photoId)) combo.photoIds.push(photoId);
        p.combos.set(label, combo);
      } else {
        const stepId = (strand.kind === "PLACES" ? r.placeStepId : null) ?? a.stepId;
        const step = strand.steps.find((x) => x.id === stepId);
        if (step) {
          const ps = p.steps.get(step.id) ?? { id: step.id, code: step.code, name: step.name, photoIds: [], count: 0, best: null };
          ps.best = Math.max(ps.best ?? 0, value);
          ps.count++;
          if (photoId && !ps.photoIds.includes(photoId)) ps.photoIds.push(photoId);
          p.steps.set(step.id, ps);
        }
      }
    }
  }

  // sessions oldest first (undated last), firsts per act description
  const sessions = [...bySession.values()]
    .filter((s) => s.value !== null)
    .sort((a, b) => (a.dated !== b.dated ? (a.dated ? -1 : 1) : !a.dated ? a.sessionName.localeCompare(b.sessionName) : a.date!.getTime() - b.date!.getTime()));
  const reached: PersonIntensity["reached"] = {};
  const scenarioPeaks: PersonIntensity["scenarioPeaks"] = {};
  const seenLabels = new Set<string>();
  let peak: PersonIntensity["peak"] = null;
  for (const s of sessions) {
    if (s.value !== null && (!peak || s.value > peak.value)) peak = { value: s.value, sessionId: s.sessionId };
    for (const a of s.acts) {
      const r = (reached[a.actId] ??= { count: 0, best: 0, first: null });
      r.count++;
      r.best = Math.max(r.best, a.value);
      if (!r.first && s.dated) r.first = { sessionId: s.sessionId, date: s.date, precision: s.precision };
      const sphere = acts.get(a.actId)!.sphere;
      const sp = scenarioPeaks[sphere];
      if (!sp || a.value > sp.value) scenarioPeaks[sphere] = { value: a.value, sessionId: s.sessionId };
    }
    // A first time counts in dated sessions only (as in the acts model)
    for (const [label, key] of s.labels) {
      if (seenLabels.has(label)) continue;
      if (s.dated) {
        seenLabels.add(label);
        s.firsts.push(key);
      }
    }
  }
  const values = sessions.map((s) => s.value!);
  const summary: PersonIntensity = {
    sessions: sessions.map(({ labels: _labels, ...s }) => s),
    peak,
    scenarioPeaks,
    mean: values.length ? values.reduce((x, y) => x + y, 0) / values.length : null,
    reached,
  };

  return {
    summary,
    scenarios: SPHERES.map((sp) => ({
      id: sp,
      name: sphereName(sp),
      acts: [...acts.values()].filter((a) => a.sphere === sp).map((a) => ({ id: a.id, name: a.name, description: null, level: a.level })),
    })),
    evidence,
    profile: SPHERES.map((sp) => {
      const strands = cat.strands.filter((s) => s.sphere === sp).map((s): SphereProfileStrand => {
        const p = profile.get(s.id);
        const steps = s.steps.map((st) => p?.steps.get(st.id) ?? { id: st.id, code: st.code, name: st.name, photoIds: [], count: 0, best: null });
        const combos = p ? [...p.combos.values()].sort((x, y) => y.best - x.best) : [];
        const bests = [...steps.map((x) => x.best ?? 0), ...combos.map((x) => x.best)];
        const best = bests.some((x) => x > 0) ? Math.max(...bests) : null;
        return { id: s.id, name: s.name, kind: s.kind, steps, combos, best };
      });
      const bests = strands.map((s) => s.best ?? 0);
      return { sphere: sp, name: sphereName(sp), peak: bests.some((x) => x > 0) ? Math.max(...bests) : null, strands };
    }),
  };
}
