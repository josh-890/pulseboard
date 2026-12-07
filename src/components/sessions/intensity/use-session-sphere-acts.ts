"use client";

import { useCallback, useEffect, useState } from "react";
import { getRatingCardDataAction } from "@/lib/actions/photo-act-actions";
import type { SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import type { PhotoActRow } from "@/lib/services/photo-act-service";

export type SessionSphereActs = { catalog: SpheresCatalog; acts: PhotoActRow[] };

/** The session's photo acts with their cached values and the spheres catalogue — the gallery panel in the spheres
 * model (S5b); `reload` after the card saved */
export function useSessionSphereActs(sessionId: string, enabled: boolean) {
  const [data, setData] = useState<SessionSphereActs | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void getRatingCardDataAction(sessionId).then((r) => {
      if (live && r.success) setData({ catalog: r.catalog, acts: r.acts });
    });
    return () => { live = false; };
  }, [sessionId, enabled, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data, reload };
}
