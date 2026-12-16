"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ExternalLink, Images, Loader2, RefreshCw } from "lucide-react";
import type { SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import { getTemplateReferencesAction, recomputeTemplateValuesAction, setTargetsToNowAction, setTemplateTargetAction } from "@/lib/actions/description-editor-actions";
import { cn } from "@/lib/utils";

export type SpheresTemplateReferencesTabProps = { strands: SpheresStrand[] };

type References = Extract<Awaited<ReturnType<typeof getTemplateReferencesAction>>, { success: true }>["data"];
type Row = References["rows"][number];
type Filter = "all" | "used" | "drift";

const fmt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const DRIFT = 0.1;

// References (scene-description, 2026-12-15 — the user: the named templates are the calibration's reference values):
// every template's value now (the real derivation, in the sandbox; kept until "Recompute"), its target, the drift.
// Grouped by strand; open a template in its editor (the scene designer).
export function SpheresTemplateReferencesTab({ strands }: SpheresTemplateReferencesTabProps) {
  const [data, setData] = useState<References | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(() => getTemplateReferencesAction().then((r) => (r.success ? setData(r.data) : toast.error(r.error))), []);
  useEffect(() => { void load(); }, [load]);

  const driftOf = (r: Row) => {
    const out: { person: string; now: number; target: number; d: number }[] = [];
    for (const t of r.targets) { const n = r.now.find((x) => x.person === t.person); if (n) out.push({ person: t.person, now: n.value, target: t.value, d: n.value - t.value }); }
    return out;
  };
  const shown = useMemo(() => (data?.rows ?? []).filter((r) => filter === "all" || (filter === "used" ? r.used > 0 : driftOf(r).some((x) => Math.abs(x.d) >= DRIFT))), [data, filter]);
  const groups = useMemo(() => {
    const order = new Map(strands.map((s, i) => [s.id, i]));
    const by = new Map<string, Row[]>();
    for (const r of shown) by.set(r.strandId ?? "", [...(by.get(r.strandId ?? "") ?? []), r]);
    return [...by].sort((a, b) => (order.get(a[0]) ?? 99) - (order.get(b[0]) ?? 99));
  }, [shown, strands]);

  const recompute = async () => {
    setBusy(true);
    const r = await recomputeTemplateValuesAction();
    setBusy(false);
    if (!r.success) { toast.error(r.error); return; }
    toast.success(`${r.data.count} templates valued`);
    await load();
  };
  const toNow = async (ids: string[]) => {
    const r = await setTargetsToNowAction(ids);
    if (r.success) { toast.success(`Targets set for ${r.data}`); await load(); } else toast.error(r.error);
  };

  if (!data) return <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 size={13} className="animate-spin" /> Loading the references…</p>;
  const driftCount = data.rows.filter((r) => driftOf(r).some((x) => Math.abs(x.d) >= DRIFT)).length;

  return (
    <div className="space-y-3" data-testid="template-references">
      <p className="text-xs text-muted-foreground">
        The templates are the references of the calibration: each is a description with W1 … / M1 …, valued by the real derivation. <em>Now</em> is her
        highest act, the <em>target</em> what it should be; a drift of {DRIFT} or more is marked. Values are computed on <em>Recompute</em> — after catalogue
        changes, recompute to see the drift move.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={recompute} disabled={busy}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/15 px-2.5 text-xs hover:bg-white/10 disabled:opacity-50">
          {busy ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Recompute
        </button>
        <Link href="/settings/catalogs/intensity/templates" title="Every template with its photos and favourites"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/15 px-2.5 text-xs hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Images size={13} aria-hidden="true" /> Templates overview
        </Link>
        <span className="text-[11px] text-muted-foreground">{data.at ? `values from ${new Date(data.at).toLocaleString()}` : "not computed yet"}</span>
        <div role="group" aria-label="Show" className="ml-auto flex overflow-hidden rounded-md border border-white/15 text-xs">
          {(["all", "used", "drift"] as const).map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
              className={cn("px-2 py-1", filter === f ? "bg-primary/20 font-semibold" : "text-muted-foreground hover:bg-white/10")}>
              {f}{f === "drift" ? ` (${driftCount})` : ""}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => { if (confirm(`Set the target of the ${shown.length} shown templates to their value now?`)) void toNow(shown.map((r) => r.id)); }}
          className="h-8 rounded-md px-2 text-xs text-muted-foreground hover:bg-white/10 hover:text-foreground">targets = now (shown)</button>
      </div>
      {groups.map(([strandId, rows]) => (
        <section key={strandId || "none"} className="space-y-1">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{strands.find((s) => s.id === strandId)?.name ?? "Other"}</h3>
          <ul className="divide-y divide-white/5 rounded-md border border-white/10">
            {rows.map((r) => {
              const drifts = driftOf(r);
              const w1 = r.now.find((x) => x.person === "W1") ?? r.now[0];
              const t1 = r.targets.find((x) => x.person === (w1?.person ?? "W1"));
              const d = drifts.find((x) => x.person === (w1?.person ?? "W1"));
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-2 px-2 py-1 text-xs" data-testid={`reference-${r.name}`}>
                  <Link href={`/settings/catalogs/intensity/templates/${r.id}`} className="inline-flex w-48 items-center gap-1 truncate font-medium hover:underline">
                    {r.name} <ExternalLink size={11} className="shrink-0 opacity-50" />
                  </Link>
                  <span className="w-24 truncate text-muted-foreground">{r.sentences} sentence{r.sentences === 1 ? "" : "s"}{r.used ? ` · used ${r.used}` : ""}</span>
                  <span className="w-36 truncate tabular-nums">{w1 ? `${w1.strand} ${fmt(w1.value)}` : "—"}</span>
                  <label className="inline-flex items-center gap-1 text-muted-foreground">
                    target
                    <input type="number" step="0.1" defaultValue={t1?.value ?? ""} key={`${r.id}-${t1?.value ?? ""}`} aria-label={`Target of ${r.name}`}
                      onBlur={async (e) => {
                        const v = e.target.value === "" ? null : Number(e.target.value);
                        if (v === (t1?.value ?? null)) return;
                        const res = await setTemplateTargetAction(r.id, w1?.person ?? "W1", v, w1?.strand ?? "");
                        if (res.success) await load(); else toast.error(res.error);
                      }}
                      className="h-6 w-14 rounded border border-white/20 bg-black/30 px-1 text-right tabular-nums" />
                  </label>
                  {d && Math.abs(d.d) >= DRIFT
                    ? <span className="tabular-nums text-amber-400">{d.d > 0 ? "▲" : "▼"} {fmt(Math.abs(d.d))}</span>
                    : <span className="text-muted-foreground/50">{d ? "✓" : ""}</span>}
                  {w1 && <button type="button" onClick={() => void toNow([r.id])} className="ml-auto text-[11px] text-muted-foreground hover:text-foreground">= now</button>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {!groups.length && <p className="text-xs italic text-muted-foreground">Nothing to show.</p>}
    </div>
  );
}
