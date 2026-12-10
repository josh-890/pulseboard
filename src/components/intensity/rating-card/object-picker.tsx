"use client";

import { useMemo, useRef, useState } from "react";
import { SearchSyntaxChips, SearchSyntaxHelp } from "@/components/shared/search-syntax-hint";
import { matchesSearch, parseSearch } from "@/lib/search-query";
import { OBJECT_SEARCH_FIELDS } from "@/lib/search-fields";
import { useRouter } from "next/navigation";
import { ChevronRight, Plus, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { childrenOf, groupOptions } from "@/lib/object-groups";
import { objectLoad, objectLoadForRegion, OBJECT_KIND_LABEL, OBJECT_KINDS, type ObjectKind, type ObjectScale } from "@/lib/intensity-objects";
import type { Opening } from "@/lib/intensity-spheres";
import type { SpheresObject, SpheresObjectGroup } from "@/lib/services/intensity-spheres-catalog-service";
import { createObjectAction } from "@/lib/actions/intensity-spheres-editor-actions";

export type ObjectPickerProps = {
  objects: SpheresObject[];
  groups: SpheresObjectGroup[];
  scale: ObjectScale;
  value: string | null;
  onChange: (objectId: string | null) => void;
  /** The opening it goes into (a filling) … */
  opening?: Opening;
  /** … or the act's chosen Region option names (Openings, Stimulation) */
  regionNames?: string[];
  /** Short name of the line, for the aria label */
  label: string;
};

const RECENT_KEY = "rating-card-recent-objects";
const readRecent = (): string[] => { try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } };
const pushRecent = (id: string) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...readRecent().filter((x) => x !== id)].slice(0, 8))); } catch { /* private window */ } };
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

/** The object of an act or a filling (2026-12-07): the recent ones first, then the groups, the most used first;
 * the search cuts across all. Each row shows its load where it goes. The list opens inline — the card scrolls, a
 * floating list would be cut off. */
