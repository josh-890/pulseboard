"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { setIntensityModelAction } from "@/lib/actions/intensity-catalog-actions";

export type IntensityModelSwitchProps = {
  model: "acts" | "spheres" | "description";
};

const MODELS = [
  { id: "acts", label: "Acts", hint: "The current model: acts ticked per person, the act picker" },
  { id: "spheres", label: "Spheres", hint: "The new model (ADR-0036 round 6): photo acts from the rating card. Switching writes every value first" },
  { id: "description", label: "Description", hint: "The scene description (2026-12-15): photos are described, their acts derived; the Szenen; the old cards only show. Switch on the switch day (the script does it)" },
] as const;

// Which model the views read (S5): set cards, filters, rated / unrated, peaks — and which rating panel opens by
// default. Switch to Spheres after the migration script ran; switching back is possible until the old model retires.
export function IntensityModelSwitch({ model }: IntensityModelSwitchProps) {
  const [pending, start] = useTransition();
  const [current, setCurrent] = useState(model);
  const choose = (next: "acts" | "spheres" | "description") => {
    if (next === current) return;
    start(async () => {
      const r = await setIntensityModelAction(next);
      if (!r.success) { toast.error(r.error); return; }
      setCurrent(next);
      toast.success(next === "acts" ? "Views read the acts again" : next === "description" ? `Rated by describing — ${r.values ?? 0} values written` : `Views read the spheres — ${r.values ?? 0} values written`);
    });
  };
  return (
    <div className="glass flex flex-wrap items-center gap-3 rounded-xl px-4 py-3" role="radiogroup" aria-label="Intensity model">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">Model the views read</div>
        <p className="text-xs text-muted-foreground">Set cards, filters, rated / unrated and the rating panel follow it. Run the migration before switching to Spheres.</p>
      </div>
      <div className="flex items-center gap-1 rounded-lg border border-white/15 p-0.5">
        {MODELS.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={current === m.id}
            disabled={pending}
            title={m.hint}
            onClick={() => choose(m.id)}
            className={cn(
              "rounded-md px-3 py-1 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
              current === m.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {m.label}
          </button>
        ))}
        {pending && <Loader2 size={14} className="mx-1 animate-spin text-muted-foreground" aria-label="Switching" />}
      </div>
    </div>
  );
}
