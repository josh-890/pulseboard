"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { setPersonStandingExtrasAction } from "@/lib/actions/intensity-actions";
import { formatPoints } from "@/lib/intensity";
import { cn } from "@/lib/utils";
import type { PersonIntensityData } from "./types";

export type IntensityStandingExtrasProps = {
  standing: NonNullable<PersonIntensityData["standing"]>;
};

// Extras that stand for the person in every session (2026-11-30) — a cultural
// taboo raises every hurdle of hers. Inherited on read by each session (where
// it can be switched off), named in every value it lifts.
export function IntensityStandingExtras({ standing }: IntensityStandingExtrasProps) {
  const router = useRouter();
  const [selected, setSelected] = useState(standing.selected);
  const [pending, startTransition] = useTransition();
  if (standing.extras.length === 0) return null;

  const toggle = (id: string) => {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    setSelected(next);
    startTransition(async () => {
      const r = await setPersonStandingExtrasAction(standing.personId, next);
      if (!r.success) {
        toast.error(r.error ?? "Could not save");
        setSelected(standing.selected);
      }
      router.refresh();
    });
  };

  return (
    <section aria-labelledby="intensity-standing-title" className="rounded-xl border border-white/15 bg-card/50 p-3" data-testid="intensity-standing">
      <h3 id="intensity-standing-title" className="text-sm font-semibold">
        For her in every session{" "}
        <span className="font-normal text-muted-foreground">— an extra set here lifts each of her sessions; a session can switch it off</span>
      </h3>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {standing.extras.map((e) => {
          const on = selected.includes(e.id);
          return (
            <button
              key={e.id}
              type="button"
              aria-pressed={on}
              disabled={pending}
              onClick={() => toggle(e.id)}
              className={cn(
                "inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-0.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
                on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {e.name} <span className="tabular-nums opacity-75">{formatPoints(e.points)}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
