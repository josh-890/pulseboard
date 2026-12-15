"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { Loader2, Trash2, X } from "lucide-react";
import { deleteSceneAction, ensureSceneOneAction, getSessionScenesAction, renameSceneAction, setSceneFrameAction } from "@/lib/actions/session-scene-actions";
import { DescriptionEditor } from "@/components/intensity/description-editor";
import { intensityColor } from "@/lib/intensity";
import { cn } from "@/lib/utils";

type Scenes = Extract<Awaited<ReturnType<typeof getSessionScenesAction>>, { success: true }>["data"];
type Patch = Parameters<typeof setSceneFrameAction>[2];

export type SessionSceneInspectorProps = {
  sessionId: string;
  scenes: Scenes;
  sceneId: string;
  max: number;
  onClose: () => void;
  /** After a change (deleted: the Szene is gone) */
  onChanged: (deleted?: boolean) => void;
};

const fmt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const SELECT = "h-7 rounded-md border border-white/20 bg-black/40 px-1.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-white/40";
const chip = (on: boolean) => cn("rounded-full border px-2 py-0.5 text-[12px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
  on ? "border-sky-400/60 bg-sky-400/20 text-white" : "border-white/15 text-white/60 line-through hover:text-white");

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1.5 border-t border-white/10 px-3 py-2">
      <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/50">{title}</h3>
      {children}
    </section>
  );
}

