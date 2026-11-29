"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { updateIntensityActAction, updateIntensityActletAction } from "@/lib/actions/intensity-catalog-actions";

/**
 * An act's level and an actlet's points, edited where they are judged (the
 * Level wall's panel, the compare stage) — the catalog's own edit, then the
 * page reloads its data so the entry shows where it now belongs.
 */
export function useLevelEdit() {
  const router = useRouter();
  const save = useCallback(
    async (fn: () => Promise<{ success: boolean; error?: string }>) => {
      const r = await fn();
      if (!r.success) toast.error(r.error ?? "Could not save");
      router.refresh();
    },
    [router],
  );
  return {
    saveLevel: (actId: string, level: number) => save(() => updateIntensityActAction(actId, { level })),
    savePoints: (actletId: string, points: number) => save(() => updateIntensityActletAction(actletId, { points })),
  };
}
