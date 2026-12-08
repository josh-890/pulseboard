"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { SpheresObject, SpheresObjectGroup } from "@/lib/services/intensity-spheres-catalog-service";
import { groupOptions } from "@/lib/object-groups";
import { moveObjectsToGroupAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresObjectMoveDialogProps = {
  /** The group the objects are in (null = no group) */
  from: SpheresObjectGroup | null;
  objects: SpheresObject[];
  groups: SpheresObjectGroup[];
  onClose: () => void;
  /** After a move: the target group's id ("" = none), to open it */
  onMoved: (targetId: string) => void;
};

// Several objects into another group at once (2026-12-08): tick them, choose where they go.
export function SpheresObjectMoveDialog({ from, objects, groups, onClose, onMoved }: SpheresObjectMoveDialogProps) {
  const { save } = useSpheresEdit();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const targets = groupOptions(groups).filter((o) => o.group.id !== from?.id);
  const all = picked.size === objects.length;
  const flip = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Move objects from {from?.name ?? "No group"}</DialogTitle>
          <DialogDescription>Tick the objects, then choose the group they go to.</DialogDescription>
        </DialogHeader>
        <label className="flex items-center gap-2 border-b border-white/10 pb-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={all} onChange={() => setPicked(all ? new Set() : new Set(objects.map((o) => o.id)))} className="h-3.5 w-3.5 accent-primary" />
          All {objects.length}
        </label>
        <ul className="max-h-[50vh] space-y-0.5 overflow-y-auto" data-testid="object-move-list">
          {objects.map((o) => (
            <li key={o.id}>
              <label className="flex items-center gap-2 rounded px-1 py-0.5 text-sm hover:bg-muted/40">
                <input type="checkbox" checked={picked.has(o.id)} onChange={() => flip(o.id)} aria-label={`Move ${o.name}`} className="h-3.5 w-3.5 accent-primary" />
                <span className="truncate">{o.name}</span>
              </label>
            </li>
          ))}
        </ul>
        <label className="flex items-center gap-2 text-sm">
          <span className="shrink-0 text-muted-foreground">To</span>
          <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Target group"
            className="h-8 min-w-0 flex-1 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring">
            <option value="">— choose —</option>
            {from && <option value="__none">No group</option>}
            {targets.map((o) => <option key={o.group.id} value={o.group.id}>{o.path}</option>)}
          </select>
        </label>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button
            disabled={busy || picked.size === 0 || !target}
            onClick={() => {
              const groupId = target === "__none" ? null : target;
              setBusy(true);
              save(() => moveObjectsToGroupAction([...picked], groupId))
                .then(() => { onMoved(groupId ?? ""); onClose(); })
                .catch(() => {})
                .finally(() => setBusy(false));
            }}
          >
            Move {picked.size || ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
