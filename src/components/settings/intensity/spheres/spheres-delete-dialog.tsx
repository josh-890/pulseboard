"use client";

import { useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { EditActionResult } from "@/lib/intensity-spheres-editor";

export type SpheresDeleteDialogProps = {
  /** "step D8 Wide open" */
  what: string;
  /** Where its acts may go */
  targets: { id: string; label: string }[];
  /** An option may go to none (its acts lose it) */
  allowNone?: boolean;
  loadUsage: () => Promise<EditActionResult>;
  onDelete: (moveToId: string | null) => Promise<unknown>;
  onClose: () => void;
};

// Delete with "Move to…" (S4, grilled 2026-12-07): unused goes at once; in use, its acts (and presets) move to the
// target chosen, then it is deleted and the values are written again.
export function SpheresDeleteDialog({ what, targets, allowNone, loadUsage, onDelete, onClose }: SpheresDeleteDialogProps) {
  const [usage, setUsage] = useState<{ acts: number; presets: number } | null>(null);
  const [target, setTarget] = useState<string>(targets[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    loadUsage().then((r) => live && setUsage(r.usage ?? { acts: 0, presets: 0 }));
    return () => {
      live = false;
    };
  }, [loadUsage]);
  const used = !!usage && usage.acts + usage.presets > 0;
  const blocked = used && !target && !allowNone;

  async function confirm() {
    setBusy(true);
    try {
      await onDelete(used ? target || null : null);
      onClose();
    } catch {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Delete {what}?</DialogTitle>
          <DialogDescription>
            {!usage ? "Counting its acts…" : used ? `Used in ${usage.acts} ${usage.acts === 1 ? "act" : "acts"}${usage.presets ? ` and ${usage.presets} ${usage.presets === 1 ? "preset" : "presets"}` : ""}. Move them first:` : "Nothing uses it."}
          </DialogDescription>
        </DialogHeader>
        {used && (
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Move to</span>
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              aria-label="Move its acts to"
              className="h-8 min-w-0 flex-1 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
            >
              {allowNone && <option value="">— none (the acts lose it)</option>}
              {targets.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </label>
        )}
        {used && !targets.length && !allowNone && <p className="text-sm text-destructive">There is nothing to move them to.</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" disabled={!usage || busy || blocked} onClick={confirm}>
            {busy ? <Loader2 className="animate-spin" /> : <Trash2 />}
            {used ? "Move & delete" : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
