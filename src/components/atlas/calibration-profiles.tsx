"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setProfileReferenceAction } from "@/lib/actions/scale-calibration-actions";
import type { ScaleAttributeView } from "@/lib/scale-calibration";
import type { CalibrationProfile } from "@/lib/services/scale-calibration-service";

export type CalibrationProfilesProps = {
  profiles: CalibrationProfile[];
  attributes: ScaleAttributeView[];
  templates: { id: string; name: string; strand: string | null }[];
};

// The boundaries' and anchors' profiles (2026-12-20): their level on every attribute ("–" = not applicable) and the
// reference template whose photos round 1 shows.
export function CalibrationProfiles({ profiles, attributes, templates }: CalibrationProfilesProps) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const shown = profiles.filter((p) => p.kind !== "SYNTHETIC");
  const strands = [...new Set(templates.map((t) => t.strand ?? "Other"))];
  const choose = (profileId: string, templateId: string) =>
    start(async () => {
      setError(null);
      const r = await setProfileReferenceAction(profileId, templateId || null);
      if (!r.success) setError(r.error);
      else router.refresh();
    });
  return (
    <details className="rounded-xl border border-white/15 bg-white/5 p-3" data-testid="calibration-profiles">
      <summary className="cursor-pointer text-sm font-medium">Profiles and references ({shown.length})</summary>
      {error && <p role="alert" className="mt-2 text-sm text-red-400">{error}</p>}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-muted-foreground text-left text-xs">
              <th className="py-1 pr-3 font-medium">Profile</th>
              {attributes.map((a) => (
                <th key={a.key} className="px-1 py-1 text-center font-mono font-medium" title={a.name}>{a.key}</th>
              ))}
              <th className="py-1 pl-3 font-medium">Reference</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id} className="border-t border-white/10">
                <td className="py-1.5 pr-3">
                  <div className="font-medium">{p.label}</div>
                  {p.vignette && <div className="text-muted-foreground text-xs">{p.vignette}</div>}
                </td>
                {attributes.map((a) => (
                  <td key={a.key} className="px-1 text-center tabular-nums">{p.levels[a.key] ?? "–"}</td>
                ))}
                <td className="py-1.5 pl-3">
                  <label className="sr-only" htmlFor={`ref-${p.id}`}>Reference for {p.label}</label>
                  <select
                    id={`ref-${p.id}`}
                    value={p.referenceTemplateId ?? ""}
                    disabled={pending}
                    onChange={(e) => choose(p.id, e.target.value)}
                    className="w-48 max-w-full rounded-md border border-white/15 bg-transparent px-2 py-1 text-xs disabled:opacity-50"
                  >
                    <option value="">— none —</option>
                    {strands.map((s) => (
                      <optgroup key={s} label={s}>
                        {templates.filter((t) => (t.strand ?? "Other") === s).map((t) => (
                          <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
