"use client";

import type { PoseViewSetting } from "@/lib/composer";
import { ComposerSegmented } from "./composer-segmented";

export type ComposerPoseViewProps = {
  /** Set here; null = inherited */
  value: PoseViewSetting | null;
  /** What it inherits (the facet's or section's), shown on the Inherit option */
  inherited: PoseViewSetting | null;
  /** What it inherits from — "section", "facet" */
  from: string;
  disabled?: boolean;
  onChange: (value: PoseViewSetting | null) => void;
  testId?: string;
};

const LABEL: Record<PoseViewSetting, string> = { side: "side", front: "front", none: "off" };

/**
 * The view pose variants are drawn in, set on a facet or value (2026-12-06): inherit, off, from
 * the side, from the front — the narrowest set wins (value, facet, section).
 */
export function ComposerPoseView({ value, inherited, from, disabled, onChange, testId }: ComposerPoseViewProps) {
  return (
    <ComposerSegmented<"inherit" | PoseViewSetting>
      label="Pose variants drawn"
      value={value ?? "inherit"}
      disabled={disabled}
      options={[
        { value: "inherit", label: `As ${from} (${LABEL[inherited ?? "none"]})`, hint: `Takes the ${from}'s view` },
        { value: "none", label: "Off", hint: "No variants of the base sketches" },
        { value: "side", label: "From the side", hint: "Differs forward and back (knees up, lean)" },
        { value: "front", label: "From the front", hint: "Differs left and right (apart, crossed, tilted)" },
      ]}
      onChange={(v) => onChange(v === "inherit" ? null : v)}
      testId={testId}
    />
  );
}
