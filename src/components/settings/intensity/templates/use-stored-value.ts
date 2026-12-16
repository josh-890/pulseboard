"use client";

import { useCallback, useSyncExternalStore } from "react";

const EVENT = "pulseboard-stored-value";
type Area = "local" | "session";
const area = (a: Area) => { try { return a === "local" ? localStorage : sessionStorage; } catch { return null; } };

const subscribe = (fn: () => void) => {
  window.addEventListener(EVENT, fn);
  window.addEventListener("storage", fn);
  return () => { window.removeEventListener(EVENT, fn); window.removeEventListener("storage", fn); };
};

/** A per-viewer value kept in browser storage (2026-12-16) — the server render and the first paint use `fallback`
 *  (no hydration mismatch); storage may be off, then it lives only in memory for the page. */
export function useStoredValue(key: string, fallback: string, where: Area = "local"): [string, (v: string | null) => void] {
  const value = useSyncExternalStore(subscribe, () => { try { return area(where)?.getItem(key) ?? fallback; } catch { return fallback; } }, () => fallback);
  const set = useCallback((v: string | null) => {
    try { const s = area(where); if (v == null) s?.removeItem(key); else s?.setItem(key, v); } catch { /* storage off */ }
    window.dispatchEvent(new Event(EVENT));
  }, [key, where]);
  return [value, set];
}
