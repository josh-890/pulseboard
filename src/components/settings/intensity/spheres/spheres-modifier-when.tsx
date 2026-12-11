"use client";

import { Plus, X } from "lucide-react";
import type { ContactSite, SpheresModifier, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import type { ModifierCondition } from "@/lib/modifier-conditions";
import { OPENINGS, replacedBySentences, type Opening } from "@/lib/intensity-spheres";
import { cn } from "@/lib/utils";

export type SpheresModifierWhenProps = {
  strand: SpheresStrand;
  sites: ContactSite[];
  modifier: SpheresModifier;
  onSteps: (stepIds: string[]) => void;
  onConditions: (conditions: ModifierCondition[]) => void;
};

const OPENING_NAME: Record<Opening, string> = { PUSSY: "Pussy", ANUS: "Anus", MOUTH: "Mouth" };
const SELECT = "h-7 rounded-md border border-white/15 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring";
const toggle = (on: boolean) =>
  cn("rounded-md border px-2 py-0.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    on ? "border-primary/60 bg-primary/20 font-semibold text-foreground" : "border-white/15 text-muted-foreground hover:bg-muted/50 hover:text-foreground");

// Where and when a modifier is offered (2026-12-08): the steps it applies on as switches (none = all), then a list of
// conditions that must all hold — within one, any of its values will do.
export function SpheresModifierWhen({ strand, sites, modifier: m, onSteps, onConditions }: SpheresModifierWhenProps) {
  const herSites = sites.filter((x) => x.owner !== "MAN");
  const others = strand.modifiers.filter((x) => x.id !== m.id && x.options.length > 0 && !replacedBySentences(strand, x));
  const deadIds = new Set(strand.modifiers.filter((x) => replacedBySentences(strand, x)).map((x) => x.id));
  const flipStep = (id: string) => onSteps(m.stepIds.includes(id) ? m.stepIds.filter((x) => x !== id) : strand.steps.filter((s) => s.id === id || m.stepIds.includes(s.id)).map((s) => s.id));
  const setAt = (i: number, c: ModifierCondition | null) => onConditions(c ? m.conditions.map((x, k) => (k === i ? c : x)) : m.conditions.filter((_, k) => k !== i));
  const has = (kind: ModifierCondition["kind"]) => m.conditions.some((c) => c.kind === kind);
  const add = (kind: string) => {
    if (kind === "option" && others[0]) onConditions([...m.conditions, { kind: "option", modifierId: others[0].id, optionIds: [others[0].options[0]!.id] }]);
    if (kind === "opening") onConditions([...m.conditions, { kind: "opening", openings: ["ANUS"] }]);
    if (kind === "man") onConditions([...m.conditions, { kind: "man" }]);
    if (kind === "site" && herSites[0]) onConditions([...m.conditions, { kind: "site", siteIds: [herSites.find((x) => x.name === "Anus")?.id ?? herSites[0].id] }]);
  };

  return (
    <div className="space-y-3 sm:col-span-2" data-testid={`modifier-when-${m.name}`}>
      <div className="space-y-1">
        <p className="text-muted-foreground">Applies on</p>
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label={`Steps ${m.name} applies on`}>
          <button type="button" aria-pressed={m.stepIds.length === 0} onClick={() => m.stepIds.length && onSteps([])} className={toggle(m.stepIds.length === 0)}>all steps</button>
          <span className="mx-1 h-4 w-px bg-white/15" aria-hidden="true" />
          {strand.steps.map((s) => (
            <button key={s.id} type="button" aria-pressed={m.stepIds.includes(s.id)} title={s.name} onClick={() => flipStep(s.id)} className={toggle(m.stepIds.includes(s.id))}>
              {s.code}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <p className="text-muted-foreground">Offered when {m.conditions.length > 1 && <span className="opacity-70">— all of these</span>}</p>
        {m.conditions.length === 0 && <p className="text-[11px] italic text-muted-foreground">Always offered.</p>}
        <ul className="space-y-1">
          {m.conditions.map((c, i) => {
            const and = i > 0 && <span className="w-7 shrink-0 text-[11px] text-muted-foreground">and</span>;
            const remove = (
              <button type="button" onClick={() => setAt(i, null)} aria-label={`Remove condition ${i + 1} of ${m.name}`}
                className="ml-auto rounded p-1 text-muted-foreground hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X size={12} /></button>
            );
            if (c.kind === "option") {
              const mod = strand.modifiers.find((x) => x.id === c.modifierId);
              return (
                <li key={i} className="flex flex-wrap items-center gap-1" data-testid={`condition-${i}`}>
                  {and || <span className="w-7 shrink-0" />}
                  {deadIds.has(c.modifierId) && (
                    <span className="rounded border border-amber-300/50 bg-amber-400/10 px-1.5 text-[11px] text-amber-200" title="This modifier is replaced by sentences — the condition can never hold; remove it or ask for a site">
                      never holds — {mod?.name} is replaced by sentences
                    </span>
                  )}
                  <select className={SELECT} value={c.modifierId} aria-label={`Condition ${i + 1}: modifier`}
                    onChange={(e) => { const x = others.find((o) => o.id === e.target.value); if (x) setAt(i, { kind: "option", modifierId: x.id, optionIds: [x.options[0]!.id] }); }}>
                    {others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </select>
                  <span className="text-[11px] text-muted-foreground">is</span>
                  {(mod?.options ?? []).map((o) => {
                    const on = c.optionIds.includes(o.id);
                    return (
                      <button key={o.id} type="button" aria-pressed={on} onClick={() => {
                        const ids = on ? c.optionIds.filter((x) => x !== o.id) : [...c.optionIds, o.id];
                        if (ids.length) setAt(i, { ...c, optionIds: ids });
                      }} className={toggle(on)}>{o.name}</button>
                    );
                  })}
                  {c.optionIds.length > 1 && <span className="text-[11px] text-muted-foreground">(any)</span>}
                  {remove}
                </li>
              );
            }
            if (c.kind === "opening") {
              return (
                <li key={i} className="flex flex-wrap items-center gap-1" data-testid={`condition-${i}`}>
                  {and || <span className="w-7 shrink-0" />}
                  <span className="text-xs">opening filled</span>
                  {OPENINGS.map((o) => {
                    const on = c.openings.includes(o);
                    return (
                      <button key={o} type="button" aria-pressed={on} onClick={() => {
                        const list = on ? c.openings.filter((x) => x !== o) : [...c.openings, o];
                        if (list.length) setAt(i, { kind: "opening", openings: list });
                      }} className={toggle(on)}>{OPENING_NAME[o]}</button>
                    );
                  })}
                  {remove}
                </li>
              );
            }
            if (c.kind === "site") {
              return (
                <li key={i} className="flex flex-wrap items-center gap-1" data-testid={`condition-${i}`}>
                  {and || <span className="w-7 shrink-0" />}
                  <span className="text-xs">a sentence at her</span>
                  {herSites.map((x) => {
                    const on = c.siteIds.includes(x.id);
                    return (
                      <button key={x.id} type="button" aria-pressed={on} onClick={() => {
                        const list = on ? c.siteIds.filter((y) => y !== x.id) : [...c.siteIds, x.id];
                        if (list.length) setAt(i, { kind: "site", siteIds: list });
                      }} className={toggle(on)}>{x.name}</button>
                    );
                  })}
                  {remove}
                </li>
              );
            }
            return (
              <li key={i} className="flex items-center gap-1" data-testid={`condition-${i}`}>
                {and || <span className="w-7 shrink-0" />}
                <span className="text-xs">a man is present</span>
                {remove}
              </li>
            );
          })}
        </ul>
        <label className="inline-flex items-center gap-1">
          <Plus size={12} className="text-muted-foreground" aria-hidden="true" />
          <select className={SELECT} value="" aria-label={`Add a condition to ${m.name}`} onChange={(e) => add(e.target.value)}>
            <option value="">Condition…</option>
            {others.length > 0 && <option value="option">Option of … is chosen</option>}
            {strand.kind === "OPENINGS" && <option value="opening">Opening is filled</option>}
            {!has("man") && <option value="man">A man is present</option>}
            {strand.usesContacts && herSites.length > 0 && <option value="site">A sentence at …</option>}
          </select>
        </label>
      </div>
    </div>
  );
}
