"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { intensityCap, intensityColor } from "@/lib/intensity";
import type { SpheresCatalog, SpheresPreset } from "@/lib/services/intensity-spheres-catalog-service";
import { createPresetAction, updatePresetAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { RatingCardBody } from "@/components/intensity/rating-card/rating-card-body";
import {
  applyPreset, normalise, presetFitGrid, presetSample, previewValues, sampleState, sampleWoman, strandById, suggestLimits, toPresetPayload,
  type CardState, type PresetLimits,
} from "@/components/intensity/rating-card/rating-card-model";
import { cn } from "@/lib/utils";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresPresetRecorderProps = {
  catalog: SpheresCatalog;
  strandId: string;
  /** Editing this preset; none: a new one */
  preset: SpheresPreset | null;
  max: number;
  onClose: () => void;
};

const LIMITS: { key: keyof PresetLimits; label: string; hint: string }[] = [
  { key: "minMen", label: "Men ≥", hint: "Offered only with at least this many men in ①" },
  { key: "minWomen", label: "Women ≥", hint: "Offered only with at least this many women" },
  { key: "exactWomen", label: "Women =", hint: "Offered only with exactly this many women" },
  { key: "minOthers", label: "Others ≥", hint: "At least this many others beside each woman (women + men − 1)" },
  { key: "maxOthers", label: "Others ≤", hint: "At most this many others (0 = she alone)" },
];
const SELECT = "h-8 rounded-md border border-white/15 bg-muted/30 px-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring";
const fmt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };

