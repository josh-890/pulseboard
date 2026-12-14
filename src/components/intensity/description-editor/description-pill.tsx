"use client";

import { useState, type ReactNode } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type DescriptionPillOption = { id: string; label: string; hint?: string; group?: string };

export type DescriptionPillProps = {
  /** What the pill shows */
  children: ReactNode;
  /** The options to choose from — none: a plain pill */
  options?: DescriptionPillOption[];
  value?: string | null;
  onChange?: (id: string | null) => void;
  /** Offer "—" to clear */
  clearable?: boolean;
  label: string;
  /** A longer text on hover (the full name) */
  title?: string;
  tone?: "person" | "port" | "verb" | "detail" | "muted";
  className?: string;
};

const TONE = {
  person: "border-sky-400/50 bg-sky-400/15 text-sky-50",
  port: "border-violet-400/50 bg-violet-400/15 text-violet-50",
  verb: "border-white/25 bg-white/10 text-white",
  detail: "border-white/15 bg-white/[0.04] text-white/80",
  muted: "border-dashed border-white/20 bg-transparent text-white/50",
} as const;

// A pill of the description editor (S4a): click to change — a short list, filtered by what the sentence allows.
export function DescriptionPill({ children, options, value, onChange, clearable, label, title, tone = "detail", className }: DescriptionPillProps) {
  const [open, setOpen] = useState(false);
  const cls = cn(
    "inline-flex max-w-full items-center gap-1 truncate rounded-full border px-2 py-0.5 text-[12px] leading-5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 [@media(pointer:coarse)]:min-h-8",
    TONE[tone],
    options && "hover:brightness-125",
    className,
  );
  if (!options || !onChange) return <span className={cls} aria-label={label} title={title}>{children}</span>;
  const groups = [...new Set(options.map((o) => o.group ?? ""))];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={cls} aria-label={label} title={title} aria-haspopup="listbox">{children}</button>
      </PopoverTrigger>
      <PopoverContent align="start" className="dark max-h-72 w-60 overflow-y-auto border-white/15 bg-zinc-900 p-1 text-white">
        <ul role="listbox" aria-label={label} className="space-y-0.5">
          {clearable && (
            <li><button type="button" role="option" aria-selected={value == null} onClick={() => { onChange(null); setOpen(false); }}
              className="w-full rounded px-2 py-1 text-left text-[12px] text-white/60 hover:bg-white/10">—</button></li>
          )}
          {groups.map((g) => (
            <li key={g || "_"}>
              {g && <p className="px-2 pt-1.5 text-[10px] uppercase tracking-wider text-white/40">{g}</p>}
              <ul>
                {options.filter((o) => (o.group ?? "") === g).map((o) => (
                  <li key={o.id}>
                    <button type="button" role="option" aria-selected={o.id === value} title={o.hint} onClick={() => { onChange(o.id); setOpen(false); }}
                      className={cn("w-full rounded px-2 py-1 text-left text-[12px] hover:bg-white/10", o.id === value && "bg-sky-400/20 text-white")}>
                      {o.label}
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
          {!options.length && <li className="px-2 py-1 text-[12px] italic text-white/50">Nothing fits here</li>}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
