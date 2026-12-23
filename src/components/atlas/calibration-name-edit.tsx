"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";

export type CalibrationNameEditProps = {
  /** the category's name, null for a single photo (offers "+ name it") */
  name: string | null;
  onRename: (name: string) => void;
  disabled?: boolean;
  testId: string;
};

// A category's name edited in place (the workbench, 2026-12-23): ✎ or a double-click opens the field, Enter keeps it,
// Esc drops it. A single photo shows "+ name it" — the name founds a new category with the photo in it.
export function CalibrationNameEdit({ name, onRename, disabled, testId }: CalibrationNameEditProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const keep = () => {
    const v = (draft ?? "").trim().replace(/\s+/g, " ");
    setDraft(null);
    if (v && v !== name) onRename(v);
  };
  if (draft != null) {
    return (
      <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={keep} aria-label={name ? `Rename “${name}”` : "Name a new category for this photo"}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); keep(); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setDraft(null); } }}
        data-testid={`${testId}-input`}
        className="bg-card w-48 max-w-full rounded-md border border-rose-400/60 px-1.5 py-0.5 text-sm font-medium focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none" />
    );
  }
  if (!name) {
    return (
      <span className="inline-flex items-baseline gap-1.5">
        <span className="text-muted-foreground">single photo</span>
        <button type="button" onClick={() => setDraft("")} disabled={disabled} data-testid={`${testId}-new`}
          className="text-rose-600 dark:text-rose-300 rounded px-0.5 text-xs underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none disabled:opacity-40">+ name it</button>
      </span>
    );
  }
  return (
    <span className="group inline-flex min-w-0 items-baseline gap-1" onDoubleClick={() => !disabled && setDraft(name)}>
      <span className="truncate font-medium" data-testid={testId}>{name}</span>
      <button type="button" onClick={() => setDraft(name)} disabled={disabled} aria-label={`Rename “${name}”`} title="Rename (or double-click the name)" data-testid={`${testId}-edit`}
        className="text-muted-foreground hover:text-foreground self-center rounded p-0.5 opacity-60 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none disabled:opacity-30">
        <Pencil className="h-3 w-3" aria-hidden="true" />
      </button>
    </span>
  );
}
