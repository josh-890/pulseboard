"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getBaseSketchAction } from "@/lib/actions/pose-sketch-actions";
import type { PoseView } from "@/lib/pose-figure";
import type { PoseSketchRow } from "@/lib/services/pose-sketch-service";
import { PoseTracerDialog } from "./pose-tracer-dialog";

export type PoseDeriveLauncherProps = {
  base: { id: string; name: string };
  tag: { id: string; name: string };
  view: PoseView;
  emphasis: string[];
  onClose: () => void;
  onSaved?: () => void;
};

/**
 * From a Composer tile that fell back to its ★ (2026-12-06): fetch the chosen posture's base
 * sketch in the value's view and open the tracer on a variant of it — or say where to draw
 * the base sketch first.
 */
export function PoseDeriveLauncher({ base, tag, view, emphasis, onClose, onSaved }: PoseDeriveLauncherProps) {
  const [parent, setParent] = useState<PoseSketchRow | null>(null);

  useEffect(() => {
    let live = true;
    void getBaseSketchAction(base.id, view).then((row) => {
      if (!live) return;
      if (row) return setParent(row);
      toast.info(`No ${view} base sketch for ${base.name} yet — draw it under Settings → Composer → Sketches, then derive ${tag.name} from it.`);
      onClose();
    });
    return () => {
      live = false;
    };
  }, [base.id, base.name, tag.name, view, onClose]);

  if (!parent) return null;
  return <PoseTracerDialog target={{ kind: "variant", parent, tagId: tag.id, tagName: tag.name, emphasis }} onClose={onClose} onSaved={() => onSaved?.()} />;
}
