"use client";

import { useRef, useState, useTransition } from "react";
import { AlertTriangle, Download, Loader2, Pencil, Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { applySpheresImportAction, previewSpheresImportAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { describeImpact, type CatalogImpact } from "@/lib/intensity-spheres-editor";
import type { SpheresChange } from "@/lib/intensity-spheres-transfer";
import { cn } from "@/lib/utils";

type Preview = { changes: SpheresChange[]; unchanged: number; fingerprint: string; problems: string[] };

// Export / import of the spheres catalogue (S4d): a JSON file by names. The import shows what it would add and change
// — it never deletes — and what blocks it, before anything is written; then every value is written again.
export function SpheresTransfer() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [reading, startReading] = useTransition();
  const [applying, startApplying] = useTransition();

  const close = () => {
    setFile(null);
    setPreview(null);
    if (input.current) input.current.value = "";
  };
  const choose = (f: File | undefined) => {
    if (!f) return;
    setFile(f);
    setPreview(null);
    startReading(async () => {
      const form = new FormData();
      form.set("file", f);
      const r = await previewSpheresImportAction(form);
      if (!r.success) {
        toast.error(r.error);
        close();
        return;
      }
      setPreview(r.preview);
    });
  };
  const apply = () => {
    if (!file || !preview) return;
    startApplying(async () => {
      const form = new FormData();
      form.set("file", file);
      form.set("fingerprint", preview.fingerprint);
      const r = await applySpheresImportAction(form);
      if (!r.success) {
        toast.error(r.error ?? "The import failed");
        return;
      }
      toast.success(`Spheres catalogue imported — ${preview.changes.length} ${preview.changes.length === 1 ? "change" : "changes"} · ${describeImpact(r.impact as CatalogImpact)}`);
      close();
      router.refresh();
    });
  };

  const byArea = new Map<string, SpheresChange[]>();
  for (const c of preview?.changes ?? []) byArea.set(c.area, [...(byArea.get(c.area) ?? []), c]);
  const blocked = !!preview?.problems.length;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" asChild>
        <a href="/api/intensity-spheres/export" download title="The spheres catalogue as a JSON file — import it here or in the other tenant">
          <Download size={14} aria-hidden="true" /> Export
        </a>
      </Button>
      <Button variant="outline" size="sm" onClick={() => input.current?.click()} disabled={reading} title="Import a spheres catalogue file — previewed first">
        {reading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} aria-hidden="true" />} Import…
      </Button>
      <input ref={input} type="file" accept="application/json,.json" className="hidden" aria-label="Spheres catalogue file" onChange={(e) => choose(e.target.files?.[0])} />

      <Dialog open={!!preview} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Import {file?.name}</DialogTitle>
            <DialogDescription>
              {preview && (preview.changes.length
                ? `${preview.changes.length} ${preview.changes.length === 1 ? "change" : "changes"}, ${preview.unchanged} unchanged. Nothing is deleted; what the file does not name stays.`
                : `Nothing to do — all ${preview.unchanged} entries are the same.`)}
            </DialogDescription>
          </DialogHeader>
          {preview?.problems.map((p) => (
            <p key={p} className="flex items-start gap-1.5 text-sm text-destructive"><AlertTriangle size={14} className="mt-0.5 shrink-0" /> {p}</p>
          ))}
          <div className="space-y-3" data-testid="spheres-import-changes">
            {[...byArea].map(([area, list]) => (
              <section key={area}>
                <h3 className="text-sm font-semibold">{area}</h3>
                <ul className="space-y-0.5">
                  {list.map((c, i) => {
                    const Icon = c.kind === "add" ? Plus : Pencil;
                    return (
                      <li key={i} className="text-sm">
                        <span className={cn("inline-flex items-center gap-1", c.kind === "add" ? "text-emerald-600 dark:text-emerald-400" : "text-sky-600 dark:text-sky-400")}>
                          <Icon size={12} aria-label={c.kind === "add" ? "added" : "changed"} /> {c.what}
                        </span>
                        {c.details.map((d) => <span key={d} className="block pl-4 font-mono text-xs text-muted-foreground">{d}</span>)}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={close}>Cancel</Button>
            <Button onClick={apply} disabled={applying || blocked || !preview?.changes.length}>
              {applying && <Loader2 className="animate-spin" />} Apply
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
