"use client";

import { useEffect, useState } from "react";
import { getActAnchorsAction } from "@/lib/actions/intensity-actions";
import type { ActAnchorPhoto } from "@/lib/services/intensity-atlas-service";

// One load per act while the page lives — the anchors change in the Atlas, not here
const cache = new Map<string, Promise<ActAnchorPhoto[]>>();

function load(actId: string) {
  let p = cache.get(actId);
  if (!p) {
    p = getActAnchorsAction(actId).catch(() => {
      cache.delete(actId);
      return [];
    });
    cache.set(actId, p);
  }
  return p;
}

/** The act's anchors for the picker's hover preview (S4); null while loading */
export function useActAnchors(actId: string | null): ActAnchorPhoto[] | null {
  const [got, setGot] = useState<{ actId: string; photos: ActAnchorPhoto[] } | null>(null);
  useEffect(() => {
    if (!actId) return;
    let live = true;
    void load(actId).then((photos) => {
      if (live) setGot({ actId, photos });
    });
    return () => {
      live = false;
    };
  }, [actId]);
  return actId && got?.actId === actId ? got.photos : null;
}
