"use client";

import type { SpheresCatalog, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";

export type SpheresStrandPreviewProps = {
  strand: SpheresStrand;
  catalog: SpheresCatalog;
  part: "modifiers" | "presets" | "matrix";
};

const pts = (n: number | null) => (n == null ? "" : n > 0 ? `+${n}` : String(n));

// Read-only until its editor lands (S4b modifiers, S4c presets and the matrix).
export function SpheresStrandPreview({ strand, catalog, part }: SpheresStrandPreviewProps) {
  if (part === "modifiers") {
    if (!strand.modifiers.length) return <p className="text-sm text-muted-foreground">No modifiers.</p>;
    return (
      <ul className="space-y-2 text-sm">
        {strand.modifiers.map((m) => (
          <li key={m.id}>
            <span className="font-medium">{m.name}</span> <span className="text-xs text-muted-foreground">{m.kind.toLowerCase()}{m.load ? " · load" : ""}{m.giverOnly ? " · giver only" : ""}{m.perPerson ? " · per person" : ""}</span>
            <div className="text-xs text-muted-foreground">{m.options.map((o) => `${o.name} ${pts(o.points)}${o.pointsGiver != null ? ` (gives ${pts(o.pointsGiver)})` : ""}`).join(" · ")}</div>
          </li>
        ))}
      </ul>
    );
  }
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
