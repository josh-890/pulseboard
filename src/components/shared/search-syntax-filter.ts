// The search syntax inside cmdk lists (2026-12-10): plain words keep cmdk's own fuzzy ranking; a sign or a field
// (mar*, *ez, =x, !x, name:…) switches to the syntax — an item matches or it does not.
import { defaultFilter } from "cmdk";
import { matchesSearch, parseSearch, usesSyntax, type SearchField } from "@/lib/search-query";

type Values = Record<string, string | readonly (string | null | undefined)[] | null | undefined>;

/** `valuesOf` turns an item's value and keywords into its fields; items it returns null for (Create …) always show */
export function syntaxFilter(fields: readonly SearchField[], valuesOf: (value: string, keywords: string[]) => Values | null) {
  return (value: string, search: string, keywords?: string[]): number => {
    const terms = parseSearch(search, fields);
    if (!usesSyntax(terms)) return defaultFilter(value, search, keywords);
    const values = valuesOf(value, keywords ?? []);
    return values === null || matchesSearch(values, terms) ? 1 : 0;
  };
}
