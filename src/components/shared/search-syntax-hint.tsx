"use client";

import { HelpCircle } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { describeSearch, parseSearch, usesSyntax, type SearchField } from "@/lib/search-query";

export type SearchSyntaxHintProps = {
  /** The box's current text — the chips say how it was read */
  query: string;
  /** The fields this box knows for "key:" */
  fields?: readonly SearchField[];
  /** Dark surfaces (the viewer, the rating card) */
  dark?: boolean;
  className?: string;
};

const RULES: [string, string][] = [
  ["mar", "contains mar — as always"],
  ["mar*", "a word begins with mar (^mar the same)"],
  ["*ez", "a word ends with ez"],
  ["=anna", "the whole text is anna"],
  ["!lop  -lop", "does not contain lop"],
  ['"anna m"', "the phrase, spaces included"],
];

// The search syntax at a box (2026-12-10): a small "?" with the rules and this box's fields, and — once a sign is
// typed — chips saying how the query was read. Plain words search as before.
export function SearchSyntaxHelp({ fields = [], dark = false, className }: Omit<SearchSyntaxHintProps, "query">) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Search syntax" title="Search syntax: mar* · *ez · =exact · !not · field:"
          className={cn("inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            dark ? "text-white/45 hover:bg-white/10 hover:text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground", className)}>
          <HelpCircle size={14} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 text-xs">
        <p className="mb-2 font-semibold">Search syntax</p>
        <table className="w-full">
          <tbody>
            {RULES.map(([q, m]) => (
              <tr key={q}><td className="py-0.5 pr-3 font-mono">{q}</td><td className="py-0.5 text-muted-foreground">{m}</td></tr>
            ))}
            {fields.length > 0 && (
              <tr><td colSpan={2} className="pt-2 font-semibold">Only one field</td></tr>
            )}
            {fields.map((f) => (
              <tr key={f.key}><td className="py-0.5 pr-3 font-mono">{f.key}:mar*</td><td className="py-0.5 text-muted-foreground">only in {f.label}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-muted-foreground">Several words: all must match. Case does not matter.</p>
      </PopoverContent>
    </Popover>
  );
}

/** The chips under a box: shown only while the query uses a sign or a field */
export function SearchSyntaxChips({ query, fields = [], dark = false, className }: SearchSyntaxHintProps) {
  const terms = parseSearch(query, fields);
  if (!usesSyntax(terms)) return null;
  return (
    <div className={cn("flex flex-wrap gap-1", className)} aria-live="polite" data-testid="search-syntax-chips">
      {describeSearch(terms, fields).map((d, i) => (
        <span key={i} className={cn("rounded-full border px-2 py-0.5 text-[10px]", dark ? "border-white/20 bg-white/5 text-white/70" : "border-border bg-muted/40 text-muted-foreground")}>{d}</span>
      ))}
    </div>
  );
}