export function ObjectPicker({ objects, groups, scale, value, onChange, opening, regionNames, label }: ObjectPickerProps) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const offered = useMemo(() => objects.filter((o) => !opening || o.openings.includes(opening)), [objects, opening]);
  const loadOf = (o: SpheresObject) => {
    if (opening) { const l = objectLoad(o, opening, scale); return { points: l.points, line: `BI ${fmt(l.bi)} · ${l.label}` }; }
    const r = objectLoadForRegion(o, regionNames ?? [], scale);
    return { points: r.points, line: r.load ? `BI ${fmt(r.load.bi)} ${r.opening?.toLowerCase()} · ${r.load.label}` : "on the body" };
  };
  const chosen = objects.find((o) => o.id === value) ?? null;
  const order = (a: SpheresObject, b: SpheresObject) => Number(b.isGeneric) - Number(a.isGeneric) || b.uses - a.uses || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
  // the search syntax (2026-12-10): plain words as before; whi* *head =x !x; name: / alias:
  const terms = parseSearch(q, OBJECT_SEARCH_FIELDS);
  const t = terms.length > 0;
  const hits = t ? offered.filter((o) => matchesSearch({ name: o.name, alias: o.aliases }, terms)).sort(order).slice(0, 30) : [];
  // The groups as a tree (2026-12-08): a group shows when something under it is offered
  const ownOf = (id: string) => offered.filter((o) => (o.groupId ?? "") === id).sort(order);
  const countOf = (id: string): number => ownOf(id).length + childrenOf(groups, id).reduce((n, c) => n + countOf(c.id), 0);
  const tops = [...childrenOf(groups, null), { id: "", name: "Other", sortOrder: 9999, parentId: null }].filter((g) => (g.id ? countOf(g.id) : ownOf("").length) > 0);
  const recentObjs = recent.map((id) => offered.find((o) => o.id === id)).filter((o): o is SpheresObject => !!o);

  const pick = (id: string | null) => {
    if (id) pushRecent(id);
    onChange(id);
    setOpen(false);
    setQ("");
  };
  const toggleOpen = () => {
    if (!open) { setRecent(readRecent()); setTimeout(() => inputRef.current?.focus(), 0); }
    setOpen(!open);
  };

  const row = (o: SpheresObject) => {
    const l = loadOf(o);
    return (
      <button key={o.id} type="button" onClick={() => pick(o.id)} aria-pressed={o.id === value}
        className={cn("grid w-full grid-cols-[1fr_auto] gap-x-2 rounded px-2 py-1 text-left text-[12px] hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60", o.id === value && "bg-sky-400/20")}>
        <span className="truncate">{o.name}{o.isGeneric && <span className="ml-1 text-[10px] text-white/40">generic</span>}</span>
        <span className="font-mono text-[11px] text-white/70">+{fmt(l.points)}</span>
        <span className="col-span-2 truncate text-[10px] text-white/45">Ø {fmt(o.diameterCm)} cm · {l.line}{o.weird ? ` · ${scale.weirdGrades[o.weird]}` : ""}</span>
      </button>
    );
  };

  const groupNode = (g: SpheresObjectGroup, forceOpen = false): React.ReactNode => {
    const kids = g.id ? childrenOf(groups, g.id).filter((k) => countOf(k.id) > 0) : [];
    const own = ownOf(g.id);
    const isOpen = forceOpen || openGroups.has(g.id);
    return (
      <div key={g.id || "other"}>
        <button type="button" aria-expanded={isOpen} onClick={() => setOpenGroups((s) => { const n = new Set(s); if (n.has(g.id)) n.delete(g.id); else n.add(g.id); return n; })}
          className="flex w-full items-center gap-1 rounded px-2 py-1 text-left text-[12px] font-semibold text-white/80 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60">
          <ChevronRight size={12} className={cn("transition-transform duration-150 motion-reduce:transition-none", isOpen && "rotate-90")} aria-hidden />
          {g.name}<span className="ml-auto font-mono text-[10px] text-white/40">{g.id ? countOf(g.id) : own.length}</span>
        </button>
        {isOpen && <div className="border-l border-white/10 pl-3 ml-2">{kids.map((k) => groupNode(k))}{own.map(row)}</div>}
      </div>
    );
  };

  const chosenLoad = chosen ? loadOf(chosen) : null;
  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" onClick={toggleOpen} aria-expanded={open} aria-label={`${label}: ${chosen?.name ?? "choose an object"}`}
          className={cn("inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 [@media(pointer:coarse)]:min-h-9",
            chosen ? "border-sky-400/80 bg-sky-400/20 text-white" : "border-dashed border-white/30 text-white/60 hover:border-white/50")}>
          {chosen ? <>{chosen.name} <span className="font-mono text-white/50">Ø {fmt(chosen.diameterCm)} · +{fmt(chosenLoad!.points)}</span></> : "Choose an object…"}
        </button>
        {chosen && (
          <button type="button" onClick={() => pick(null)} aria-label={`${label}: no object`} title="No object"
            className="rounded p-1 text-white/45 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"><X size={12} /></button>
        )}
      </div>
      {open && (
        <div className="mt-1 max-h-80 w-full overflow-y-auto rounded-md border border-white/20 bg-zinc-900 p-1 shadow-xl" role="dialog" aria-label={`${label}: objects`}
          onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
          <div className="relative mb-1">
            <Search size={12} className="absolute left-2 top-2 text-white/40" aria-hidden />
            <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search objects…  (whi* · !toy)" aria-label="Search objects"
              className="w-full rounded border border-white/15 bg-black/40 py-1 pl-6 pr-8 text-[12px] placeholder:text-white/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60" />
            <SearchSyntaxHelp fields={OBJECT_SEARCH_FIELDS} dark className="absolute right-0.5 top-0" />
            <SearchSyntaxChips query={q} fields={OBJECT_SEARCH_FIELDS} dark className="mt-1" />
          </div>
          {t ? (
            hits.length ? hits.map(row) : <p className="px-2 py-1 text-[11px] text-white/50">Nothing matches “{q}”.</p>
          ) : (
            <>
              {recentObjs.length > 0 && (
                <div className="mb-1">
                  <p className="px-2 pt-1 text-[10px] font-medium uppercase tracking-wider text-white/40">Recent</p>
                  {recentObjs.map(row)}
                </div>
              )}
              {tops.map((g) => groupNode(g, tops.length === 1))}
              {!tops.length && <p className="px-2 py-1 text-[11px] text-white/50">No objects yet — add one below or in Settings › Intensity › Objects.</p>}
            </>
          )}
          <div className="mt-1 border-t border-white/10 pt-1">
            {creating
              ? <NewObjectForm groups={groups} scale={scale} defaultName={q} onDone={(id) => { setCreating(false); if (id) pick(id); }} />
              : <button type="button" onClick={() => setCreating(true)} className="flex w-full items-center gap-1 rounded px-2 py-1 text-left text-[12px] text-sky-300 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"><Plus size={12} aria-hidden />New object{q ? ` “${q}”` : ""}</button>}
          </div>
        </div>
      )}
    </div>
  );
}

