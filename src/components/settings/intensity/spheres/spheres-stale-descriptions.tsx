"use client";

import { useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { previewRederiveAction, rederiveAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresStaleDescriptionsProps = { count: number };

type Change = { descriptionId: string; mediaItemId: string | null; before: string[]; after: string[] };

// A catalogue change that alters the derivation (an action's family, a family's rule, a port's closeness or opening)
// leaves the photo descriptions derived the old way (scene-description S2b, 2026-12-14, decided with the user): shown
// here, compared before → after on demand, re-derived only on "Re-derive all".
export function SpheresStaleDescriptions({ count }: SpheresStaleDescriptionsProps) {
  const { save } = useSpheresEdit();
  const [changes, setChanges] = useState<Change[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!count) return null;

  async function show() {
    setBusy(true);
    setError(null);
    const r = await previewRederiveAction();
    setBusy(false);
    if (r.success) setChanges(r.changes ?? []);
    else setError(r.error ?? "Could not compare");
  }

  return (
    <div role="status" className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs" data-testid="stale-descriptions">
      <div className="flex flex-wrap items-center gap-2">
        <AlertTriangle size={14} className="shrink-0 text-amber-500" aria-hidden="true" />
        <span>
          {count} photo description{count === 1 ? "" : "s"} may derive differently after a catalogue change.
        </span>
        <span className="ml-auto flex items-center gap-1">
          <button type="button" onClick={show} disabled={busy}
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-muted-foreground hover:bg-muted/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
            {busy && <Loader2 size={12} className="animate-spin" aria-hidden="true" />} Show
          </button>
          <button type="button" onClick={() => { if (confirm("Re-derive every stale description? Their acts and values are written again.")) save(() => rederiveAction()).then(() => setChanges(null)).catch(() => {}); }}
            className="h-7 rounded-md bg-primary px-2 font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Re-derive all
          </button>
        </span>
      </div>
      {error && <p className="text-destructive">{error}</p>}
      {changes && (changes.length === 0 ? (
        <p className="text-muted-foreground">Nothing derives differently — re-deriving only clears the mark.</p>
      ) : (
        <ul className="max-h-60 space-y-1 overflow-y-auto">
          {changes.map((c) => (
            <li key={c.descriptionId} className="rounded border border-white/10 p-1.5">
              <span className="text-muted-foreground">{c.mediaItemId ? "Photo" : "Szene"} · </span>
              <span className="line-through opacity-70">{c.before.join(", ") || "—"}</span>
              <span className="mx-1 text-muted-foreground">→</span>
              <span>{c.after.join(", ") || "—"}</span>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
