"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Loader2, X } from "lucide-react";
import type { DescriptionDraft, EditorData, TransferParts, TransferRow } from "@/lib/services/description-editor-service";
import { applyTransferAction, previewTransferAction } from "@/lib/actions/description-editor-actions";
import { cn } from "@/lib/utils";
import { personLabel } from "./description-model";

export type DescriptionTransferProps = {
  data: EditorData;
  draft: DescriptionDraft;
  targets: string[];
  onClose: () => void;
  /** After the transfer: how many photos were written */
  onDone: (n: number) => void;
};

const fmt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const PARTS: { id: keyof TransferParts; label: string; hint: string }[] = [
  { id: "sentences", label: "Sentences", hint: "who does what — the arrows" },
  { id: "people", label: "People", hint: "aroused · mood · abuse" },
  { id: "photo", label: "Photo", hint: "focus · Exposure · Details · public — mostly differs per photo" },
];

// The transfer to marked photos (S4c, decided 2026-12-15 — Lightroom's "Sync settings"): choose the parts, they replace
// the photo's own; a photo already described says it is overwritten and can be left out; same session only. Values
// before → after per photo (the highest per woman), nothing written until Transfer.
export function DescriptionTransfer({ data, draft, targets, onClose, onDone }: DescriptionTransferProps) {
  const [parts, setParts] = useState<TransferParts>({ sentences: true, people: true, photo: false });
  const [rows, setRows] = useState<TransferRow[] | null>(null);
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const partsKey = JSON.stringify(parts);

  useEffect(() => {
    let alive = true;
    setRows(null);
    previewTransferAction(data.mediaItemId, draft, targets, parts).then((r) => {
      if (!alive) return;
      if (r.success) setRows(r.data);
      else setError(r.error);
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the parts' key stands for the parts
  }, [partsKey, data.mediaItemId, targets.join(",")]);

  const chosen = (rows ?? []).filter((r) => !skip.has(r.mediaItemId));
  const anyPart = parts.sentences || parts.people || parts.photo;
  const transfer = async () => {
    setBusy(true);
    const r = await applyTransferAction(data.mediaItemId, draft, chosen.map((x) => x.mediaItemId), parts);
    setBusy(false);
    if (!r.success) { toast.error(r.error); return; }
    toast.success(`Description transferred to ${r.data} photo${r.data === 1 ? "" : "s"}`);
    onDone(r.data);
  };
  const peak = (v: Record<string, number>) => Object.entries(v).map(([w, x]) => `${personLabel(data, { w }, true)} ${fmt(x)}`).join(" · ") || "—";

  return (
    <div role="dialog" aria-label="Transfer to the marked photos" className="absolute inset-0 z-20 flex flex-col bg-zinc-950/95 p-3 text-white" data-testid="description-transfer"
      onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); } }}>
      <div className="flex items-center gap-2">
        <h3 className="text-[12px] font-semibold uppercase tracking-wide text-white/70">Transfer to {targets.length} marked photo{targets.length === 1 ? "" : "s"}</h3>
        <button type="button" onClick={onClose} aria-label="Close" className="ml-auto rounded p-1 text-white/60 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"><X size={14} /></button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <span className="mr-1 text-[11px] text-white/50">parts</span>
        {PARTS.map((p) => (
          <button key={p.id} type="button" aria-pressed={parts[p.id]} title={p.hint} onClick={() => setParts({ ...parts, [p.id]: !parts[p.id] })}
            className={cn("rounded-md border px-2 py-0.5 text-[12px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
              parts[p.id] ? "border-sky-400/70 bg-sky-400/25 font-semibold" : "border-white/20 text-white/70 hover:bg-white/10")}>
            {parts[p.id] ? "✓ " : ""}{p.label}
          </button>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-white/45">The chosen parts replace the photo&apos;s own; the rest of each photo&apos;s description stays.</p>
      <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
        {error && <p className="text-[12px] text-red-300">{error}</p>}
        {!rows && !error && <p className="flex items-center gap-2 text-[12px] text-white/60"><Loader2 size={13} className="animate-spin" /> Working out the values…</p>}
        {rows && rows.length === 0 && <p className="text-[12px] italic text-white/50">No marked photo of this session — mark photos with m or Ctrl-click in the filmstrip.</p>}
        <ul className="space-y-1">
          {(rows ?? []).map((r) => {
            const on = !skip.has(r.mediaItemId);
            return (
              <li key={r.mediaItemId}>
                <label className={cn("flex cursor-pointer items-start gap-2 rounded-md border px-2 py-1 text-[12px]", on ? "border-white/15 bg-white/[0.04]" : "border-white/5 text-white/45")}>
                  <input type="checkbox" checked={on} onChange={() => setSkip((s) => { const n = new Set(s); if (on) n.add(r.mediaItemId); else n.delete(r.mediaItemId); return n; })} className="mt-0.5 accent-sky-400" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.fileName}</span>
                    <span className="block text-[11px] text-white/55">
                      {r.described ? <span className="inline-flex items-center gap-1 text-amber-200"><AlertTriangle size={11} /> described — {on ? "overwrites" : "kept"}</span> : on ? "empty → described" : "left out"}
                    </span>
                    <span className="block text-[11px] tabular-nums text-white/60">{peak(r.before)} → {peak(r.after)}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="mt-2 flex items-center justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-md px-2 py-1 text-[12px] text-white/70 hover:bg-white/10">Cancel</button>
        <button type="button" onClick={transfer} disabled={busy || !rows || !chosen.length || !anyPart}
          className="inline-flex items-center gap-1 rounded-md bg-sky-400 px-3 py-1 text-[12px] font-semibold text-black hover:bg-sky-300 disabled:opacity-40">
          {busy && <Loader2 size={12} className="animate-spin" />} Transfer to {chosen.length}
        </button>
      </div>
    </div>
  );
}