type NewObjectFormProps = { groups: SpheresObjectGroup[]; scale: ObjectScale; defaultName: string; onDone: (id: string | null) => void };

/** A new object from the card: what the index needs; the rest in the catalogue */
function NewObjectForm({ groups, scale, defaultName, onDone }: NewObjectFormProps) {
  const router = useRouter();
  const [name, setName] = useState(defaultName);
  const [kind, setKind] = useState<ObjectKind>("TOY");
  const [groupId, setGroupId] = useState<string>(groups[0]?.id ?? "");
  const [diameter, setDiameter] = useState("");
  const [form, setForm] = useState(1);
  const [texture, setTexture] = useState(1);
  const [weird, setWeird] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const field = "rounded border border-white/15 bg-black/40 px-1.5 py-1 text-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60";
  const grades = (n: number, cur: number, set: (v: number) => void, names: string[], from: number, what: string) => (
    <div className="flex flex-wrap gap-0.5" role="group" aria-label={what}>
      {Array.from({ length: n }, (_, i) => i + from).map((v) => (
        <button key={v} type="button" aria-pressed={cur === v} title={names[v - from]} onClick={() => set(v)}
          className={cn("min-w-6 rounded border px-1 text-[11px]", cur === v ? "border-sky-400 bg-sky-400/20" : "border-white/15 text-white/60")}>{v}</button>
      ))}
    </div>
  );
  const save = async () => {
    const d = Number(diameter.replace(",", "."));
    if (!name.trim()) return setError("A name is required");
    if (!(d > 0)) return setError("The diameter in cm, at its thickest");
    setBusy(true);
    const res = await createObjectAction({ name, kind, groupId: groupId || null, diameterCm: d, form, texture, weird });
    setBusy(false);
    if (!res.success || !res.id) return setError(res.error ?? "Could not save");
    router.refresh();
    onDone(res.id);
  };
  return (
    <div className="grid gap-1.5 p-1 text-[11px] text-white/70">
      <div className="grid grid-cols-[1fr_5rem] gap-1">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Name" className={field} />
        <input value={diameter} onChange={(e) => setDiameter(e.target.value)} inputMode="decimal" placeholder="Ø cm" aria-label="Diameter in cm" className={field} />
      </div>
      <div className="grid grid-cols-2 gap-1">
        <select value={kind} onChange={(e) => setKind(e.target.value as ObjectKind)} aria-label="Kind" className={field}>
          {OBJECT_KINDS.map((k) => <option key={k} value={k}>{OBJECT_KIND_LABEL[k]}</option>)}
        </select>
        <select value={groupId} onChange={(e) => setGroupId(e.target.value)} aria-label="Group" className={field}>
          <option value="">No group</option>
          {groupOptions(groups).map((o) => <option key={o.group.id} value={o.group.id}>{o.path}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-[3.5rem_1fr] items-center gap-1">
        <span>Form</span>{grades(5, form, setForm, scale.formGrades, 1, "Form")}
        <span>Texture</span>{grades(5, texture, setTexture, scale.textureGrades, 1, "Texture")}
        <span>Weird</span>{grades(4, weird, setWeird, scale.weirdGrades, 0, "Weird")}
      </div>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      <div className="flex justify-end gap-1">
        <button type="button" onClick={() => onDone(null)} className="rounded px-2 py-1 text-white/60 hover:bg-white/10">Cancel</button>
        <button type="button" disabled={busy} onClick={save} className="rounded bg-sky-500 px-2 py-1 font-semibold text-black hover:bg-sky-400 disabled:opacity-50">{busy ? "Saving…" : "Add"}</button>
      </div>
    </div>
  );
}
