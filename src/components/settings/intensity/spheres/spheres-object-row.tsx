"use client";

import { useState } from "react";
import { ChevronRight, Settings2, Trash2 } from "lucide-react";
import { TagExampleImage } from "@/components/composer/tag-example-image";
import type { SpheresObject, SpheresObjectGroup } from "@/lib/services/intensity-spheres-catalog-service";
import { objectLoad, OBJECT_KIND_LABEL, OBJECT_KINDS, type ObjectKind, type ObjectScale } from "@/lib/intensity-objects";
import { OPENINGS, type Opening } from "@/lib/intensity-spheres";
import { groupOptions } from "@/lib/object-groups";
import { intensityColor, intensityTextColor } from "@/lib/intensity";
import { updateObjectAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { cn } from "@/lib/utils";
import { SpheresValueInput } from "./spheres-value-input";
import { SpheresTextInput } from "./spheres-text-input";
import { SpheresObjectExamples } from "./spheres-object-examples";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresObjectRowProps = {
  object: SpheresObject;
  scale: ObjectScale;
  groups: SpheresObjectGroup[];
  open: boolean;
  onToggle: () => void;
  onDelete: () => void;
};

export const OPENING_SHORT: Record<Opening, string> = { PUSSY: "V", ANUS: "A", MOUTH: "M" };
const OPENING_NAME: Record<Opening, string> = { PUSSY: "vaginal", ANUS: "anal", MOUTH: "mouth" };
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
/** "Realistic (glans, veins)" → "realistic" — the grade's first word group */
export const shortGrade = (s: string | undefined) => (s ?? "").split(/\s*[/(,]\s*/)[0]!.trim().toLowerCase();
/** The heat of a load: 0 … +3.5 (Extreme +2, ridiculing +1.5) on the value colours */
const LOAD_SCALE = 4;

const ICON_BTN =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const SELECT = "h-7 rounded-md border border-white/15 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring";

function GradeButtons({ label, value, names, from, onPick }: { label: string; value: number; names: string[]; from: number; onPick: (v: number) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label={label}>
      <span className="w-16 shrink-0 text-xs text-muted-foreground">{label}</span>
      {names.map((n, i) => {
        const v = i + from;
        const on = v === value;
        return (
          <button key={n} type="button" role="radio" aria-checked={on} title={`${v} · ${n}`} onClick={() => !on && onPick(v)}
            className={cn("rounded-md border px-2 py-0.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              on ? "border-primary/60 bg-primary/20 font-semibold text-foreground" : "border-white/15 text-muted-foreground hover:bg-muted/50 hover:text-foreground")}>
            <span className="tabular-nums opacity-60">{v}</span> {shortGrade(n)}
          </button>
        );
      })}
    </div>
  );
}

// One object of the catalogue (accordion 2026-12-08): closed, one line — its picture, name, diameter, form ·
// texture, weird when it is not normal, the load per opening as heat pills (BI in the tooltip) and how often it is
// used; open, its examples, measures, grades as buttons, openings and the live BI, with kind, group and generic
// behind ⚙.
export function SpheresObjectRow({ object: o, scale, groups, open, onToggle, onDelete }: SpheresObjectRowProps) {
  const { save, run } = useSpheresEdit();
  const [settings, setSettings] = useState(false);
  const upd = (patch: Parameters<typeof updateObjectAction>[1], undo: Parameters<typeof updateObjectAction>[1]) =>
    save(() => updateObjectAction(o.id, patch), () => updateObjectAction(o.id, undo)).catch(() => {});
  const loads = OPENINGS.map((op) => ({ op, on: o.openings.includes(op), l: objectLoad(o, op, scale) }));
  const loadTitle = (op: Opening, l: ReturnType<typeof objectLoad>) =>
    `${OPENING_NAME[op]}: D ${l.d} · BI ${fmt(l.bi)} · ${l.label} +${fmt(l.classPoints)}${l.weirdPoints ? ` · weird +${fmt(l.weirdPoints)}` : ""} = +${fmt(l.points)}`;
  const bodyId = `object-body-${o.id}`;

  return (
    <li className={cn("rounded-md transition-colors duration-150", open ? "bg-muted/25 ring-1 ring-primary/30" : "hover:bg-muted/20")} data-testid={`object-${o.name}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={bodyId}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <ChevronRight size={14} aria-hidden="true" className={cn("shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none", open && "rotate-90")} />
        {o.picture ? (
          <TagExampleImage url={o.picture.url} crop={o.picture.crop} className="aspect-square w-8 shrink-0 rounded" />
        ) : (
          <span className="aspect-square w-8 shrink-0 rounded border border-dashed border-muted-foreground/30" aria-hidden="true" />
        )}
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {o.name}
          {o.isGeneric && <span className="ml-1.5 text-[10px] font-normal uppercase tracking-wide text-muted-foreground">generic</span>}
        </span>
        <span className="hidden w-14 shrink-0 text-right text-xs tabular-nums text-muted-foreground sm:block">Ø {fmt(o.diameterCm)}</span>
        <span className="hidden w-40 shrink-0 truncate text-xs text-muted-foreground md:block">
          {shortGrade(scale.formGrades[o.form - 1])} · {shortGrade(scale.textureGrades[o.texture - 1])}
          {o.weird > 0 && <span className="ml-1 rounded-full border border-amber-500/40 px-1 text-[10px] text-amber-700 dark:text-amber-300">{scale.weirdGrades[o.weird]}</span>}
        </span>
        <span className="flex shrink-0 gap-1">
          {loads.map(({ op, on, l }) =>
            on ? (
              <span key={op} title={loadTitle(op, l)} data-testid={`load-${OPENING_SHORT[op]}`}
                className="inline-flex w-[3.6rem] justify-center rounded px-1 text-[11px] font-semibold leading-5 tabular-nums"
                style={{ backgroundColor: intensityColor(l.points, LOAD_SCALE), color: intensityTextColor(l.points, LOAD_SCALE) }}>
                {OPENING_SHORT[op]} +{fmt(l.points)}
              </span>
            ) : (
              <span key={op} className="inline-flex w-[3.6rem] justify-center text-[11px] leading-5 text-muted-foreground/40" title={`Not offered ${OPENING_NAME[op]}`}>{OPENING_SHORT[op]} —</span>
            ),
          )}
        </span>
        <span className="w-8 shrink-0 text-right text-xs tabular-nums text-muted-foreground" title="Acts and fillings using it">{o.uses ? `${o.uses}×` : ""}</span>
      </button>

      {open && (
        <div id={bodyId} className="space-y-3 border-l-2 border-primary/20 py-2 pl-4 pr-2 ml-4">
          <SpheresObjectExamples objectId={o.id} objectName={o.name} />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <label className="flex items-center gap-2">
              <span className="text-muted-foreground">Name</span>
              <SpheresTextInput value={o.name} label={`Name of ${o.name}`} onCommit={(v) => save(() => updateObjectAction(o.id, { name: v ?? "" }))} className="min-w-[12rem] font-medium" />
            </label>
            <label className="flex items-center gap-1">
              <span className="text-muted-foreground">Ø</span>
              <SpheresValueInput value={o.diameterCm} label={`Diameter of ${o.name} in cm`} max={40} onCommit={(v) => upd({ diameterCm: v ?? o.diameterCm }, { diameterCm: o.diameterCm })} className="w-14" />
              <span className="text-muted-foreground">cm</span>
            </label>
            <label className="flex items-center gap-1">
              <span className="text-muted-foreground">Length</span>
              <SpheresValueInput value={o.lengthCm} label={`Length of ${o.name} in cm`} allowNull max={100} onCommit={(v) => save(() => updateObjectAction(o.id, { lengthCm: v }))} className="w-14" />
              <span className="text-muted-foreground">cm</span>
            </label>
          </div>
          <GradeButtons label="Form" value={o.form} names={scale.formGrades} from={1} onPick={(v) => upd({ form: v }, { form: o.form })} />
          <GradeButtons label="Texture" value={o.texture} names={scale.textureGrades} from={1} onPick={(v) => upd({ texture: v }, { texture: o.texture })} />
          <GradeButtons label="Weird" value={o.weird} names={scale.weirdGrades} from={0} onPick={(v) => upd({ weird: v }, { weird: o.weird })} />
          <div className="flex flex-wrap items-center gap-1 text-xs" role="group" aria-label={`Openings of ${o.name}`}>
            <span className="w-16 shrink-0 text-muted-foreground">Openings</span>
            {loads.map(({ op, on, l }) => (
              <button key={op} type="button" aria-pressed={on} title={`Offered ${OPENING_NAME[op]}`} disabled={on && o.openings.length === 1}
                onClick={() => run(() => updateObjectAction(o.id, { openings: on ? o.openings.filter((x) => x !== op) : [...o.openings, op] }))}
                className={cn("rounded-md border px-2 py-0.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
                  on ? "border-primary/60 bg-primary/20 text-foreground" : "border-white/15 text-muted-foreground hover:bg-muted/50")}>
                {OPENING_SHORT[op]} <span className="tabular-nums opacity-70">{on ? `BI ${fmt(l.bi)} · ${l.label} +${fmt(l.points)}` : "off"}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <button type="button" className={cn(ICON_BTN, settings && "bg-muted/60 text-foreground")} aria-pressed={settings} aria-label={`Settings of ${o.name}`} title="Kind, group, generic" onClick={() => setSettings((s) => !s)}><Settings2 size={14} /></button>
            <button type="button" className={ICON_BTN} aria-label={`Delete ${o.name}`} title="Delete…" onClick={onDelete}><Trash2 size={14} /></button>
            {settings && (
              <span className="ml-2 flex flex-wrap items-center gap-3 text-xs" data-testid={`object-settings-${o.name}`}>
                <label className="flex items-center gap-1">
                  <span className="text-muted-foreground">Kind</span>
                  <select value={o.kind} aria-label={`Kind of ${o.name}`} className={SELECT} onChange={(e) => run(() => updateObjectAction(o.id, { kind: e.target.value as ObjectKind }))}>
                    {OBJECT_KINDS.map((k) => <option key={k} value={k}>{OBJECT_KIND_LABEL[k]}</option>)}
                  </select>
                </label>
                <label className="flex items-center gap-1">
                  <span className="text-muted-foreground">Group</span>
                  <select value={o.groupId ?? ""} aria-label={`Group of ${o.name}`} className={SELECT} onChange={(e) => run(() => updateObjectAction(o.id, { groupId: e.target.value || null }))}>
                    <option value="">—</option>
                    {groupOptions(groups).map((x) => <option key={x.group.id} value={x.group.id}>{x.path}</option>)}
                  </select>
                </label>
                <label className="flex items-center gap-1" title="For unknown objects: first in its group">
                  <input type="checkbox" checked={o.isGeneric} aria-label={`${o.name} is generic`} className="h-3.5 w-3.5 accent-primary" onChange={() => run(() => updateObjectAction(o.id, { isGeneric: !o.isGeneric }))} />
                  Generic
                </label>
              </span>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
