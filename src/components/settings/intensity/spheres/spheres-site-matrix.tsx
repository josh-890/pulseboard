"use client";

import { useState } from "react";
import { Grid3x3, Trash2 } from "lucide-react";
import type { ContactAction, ContactCatalogData } from "@/lib/services/intensity-spheres-catalog-service";
import type { SiteActionMatrix } from "@/lib/contact-value";
import { setSiteActionMatrixAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { SpheresValueInput } from "./spheres-value-input";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresSiteMatrixProps = {
  action: ContactAction;
  site: ContactCatalogData["sites"][number];
  matrix: SiteActionMatrix | null;
};

const SELECT = "h-7 rounded-md border border-muted-foreground/30 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring";
const ICON_BTN =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";

// Two extra groups of an action combined as a matrix at one port (2026-12-16: outer × inner labia at show · Pussy):
// a sentence with one option of each adds the cell, on top of the step. Empty cell = the pair does not occur (0).
export function SpheresSiteMatrix({ action: a, site: s, matrix }: SpheresSiteMatrixProps) {
  const { save, run } = useSpheresEdit();
  const groups = a.extraGroups.filter((g) => !g.siteIds.length || g.siteIds.includes(s.id));
  const [rowG, setRowG] = useState(groups[0]?.id ?? "");
  const [colG, setColG] = useState(groups[1]?.id ?? "");
  const name = new Map(a.extraGroups.flatMap((g) => g.options.map((o) => [o.id, o.name] as const)));
  const groupOf = (optionId: string | undefined) => a.extraGroups.find((g) => g.options.some((o) => o.id === optionId))?.name ?? "?";

  if (!matrix) {
    if (groups.length < 2) return null;
    const create = () => {
      const rows = groups.find((g) => g.id === rowG)?.options.map((o) => o.id) ?? [], cols = groups.find((g) => g.id === colG)?.options.map((o) => o.id) ?? [];
      if (!rows.length || !cols.length || rowG === colG) return;
      void run(() => setSiteActionMatrixAction(a.id, s.id, { rows, cols, cells: rows.map(() => cols.map(() => 0)) }), () => setSiteActionMatrixAction(a.id, s.id, null));
    };
    return (
      <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
        <Grid3x3 size={12} aria-hidden="true" /> Matrix at {s.name}:
        <select className={SELECT} value={rowG} onChange={(e) => setRowG(e.target.value)} aria-label="Rows">{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
        ×
        <select className={SELECT} value={colG} onChange={(e) => setColG(e.target.value)} aria-label="Columns">{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
        <button type="button" disabled={!rowG || !colG || rowG === colG} onClick={create} className="rounded border border-muted-foreground/30 px-1.5 py-0.5 hover:bg-muted/40 disabled:opacity-40">combine</button>
      </div>
    );
  }

  const setCell = (r: number, c: number, v: number | null) => {
    const next = { ...matrix, cells: matrix.cells.map((row, i) => row.map((x, j) => (i === r && j === c ? v : x))) };
    return save(() => setSiteActionMatrixAction(a.id, s.id, next), () => setSiteActionMatrixAction(a.id, s.id, matrix));
  };
  return (
    <div className="space-y-1" data-testid={`matrix-${s.name}`}>
      <div className="flex items-center gap-1 text-xs">
        <Grid3x3 size={12} className="text-muted-foreground" aria-hidden="true" />
        <span className="font-medium">{s.name}: {groupOf(matrix.rows[0])} × {groupOf(matrix.cols[0])}</span>
        <span className="text-muted-foreground">— added to the step; empty = does not occur</span>
        <button type="button" className={ICON_BTN} aria-label={`Remove the matrix at ${s.name}`} onClick={() => run(() => setSiteActionMatrixAction(a.id, s.id, null), () => setSiteActionMatrixAction(a.id, s.id, matrix))}><Trash2 size={13} /></button>
      </div>
      <div className="overflow-x-auto">
        <table className="text-xs">
          <thead>
            <tr>
              <th />
              {matrix.cols.map((c) => <th key={c} className="px-1 py-0.5 text-left font-normal text-muted-foreground">{name.get(c) ?? "?"}</th>)}
            </tr>
          </thead>
          <tbody>
            {matrix.rows.map((r, i) => (
              <tr key={r}>
                <th className="pr-2 text-left font-normal text-muted-foreground">{name.get(r) ?? "?"}</th>
                {matrix.cols.map((c, j) => (
                  <td key={c} className="px-0.5 py-0.5">
                    <SpheresValueInput value={matrix.cells[i]?.[j] ?? null} allowNull allowNegative label={`${name.get(r)} × ${name.get(c)}`} onCommit={(v) => setCell(i, j, v)} className="w-14" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