// The Szene inspector (scene-description S4d, decided 2026-12-15 — Lightroom / Final Cut / Figma inspectors): docked
// right while the gallery shows the Szene's photos. Peak per woman on top; Who (present / absent), Frames (public, played
// roles), Per woman (mood, marks), and the Szene's own description in the description editor (Szene mode, "sits").
// Every change re-derives the Szene's described photos.
export function SessionSceneInspector({ sessionId, scenes, sceneId, max, onClose, onChanged }: SessionSceneInspectorProps) {
  const s = scenes.scenes.find((x) => x.id === sceneId);
  const [madeId, setMadeId] = useState<string | null>(null);
  const realId = sceneId === "one" ? madeId : sceneId;
  const [busy, setBusy] = useState(false);
  const [played, setPlayed] = useState<{ roleId: string; a: string; b: string }>({ roleId: scenes.playedRoles[0]?.id ?? "", a: "", b: "" });
  // Szene 1 is made the first time it is opened
  useEffect(() => {
    if (sceneId !== "one") return;
    let alive = true;
    void ensureSceneOneAction(sessionId).then((r) => { if (alive && r.success) setMadeId(r.data); });
    return () => { alive = false; };
  }, [sceneId, sessionId]);
  if (!s) return null;

  const people = [...scenes.women.map((w) => ({ key: `w:${w.id}`, who: { w: w.id } as const, label: w.label.replace(/\s*\(.*\)$/, "") })),
    ...scenes.men.map((m) => ({ key: `m:${m.position}`, who: { m: m.position } as const, label: `M${m.position}` }))];
  const whoOf = (k: string) => people.find((p) => p.key === k)?.who;
  const labelOf = (w: { w: string } | { m: number }) => people.find((p) => ("w" in w && p.key === `w:${w.w}`) || ("m" in w && p.key === `m:${w.m}`))?.label ?? "?";
  const frame = async (patch: Patch) => {
    setBusy(true);
    const r = await setSceneFrameAction(sessionId, realId ?? sceneId, patch);
    setBusy(false);
    if (!r.success) { toast.error(r.error); return; }
    onChanged();
  };

  // docked to the window's right edge — a portal, so no transformed ancestor (the glass cards) can catch it
  return createPortal(
    <aside className="dark fixed bottom-0 right-0 top-14 z-40 flex w-full max-w-[420px] flex-col border-l border-white/10 bg-zinc-950/95 text-white shadow-2xl backdrop-blur"
      aria-label={`Szene ${s.number}`} data-testid="scene-inspector">
      <header className="flex items-center gap-2 px-3 py-2">
        <h2 className="text-sm font-semibold">Szene {s.number}</h2>
        <input defaultValue={s.name ?? ""} key={s.name ?? ""} placeholder="name" aria-label="Name of the Szene"
          onBlur={async (e) => { if ((e.target.value || null) !== s.name && realId) { await renameSceneAction(sessionId, realId, e.target.value || null); onChanged(); } }}
          className="h-7 min-w-0 flex-1 rounded-md border border-white/15 bg-black/30 px-2 text-xs" />
        {busy && <Loader2 size={13} className="animate-spin text-white/50" aria-label="Re-deriving" />}
        {s.number !== 1 && realId && (
          <button type="button" aria-label="Delete the Szene" title="Delete the Szene — its photos go back to Szene 1"
            onClick={async () => { if (!confirm(`Delete Szene ${s.number}? Its ${s.photos} photos go back to Szene 1.`)) return; const r = await deleteSceneAction(sessionId, realId); if (r.success) onChanged(true); else toast.error(r.error); }}
            className="rounded p-1 text-white/50 hover:bg-white/10 hover:text-white"><Trash2 size={14} /></button>
        )}
        <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-white/50 hover:bg-white/10 hover:text-white"><X size={14} /></button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2 text-[12px] text-white/60">
          <span>{s.photos} photos · peak</span>
          {Object.entries(s.peaks).length ? Object.entries(s.peaks).map(([w, v]) => (
            <span key={w} className="inline-flex items-center gap-1">{labelOf({ w })}<span className="rounded px-1 font-mono text-[11px] text-black" style={{ background: intensityColor(v, max) }}>{fmt(v)}</span></span>
          )) : <span className="italic">nothing rated</span>}
        </div>

        <Section title="Who · present / absent">
          <div className="flex flex-wrap gap-1">
            {people.map((p) => {
              const absent = s.absent.some((a) => ("w" in a && "w" in p.who && a.w === p.who.w) || ("m" in a && "m" in p.who && a.m === p.who.m));
              return <button key={p.key} type="button" aria-pressed={!absent} className={chip(!absent)} title={absent ? "Absent in this Szene — click: present" : "Present — click: absent in this Szene"}
                onClick={() => frame({ kind: "absent", who: p.who, absent: !absent })}>{p.label}</button>;
            })}
          </div>
        </Section>

        <Section title="Frames">
          <label className="flex items-center gap-2 text-[12px]">
            <span className="w-16 text-white/50">public</span>
            <select className={SELECT} value={s.publicId ?? ""} aria-label="Public in this Szene" onChange={(e) => frame({ kind: "public", publicId: e.target.value || null })}>
              <option value="">— the session&apos;s ({scenes.publicGrades.find((g) => g.id === scenes.sessionPublicId)?.name ?? "not said"})</option>
              {scenes.publicGrades.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.points})</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-[12px]">
            <span className="w-16 text-white/50">session</span>
            <select className={SELECT} value={scenes.sessionPublicId ?? ""} aria-label="Public for the whole session" onChange={(e) => frame({ kind: "sessionPublic", publicId: e.target.value || null })}>
              <option value="">not said</option>
              {scenes.publicGrades.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.points})</option>)}
            </select>
            <span className="text-[11px] text-white/40">the default of every Szene</span>
          </label>
          <div className="space-y-1 text-[12px]">
            <span className="text-white/50">played roles</span>
            {s.played.map((p) => {
              const role = scenes.playedRoles.find((r) => r.id === p.roleId);
              return (
                <div key={p.id} className="flex items-center gap-1.5">
                  <span>{labelOf(p.a)} <span className="text-white/50">{role?.sideA} of</span> {labelOf(p.b)} <span className="text-white/40">({role?.sideB})</span></span>
                  <button type="button" aria-label="Remove the played role" onClick={() => frame({ kind: "unplayed", id: p.id })} className="ml-auto text-white/40 hover:text-white"><X size={12} /></button>
                </div>
              );
            })}
            {scenes.playedRoles.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <select className={SELECT} value={played.a} aria-label="Side A" onChange={(e) => setPlayed({ ...played, a: e.target.value })}>
                  <option value="">who…</option>{people.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                </select>
                <select className={SELECT} value={played.roleId} aria-label="The role pair" onChange={(e) => setPlayed({ ...played, roleId: e.target.value })}>
                  {scenes.playedRoles.map((r) => <option key={r.id} value={r.id}>{r.sideA} of</option>)}
                </select>
                <select className={SELECT} value={played.b} aria-label="Side B" onChange={(e) => setPlayed({ ...played, b: e.target.value })}>
                  <option value="">whom…</option>{people.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                </select>
                <button type="button" disabled={!played.a || !played.b || played.a === played.b}
                  onClick={() => { const a = whoOf(played.a), b = whoOf(played.b); if (a && b) void frame({ kind: "played", roleId: played.roleId, a, b }).then(() => setPlayed({ ...played, a: "", b: "" })); }}
                  className="rounded border border-white/20 px-1.5 py-0.5 hover:bg-white/10 disabled:opacity-30">add</button>
              </div>
            )}
          </div>
        </Section>

        <Section title="Per woman · mood · marks">
          {scenes.women.map((w) => (
            <div key={w.id} className="flex flex-wrap items-center gap-1.5 text-[12px]">
              <span className="w-24 truncate font-medium">{labelOf({ w: w.id })}</span>
              <select className={SELECT} value={s.moods[w.id] ?? ""} aria-label={`Mood of ${w.label}`} onChange={(e) => frame({ kind: "mood", w: w.id, moodId: e.target.value || null })}>
                <option value="">no mood</option>{scenes.moods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              {scenes.marks.map((m) => {
                const on = (s.marks[w.id] ?? []).includes(m.id);
                return <button key={m.id} type="button" aria-pressed={on} onClick={() => frame({ kind: "mark", w: w.id, markId: m.id, on: !on })}
                  className={cn("rounded-full border px-2 py-0.5 text-[11px]", on ? "border-fuchsia-300/60 bg-fuchsia-400/15 text-fuchsia-50" : "border-dashed border-white/20 text-white/50 hover:text-white")}>{m.name}</button>;
              })}
            </div>
          ))}
        </Section>

        <Section title="Description · acts without a photo · sits">
          {realId
            ? <div className="h-[60vh] overflow-hidden rounded-lg border border-white/10"><DescriptionEditor key={realId} mediaItemId="" scene={{ sessionId, sceneId: realId }} onSaved={() => onChanged()} /></div>
            : <p className="flex items-center gap-2 text-[12px] text-white/50"><Loader2 size={12} className="animate-spin" /> …</p>}
        </Section>
      </div>
    </aside>,
    document.body,
  );
}
