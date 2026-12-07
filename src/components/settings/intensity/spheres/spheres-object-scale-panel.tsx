"use client";

import { useState } from "react";
import { DEFAULT_OBJECT_SCALE, type ObjectScale } from "@/lib/intensity-objects";
import { OPENINGS, type Opening } from "@/lib/intensity-spheres";
import { updateObjectScaleAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresObjectScalePanelProps = { scale: ObjectScale };

const OPENING_NAME: Record<Opening, string> = { PUSSY: "Vaginal", ANUS: "Anal", MOUTH: "Mouth" };
const CELL = "h-7 w-14 rounded-md border border-white/15 bg-muted/30 px-1.5 text-right text-xs tabular-nums focus:outline-none focus:ring-1 focus:ring-ring aria-[invalid=true]:border-red-400";
const num = (t: string) => { const n = Number(t.replace(",", ".").replace("−", "-")); return t.trim() !== "" && Number.isFinite(n) ? n : NaN; };

// The object scale (2026-12-07): D per opening (cm → 1–10), the weights of form and texture, the BI classes and
// their points, weird's points. Edited as a draft and saved at once — the values are written again once. The
// caller keys it by the stored scale, so a saved scale starts a fresh draft.
export function SpheresObjectScalePanel({ scale }: SpheresObjectScalePanelProps) {
  const { save } = useSpheresEdit();
  const toDraft = (s: ObjectScale) => ({
    dTables: Object.fromEntries(OPENINGS.map((o) => [o, s.dTables[o].map(String)])) as Record<Opening, string[]>,
    formWeight: String(s.formWeight),
    textureWeight: String(s.textureWeight),
    classes: s.classes.map((c) => ({ upTo: String(c.upTo), label: c.label, points: String(c.points) })),
    weirdPoints: s.weirdPoints.map(String),
  });
  const [draft, setDraft] = useState(() => toDraft(scale));
  const [busy, setBusy] = useState(false);

  const next: ObjectScale = {
    ...scale,
    dTables: Object.fromEntries(OPENINGS.map((o) => [o, draft.dTables[o].map(num)])) as Record<Opening, number[]>,
    formWeight: num(draft.formWeight),
    textureWeight: num(draft.textureWeight),
    classes: draft.classes.map((c) => ({ upTo: num(c.upTo), label: c.label, points: num(c.points) })),
    weirdPoints: draft.weirdPoints.map(num),
  };
  const bad = (n: number) => !Number.isFinite(n);
  const invalid = OPENINGS.some((o) => next.dTables[o].some(bad)) || bad(next.formWeight) || bad(next.textureWeight)
    || next.classes.some((c) => bad(c.upTo) || bad(c.points) || !c.label.trim()) || next.weirdPoints.some(bad);
  const dirty = JSON.stringify(toDraft(scale)) !== JSON.stringify(draft);

  return (
    <div className="space-y-5">
      <p className="max-w-3xl text-sm text-muted-foreground">
        BI = D + form weight·(F−1) + texture weight·(T−1), at most 10. Form and texture grades 1–5 count as 1/3/5/7/9.
        The class of the BI adds its points; weird adds its own. Saving writes every value again.
      </p>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Diameter → D (cm, up to and including)</h3>
        <div className="overflow-x-auto">
          <table className="text-xs">
            <thead><tr className="text-muted-foreground"><th className="pr-2 text-left font-medium">D</th>{OPENINGS.map((o) => <th key={o} className="px-1 text-left font-medium">{OPENING_NAME[o]}</th>)}</tr></thead>
            <tbody>
              {Array.from({ length: 10 }, (_, i) => (
                <tr key={i}>
                  <td className="pr-2 tabular-nums text-muted-foreground">{i + 1}</td>
                  {OPENINGS.map((o) => (
                    <td key={o} className="px-1 py-0.5">
                      {i < 9 ? (
                        <input value={draft.dTables[o][i]} aria-label={`${OPENING_NAME[o]} D ${i + 1} up to cm`} aria-invalid={bad(next.dTables[o][i]!) || undefined} inputMode="decimal" className={CELL}
                          onChange={(e) => setDraft((d) => ({ ...d, dTables: { ...d.dTables, [o]: d.dTables[o].map((v, k) => (k === i ? e.target.value : v)) } }))} />
                      ) : <span className="text-muted-foreground">&gt; {draft.dTables[o][8]}</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex flex-wrap gap-6">
        <label className="flex items-center gap-2 text-sm">Form weight
          <input value={draft.formWeight} onChange={(e) => setDraft((d) => ({ ...d, formWeight: e.target.value }))} inputMode="decimal" aria-invalid={bad(next.formWeight) || undefined} className={CELL} />
        </label>
        <label className="flex items-center gap-2 text-sm">Texture weight
          <input value={draft.textureWeight} onChange={(e) => setDraft((d) => ({ ...d, textureWeight: e.target.value }))} inputMode="decimal" aria-invalid={bad(next.textureWeight) || undefined} className={CELL} />
        </label>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Classes</h3>
        <table className="text-xs">
          <thead><tr className="text-muted-foreground"><th className="pr-2 text-left font-medium">BI up to</th><th className="pr-2 text-left font-medium">Label</th><th className="text-left font-medium">Points</th></tr></thead>
          <tbody>
            {draft.classes.map((c, i) => (
              <tr key={i}>
                <td className="py-0.5 pr-2"><input value={c.upTo} aria-label={`Class ${i + 1} up to BI`} inputMode="decimal" aria-invalid={bad(next.classes[i]!.upTo) || undefined} className={CELL}
                  onChange={(e) => setDraft((d) => ({ ...d, classes: d.classes.map((x, k) => (k === i ? { ...x, upTo: e.target.value } : x)) }))} /></td>
                <td className="pr-2"><input value={c.label} aria-label={`Class ${i + 1} label`} className="h-7 w-32 rounded-md border border-white/15 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                  onChange={(e) => setDraft((d) => ({ ...d, classes: d.classes.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)) }))} /></td>
                <td><input value={c.points} aria-label={`Class ${i + 1} points`} inputMode="decimal" aria-invalid={bad(next.classes[i]!.points) || undefined} className={CELL}
                  onChange={(e) => setDraft((d) => ({ ...d, classes: d.classes.map((x, k) => (k === i ? { ...x, points: e.target.value } : x)) }))} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Weird</h3>
        <div className="flex flex-wrap gap-3">
          {draft.weirdPoints.map((w, i) => (
            <label key={i} className="flex items-center gap-1.5 text-xs">{i} · {scale.weirdGrades[i]}
              <input value={w} aria-label={`Weird ${i} points`} inputMode="decimal" aria-invalid={bad(next.weirdPoints[i]!) || undefined} className={CELL}
                onChange={(e) => setDraft((d) => ({ ...d, weirdPoints: d.weirdPoints.map((x, k) => (k === i ? e.target.value : x)) }))} />
            </label>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!dirty || invalid || busy}
          onClick={() => { setBusy(true); save(() => updateObjectScaleAction(next), () => updateObjectScaleAction(scale)).catch(() => {}).finally(() => setBusy(false)); }}
          className="h-8 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-40">{busy ? "Saving…" : "Save scale"}</button>
        <button type="button" disabled={!dirty || busy} onClick={() => setDraft(toDraft(scale))} className="h-8 rounded-md px-3 text-xs text-muted-foreground hover:bg-muted/40 disabled:opacity-40">Discard</button>
        <button type="button" disabled={busy} onClick={() => setDraft(toDraft(DEFAULT_OBJECT_SCALE))} className="h-8 rounded-md px-3 text-xs text-muted-foreground hover:bg-muted/40" title="Fill in the decided defaults (not saved yet)">Defaults</button>
      </div>
    </div>
  );
}
