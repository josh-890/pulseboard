"use client";

import { Plus, X } from "lucide-react";
import type { ConnectionBonus } from "@/lib/contact-value";
import { updateConnectionBonusAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { SpheresValueInput } from "./spheres-value-input";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresContactBonusTabProps = { bonus: ConnectionBonus };

const ICON_BTN =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";

const SINGLES = [
  { key: "sameOpeningPartner", label: "Same opening — each further partner", hint: "Penis, hand or strap-on of another person in an opening already filled (DVP, DAP)" },
  { key: "sameOpeningObject", label: "Same opening — each further thing of her own", hint: "A second toy of her own in the same opening" },
  { key: "inTurn", label: "In turn", hint: "The act switch: the partners take turns" },
] as const;
const TABLES = [
  { key: "openings", label: "Openings at once", unit: "openings", hint: "Pussy, anus and mouth filled at the same time — the highest row reached counts" },
  { key: "several", label: "Several at once", unit: "partners", hint: "Partners on her at the same time — the highest row reached counts" },
] as const;

// The connection bonuses of the contact model (slice 4, 2026-12-09): what the combination adds beyond the strongest
// sentence per site. "Openings at once" and "several at once" never stack — the higher one counts.
export function SpheresContactBonusTab({ bonus }: SpheresContactBonusTabProps) {
  const { save } = useSpheresEdit();
  const commit = (next: ConnectionBonus) => save(() => updateConnectionBonusAction(next), () => updateConnectionBonusAction(bonus));

  return (
    <div className="space-y-5 text-sm">
      <div className="space-y-1.5">
        {SINGLES.map((s) => (
          <div key={s.key} className="flex items-center gap-2" title={s.hint}>
            <span className="min-w-0 flex-1">{s.label}<span className="block text-[11px] text-muted-foreground">{s.hint}</span></span>
            <SpheresValueInput value={bonus[s.key]} allowNegative label={s.label} className="w-20" onCommit={(v) => commit({ ...bonus, [s.key]: v ?? 0 })} />
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">The two tables never stack: the higher of them counts.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {TABLES.map((t) => {
          const rows = bonus[t.key];
          const setRows = (r: [number, number][]) => commit({ ...bonus, [t.key]: r });
          return (
            <section key={t.key} className="space-y-1" aria-label={t.label}>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.label}</h3>
              <p className="text-[11px] text-muted-foreground">{t.hint}</p>
              <table className="text-xs">
                <thead><tr className="text-left text-muted-foreground"><th className="pr-2 font-normal">{t.unit}</th><th className="pr-2 font-normal">points</th><th /></tr></thead>
                <tbody>
                  {rows.map(([n, p], i) => (
                    <tr key={`${n}-${i}`}>
                      <td className="py-0.5 pr-2">
                        <SpheresValueInput value={n} whole label={`${t.label}: ${t.unit} in row ${i + 1}`} className="w-16"
                          onCommit={(v) => setRows(rows.map((r, k) => (k === i ? [v ?? n, r[1]] : r)))} />
                      </td>
                      <td className="py-0.5 pr-2">
                        <SpheresValueInput value={p} label={`${t.label}: points at ${n}`} className="w-16"
                          onCommit={(v) => setRows(rows.map((r, k) => (k === i ? [r[0], v ?? 0] : r)))} />
                      </td>
                      <td>
                        <button type="button" className={ICON_BTN} aria-label={`Remove the row ${n} ${t.unit}`} onClick={() => setRows(rows.filter((_, k) => k !== i)).catch(() => {})}><X size={13} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button type="button" className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                onClick={() => setRows([...rows, [Math.max(1, ...rows.map((r) => r[0])) + 1, (rows.at(-1)?.[1] ?? 0) + 0.5]]).catch(() => {})}>
                <Plus size={12} /> Row
              </button>
            </section>
          );
        })}
      </div>
    </div>
  );
}
