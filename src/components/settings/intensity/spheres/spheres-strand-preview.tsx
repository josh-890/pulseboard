"use client";

import type { SpheresCatalog, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";

export type SpheresStrandPreviewProps = {
  strand: SpheresStrand;
  catalog: SpheresCatalog;
  part: "presets" | "matrix";
};

const pts = (n: number | null) => (n == null ? "" : n > 0 ? `+${n}` : String(n));

// Read-only until its editor lands (S4c: presets and the matrix).
export function SpheresStrandPreview({ strand, catalog, part }: SpheresStrandPreviewProps) {
  if (part === "presets") {
    const own = catalog.presets.filter((p) => p.strandId === strand.id);
    if (!own.length) return <p className="text-sm text-muted-foreground">No presets.</p>;
    return (
      <ul className="space-y-1 text-sm">
        {own.map((p) => (
          <li key={p.id}><span className="font-medium">{p.name}</span>{p.aliases.length > 0 && <span className="text-xs text-muted-foreground"> · {p.aliases.join(", ")}</span>}</li>
        ))}
      </ul>
    );
  }
  if (!strand.matrix) return <p className="text-sm text-muted-foreground">No Exposure × Details here.</p>;
  return (
    <table className="text-xs tabular-nums">
      <tbody>
        {strand.matrix.map((row, i) => (
          <tr key={i}>{row.map((v, j) => <td key={j} className="px-2 py-0.5 text-right">{pts(v) || "0"}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}
