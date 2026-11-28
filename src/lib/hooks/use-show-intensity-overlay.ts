"use client";

import { useStoredValue } from "./use-stored-value";

// The intensity pill on the photo in the viewer (2026-11-28): on unless
// switched off in the info panel (Intensity). Per browser.
export function useShowIntensityOverlay(): [boolean, (on: boolean) => void] {
  const [value, set] = useStoredValue<"on" | "off">("lightbox.intensityOverlay", "on");
  return [value === "on", (on: boolean) => set(on ? "on" : "off")];
}