// A preset is recorded in the real rating card (S4c, grilled 2026-12-07): sample people W1… and M1…, the
// combination set as when rating; its limits — when the name is offered — are a row of their own, proposed from the
// people, with the grid of where the preset would show.
export function SpheresPresetRecorder({ catalog: cat, strandId, preset, max, onClose }: SpheresPresetRecorderProps) {
  const { save } = useSpheresEdit();
  const start = useMemo(() => {
    if (!preset) {
      // people that fit the strand: its least women and men; a missing other person is a man (2026-12-08)
      const l = cat.strands.find((x) => x.id === strandId)?.limits;
      const women = Math.max(1, l?.minWomen ?? 0);
      const men = Math.max(l?.minMen ?? 0, (l?.minOthers ?? 0) - (women - 1), 0);
      return sampleState(cat, { women: Math.min(women, 3), men: Math.min(men, 3) }, strandId);
    }
    return applyPreset(cat, sampleState(cat, presetSample(preset.limits, preset.payload), preset.strandId, preset.stepId), preset);
  }, [cat, preset, strandId]);
  const [st, setSt] = useState<CardState>(start);
  const [name, setName] = useState(preset?.name ?? "");
  const [aliases, setAliases] = useState(preset?.aliases.join(", ") ?? "");
  const [description, setDescription] = useState(preset?.description ?? "");
  const [limits, setLimits] = useState<PresetLimits>(preset?.limits ?? suggestLimits(start));
  const [limitsTouched, setLimitsTouched] = useState(!!preset);
  const [busy, setBusy] = useState(false);

  const strand = strandById(cat, st.strandId)!;
  const cap = intensityCap(max);
  const values = previewValues(cat, st, { cap, extrasOf: () => 0, signsOf: () => 0, relationOf: () => 0 });
  const grid = presetFitGrid(strand, limits);
  const sampleFits = st.women.length <= 3 && st.men.length <= 3 && grid[st.women.length - 1]?.[st.men.length];

  const setPeople = (women: number, men: number) => {
    const next = normalise(cat, {
      ...st,
      women: Array.from({ length: women }, (_, i) => sampleWoman(i)),
      men: Array.from({ length: men }, (_, i) => i + 1),
    });
    setSt(next);
    if (!limitsTouched) setLimits(suggestLimits(next));
  };

  async function submit() {
    if (!name.trim()) return;
    setBusy(true);
    const rec = toPresetPayload(cat, st);
    const input = { name, aliases: aliases.split(","), description, ...rec, limits };
    try {
      await save(() => (preset ? updatePresetAction(preset.id, input) : createPresetAction(input)));
      onClose();
    } catch {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{preset ? `Preset “${preset.name}”` : "New preset"}</DialogTitle>
          <DialogDescription>Set the combination in the card as when rating, with sample people. The limits say when the name is offered.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 md:grid-cols-[minmax(0,26rem)_1fr]">
          <div className="overflow-hidden rounded-lg border border-white/10 bg-zinc-900 text-white" data-testid="preset-card">
            <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-3 py-2 text-[12px]">
              <span className="text-[10px] font-medium uppercase tracking-wider text-white/45">① Sample people</span>
              <label className="flex items-center gap-1">Women
                <select value={st.women.length} aria-label="Sample women" onChange={(e) => setPeople(Number(e.target.value), st.men.length)} className="rounded border border-white/20 bg-zinc-800 px-1">
                  {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-1">Men
                <select value={st.men.length} aria-label="Sample men" onChange={(e) => setPeople(st.women.length, Number(e.target.value))} className="rounded border border-white/20 bg-zinc-800 px-1">
                  {[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
            </div>
            <div className="max-h-[52vh] overflow-y-auto">
              <RatingCardBody cat={cat} st={st} update={(next) => setSt(normalise(cat, next))} labelOf={(c) => c} max={max} cap={cap} />
            </div>
            <div className="space-y-1 border-t border-white/10 bg-white/5 px-3 py-2">
              {values.map((v) => (
                <div key={v.contributionId} className="grid grid-cols-[2rem_2.5rem_1fr] items-center gap-2 text-[12px]" title={v.parts.join(" · ")}>
                  <span className="font-semibold">{v.contributionId}</span>
                  <span className="rounded text-center font-mono text-black" style={{ background: intensityColor(v.value, max) }}>{fmt(v.value)}</span>
                  <span className="truncate font-mono text-[10px] text-white/50">{v.parts.slice(0, 3).join(" · ")}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <label className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">Name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Preset name" placeholder="DP, Facefuck …"
                className="h-9 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">Aliases — comma separated, found by the card&apos;s search</span>
              <input value={aliases} onChange={(e) => setAliases(e.target.value)} aria-label="Preset aliases" placeholder="double penetration, …"
                className="h-9 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">What it means — what is shown, who does what, how it differs from its neighbours</span>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} aria-label="Preset description" rows={3}
                placeholder="She takes his penis in her mouth and sucks it, she leads — not deep (Deepthroat), not he leads (Facefuck)."
                className="rounded-md border border-white/15 bg-muted/30 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
            </label>
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">Offered when — empty for no limit</span>
              <div className="flex flex-wrap gap-3">
                {LIMITS.map((l) => (
                  <label key={l.key} className="flex items-center gap-1 text-sm" title={l.hint}>
                    {l.label}
                    <select className={SELECT} value={limits[l.key] ?? ""} aria-label={`Limit ${l.label}`}
                      onChange={(e) => { setLimitsTouched(true); setLimits({ ...limits, [l.key]: e.target.value === "" ? null : Number(e.target.value) }); }}>
                      <option value="">—</option>
                      {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Where the card offers it (with the strand&apos;s own limits)</span>
              <table className="text-xs" aria-label="Where the preset is offered">
                <thead>
                  <tr><th />{[0, 1, 2, 3].map((m) => <th key={m} className="w-9 px-1 text-center font-medium text-muted-foreground">M{m}</th>)}</tr>
                </thead>
                <tbody>
                  {grid.map((row, w) => (
                    <tr key={w}>
                      <th className="pr-2 text-left font-medium text-muted-foreground">W{w + 1}</th>
                      {row.map((ok, m) => (
                        <td key={m} className="p-0.5" data-testid={`fit-${w + 1}-${m}`} data-fits={ok}>
                          <span className={cn("flex h-7 w-8 items-center justify-center rounded",
                            ok ? "bg-emerald-500/25 text-emerald-700 dark:text-emerald-300" : "bg-muted/40 text-muted-foreground",
                            w + 1 === st.women.length && m === st.men.length && "ring-2 ring-primary")}>{ok ? "✓" : "✗"}</span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {!sampleFits && (
                <p className="flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
                  <AlertTriangle size={13} /> The sample people do not fit the limits — the card would not offer it like this.
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={onClose}>Cancel</Button>
              <Button onClick={submit} disabled={busy || !name.trim()}>
                {busy && <Loader2 className="animate-spin" />}
                {preset ? "Save preset" : "Save as preset"}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
