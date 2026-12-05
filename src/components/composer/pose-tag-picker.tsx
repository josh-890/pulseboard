"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";

export type PoseTagPickerProps = {
  tags: { id: string; name: string; group: string }[];
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
};

/** The tags a sketch illustrates (2026-12-05): chips plus a search over the Composer's tags */
export function PoseTagPicker({ tags, value, onChange, disabled }: PoseTagPickerProps) {
  const [q, setQ] = useState("");
  const byId = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);
  const hits = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return [];
    return tags.filter((t) => !value.includes(t.id) && (t.name.toLowerCase().includes(n) || t.group.toLowerCase().includes(n))).slice(0, 8);
  }, [q, tags, value]);

  const add = (id: string) => {
    onChange([...value, id]);
    setQ("");
  };

  return (
    <div className="space-y-1.5" data-testid="pose-tag-picker">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {value.map((id) => (
            <li key={id} className="inline-flex items-center gap-1 rounded-full bg-primary/10 py-0.5 pl-2 pr-1 text-xs text-primary">
              {byId.get(id)?.name ?? id}
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(value.filter((v) => v !== id))}
                aria-label={`Unlink ${byId.get(id)?.name ?? id}`}
                className="rounded-full p-0.5 hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X size={11} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        type="search"
        value={q}
        disabled={disabled}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && hits[0]) {
            e.preventDefault();
            add(hits[0].id);
          }
        }}
        placeholder="Link a tag…"
        aria-label="Search a tag to link"
        className="w-full rounded-md border border-border/60 bg-background/60 px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      />
      {hits.length > 0 && (
        <ul role="listbox" aria-label="Matching tags" className="max-h-40 overflow-y-auto rounded-md border border-border/60 bg-popover p-0.5 text-sm shadow-sm">
          {hits.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => add(t.id)}
                className="flex w-full items-baseline gap-2 rounded px-2 py-1 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
              >
                <span>{t.name}</span>
                <span className="text-xs text-muted-foreground">{t.group}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
