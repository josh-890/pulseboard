"use client";

import { useStoredValue } from "./use-stored-value";

// The set count on gallery tiles (2026-11-28): rarely needed, so off unless
// switched on — in the viewer's info panel (Info). Per browser, live in every grid.
export function useShowSetCount(): [boolean, (on: boolean) => void] {
  const [value, set] = useStoredValue<"on" | "off">("gallery.tiles.setCount", "off");
  return [value === "on", (on: boolean) => set(on ? "on" : "off")];
}
