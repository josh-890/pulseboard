"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { describeImpact, type EditActionResult } from "@/lib/intensity-spheres-editor";

/**
 * Runs an editor action (S4): a failure toasts and throws, so the inline field puts its old text back; a value change
 * toasts its impact with Undo (which sends the old value through the same action).
 */
export function useSpheresEdit() {
  const router = useRouter();

  async function save(action: () => Promise<EditActionResult>, undo?: () => Promise<EditActionResult>): Promise<EditActionResult> {
    const r = await action();
    if (!r.success) {
      toast.error(r.error ?? "Could not save");
      throw new Error(r.error);
    }
    router.refresh();
    if (!undo && r.impact?.changed) toast(describeImpact(r.impact));
    if (undo && r.impact) {
      toast(describeImpact(r.impact), {
        action: {
          label: "Undo",
          onClick: () => {
            undo().then((u) => {
              if (!u.success) toast.error(u.error ?? "Could not undo");
              else {
                router.refresh();
                toast(`Undone · ${u.impact ? describeImpact(u.impact) : ""}`);
              }
            });
          },
        },
      });
    }
    return r;
  }

  /** For buttons: errors are already toasted */
  function run(action: () => Promise<EditActionResult>, undo?: () => Promise<EditActionResult>) {
    save(action, undo).catch(() => {});
  }

  return { save, run };
}
