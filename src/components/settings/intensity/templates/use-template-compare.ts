"use client";

import { useCallback, useMemo } from "react";
import { useStoredValue } from "@/lib/hooks/use-stored-value";

export type CompareFirst = { id: string; name: string };

export const compareHref = (a: string, b: string) => `/settings/catalogs/intensity/templates/compare?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`;

/** The first template picked for a comparison (2026-12-16) — kept for this tab while one picks the second */
export function useTemplateCompare() {
  const [raw, setRaw] = useStoredValue<string>("template-compare-first", "");
  const first = useMemo<CompareFirst | null>(() => { try { return raw ? (JSON.parse(raw) as CompareFirst) : null; } catch { return null; } }, [raw]);
  const setFirst = useCallback((f: CompareFirst | null) => setRaw(f ? JSON.stringify(f) : ""), [setRaw]);
  return { first, setFirst };
}
