"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Plus, Trash2, X } from "lucide-react";
import type { ContactAction, ContactCatalogData, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import {
  createExtraGroupAction,
  deleteContactActionAction,
  moveContactActionAction,
  removeSiteActionAction,
  removeSiteMeansAction,
  setSiteActionAction,
  setSiteMeansAction,
  updateContactActionAction,
} from "@/lib/actions/intensity-spheres-editor-actions";
import { cn } from "@/lib/utils";
import { DEFAULT_DETAILS, SENTENCE_DETAILS, SENTENCE_DETAIL_LABELS } from "@/lib/sentence-details";
import { SpheresBringsFrameSelect } from "./spheres-brings-frame-select";
import { SpheresSiteMatrix } from "./spheres-site-matrix";
import { SpheresTextInput } from "./spheres-text-input";
import { SpheresValueInput } from "./spheres-value-input";
import { SpheresContactExtraGroup } from "./spheres-contact-extra-group";
import { signed } from "./spheres-option-row";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresContactActionRowProps = {
  contacts: ContactCatalogData;
  /** The strands an extra can be limited to the steps of (S2c) */
  strands: SpheresStrand[];
  action: ContactAction;
  index: number;
  open: boolean;
  onToggle: () => void;
};

const ICON_BTN =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const SELECT = "h-7 rounded-md border border-muted-foreground/30 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring";
const CHIP = "rounded-full border border-muted-foreground/30 px-1.5 py-px text-[11px] leading-4 text-muted-foreground";
const OWNER = { WOMAN: "her", MAN: "his", BOTH: "anyone's" } as const;

// An action of the contact model (slice 4, 2026-12-09): closed, one line says where it can happen and what it brings;
// open, the sites it takes with points for her and for the giver, then its extras.
export function SpheresContactActionRow({ contacts, strands, action: a, index, open, onToggle }: SpheresContactActionRowProps) {
  const { save, run } = useSpheresEdit();
  const [addingGroup, setAddingGroup] = useState("");
  const pairs = contacts.siteActions.filter((x) => x.actionId === a.id);
  const rows = contacts.sites.filter((s) => pairs.some((p) => p.siteId === s.id)).map((s) => ({ site: s, pair: pairs.find((p) => p.siteId === s.id)! }));
  const free = contacts.sites.filter((s) => !pairs.some((p) => p.siteId === s.id));
  // the ports that perform it as a means (S1, 2026-12-14)
  const meansRows = contacts.sites.flatMap((s) => { const m = contacts.means.find((x) => x.actionId === a.id && x.siteId === s.id); return m ? [{ site: s, sizes: m.sizes }] : []; });
  const meansFree = contacts.sites.filter((s) => !meansRows.some((r) => r.site.id === s.id));
  const family = contacts.families.find((f) => f.id === a.familyId);
  const used = contacts.use.actions[a.id] ?? 0;
  const pts = pairs.map((p) => p.points);
  const range = pts.length ? (Math.min(...pts) === Math.max(...pts) ? signed(pts[0]!) : `${signed(Math.min(...pts))} … ${signed(Math.max(...pts))}`) : "";
  const bodyId = `contact-action-${a.id}`;

  return (
    <section className={cn("rounded-lg border transition-colors duration-150", open ? "border-primary/30 bg-muted/20" : "border-white/10 hover:border-white/20")}
      data-testid={`contact-action-${a.name}`} aria-label={`Action ${a.name}`}>
      <div className="flex items-start gap-1 p-2">
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={bodyId}
          className="flex min-w-0 flex-1 items-start gap-2 rounded-md p-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <ChevronRight size={16} aria-hidden="true" className={cn("mt-0.5 shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none", open && "rotate-90")} />
          <span className="min-w-0 flex-1 space-y-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold">{a.name}</span>
              {family && <span className={cn(CHIP, "border-primary/40 text-foreground/80")} title={`Family — rule: ${family.rule.toLowerCase()}`}>{family.name}</span>}
              {a.manners.length > 0 && <span className={CHIP} title="Ways it is done">{a.manners.join(" · ")}</span>}
              {a.fills && <span className={CHIP} title="Its object's load counts; it counts for same opening and openings at once">fills</span>}
              {!a.fills && a.instruments.length > 0 && <span className={CHIP}>with {a.instruments.join(", ")}</span>}
              {a.extraGroups.length > 0 && <span className={CHIP}>{a.extraGroups.map((g) => g.name).join(" · ")}</span>}
              {used > 0 && <span className="text-[11px] tabular-nums text-muted-foreground">{used} sentences</span>}
            </span>
            {!open && (
              <span className="block text-xs text-muted-foreground">
                {rows.length === 0 ? <span className="italic">at no site yet</span> : <>at {rows.map((r) => r.site.name).join(", ")}</>}
                {meansRows.length > 0 && <> · by {meansRows.map((r) => r.site.name).join(", ")}</>}
              </span>
            )}
          </span>
          <span className="shrink-0 pt-0.5 text-xs font-medium tabular-nums text-muted-foreground">{range}</span>
        </button>
        {open && (
          <span className="flex shrink-0 items-center">
            <button type="button" className={ICON_BTN} disabled={index === 0} aria-label={`Move action ${a.name} up`} onClick={() => run(() => moveContactActionAction(a.id, -1))}><ArrowUp size={14} /></button>
            <button type="button" className={ICON_BTN} disabled={index === contacts.actions.length - 1} aria-label={`Move action ${a.name} down`} onClick={() => run(() => moveContactActionAction(a.id, 1))}><ArrowDown size={14} /></button>
            <button type="button" className={ICON_BTN} disabled={used > 0} aria-label={`Delete action ${a.name}`}
              title={used ? `${used} sentences use it — it cannot be deleted` : "Delete the action with its sites and extras"}
              onClick={() => { if (confirm(`Delete the action “${a.name}” with its sites and extras?`)) run(() => deleteContactActionAction(a.id)); }}>
              <Trash2 size={14} />
            </button>
          </span>
        )}
      </div>

      {open && (
        <div id={bodyId} className="space-y-4 border-t border-white/10 p-3 text-sm">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="space-y-0.5 text-xs">
              <span className="text-muted-foreground">Name</span>
              <SpheresTextInput value={a.name} label={`Name of the action ${a.name}`} onCommit={(v) => save(() => updateContactActionAction(a.id, { name: v ?? "" }))} />
            </label>
            <label className="space-y-0.5 text-xs">
              <span className="text-muted-foreground">Description</span>
              <SpheresTextInput value={a.description} optional label={`Description of ${a.name}`} onCommit={(v) => save(() => updateContactActionAction(a.id, { description: v }))} />
            </label>
            <label className="flex items-center gap-2 text-xs" title={used ? "Sentences use it — it cannot change" : undefined}>
              <input type="checkbox" checked={a.fills} disabled={used > 0} aria-label={`${a.name} fills an opening`}
                onChange={(e) => run(() => updateContactActionAction(a.id, { fills: e.target.checked }), () => updateContactActionAction(a.id, { fills: a.fills }))} />
              <span>Fills an opening — done with a catalogue object; its load counts</span>
            </label>
            <label className="space-y-0.5 text-xs">
              <span className="text-muted-foreground">Family</span>
              <select className={cn(SELECT, "w-full")} value={a.familyId ?? ""} aria-label={`Family of ${a.name}`}
                onChange={(e) => run(() => updateContactActionAction(a.id, { familyId: e.target.value || null }), () => updateContactActionAction(a.id, { familyId: a.familyId }))}>
                <option value="">— not placed</option>
                {contacts.families.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
              {family && <span className="block text-[11px] text-muted-foreground">rule: {family.rule.toLowerCase()}</span>}
            </label>
            <label className="space-y-0.5 text-xs">
              <span className="text-muted-foreground">Brings at least the frame (on the one it is done to)</span>
              <SpheresBringsFrameSelect strands={strands} value={a.bringsAbuseStepId} label={`Frame ${a.name} brings`} className="w-full"
                onChange={(v) => run(() => updateContactActionAction(a.id, { bringsAbuseStepId: v }), () => updateContactActionAction(a.id, { bringsAbuseStepId: a.bringsAbuseStepId }))} />
              <span className="block text-[11px] text-muted-foreground">her frame = the highest of the one set and the ones brought</span>
            </label>
            <label className="space-y-0.5 text-xs">
              <span className="text-muted-foreground">Ways (manners, comma-separated — no value of their own)</span>
              <SpheresTextInput value={a.manners.join(", ") || null} optional placeholder="stroke, rub …" label={`Ways of ${a.name}`}
                onCommit={(v) => save(() => updateContactActionAction(a.id, { manners: (v ?? "").split(",") }))} />
            </label>
            {!a.fills && (
              <label className="space-y-0.5 text-xs">
                <span className="text-muted-foreground">Done with (instruments, comma-separated)</span>
                <SpheresTextInput value={a.instruments.join(", ") || null} optional placeholder="fingers, tongue …" label={`Instruments of ${a.name}`}
                  onCommit={(v) => save(() => updateContactActionAction(a.id, { instruments: (v ?? "").split(",") }))} />
              </label>
            )}
          </div>

          <div className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Where</h3>
            <p className="text-[11px] text-muted-foreground"><em>for her</em>: the woman whose site it is (done to herself, only this counts) · <em>for the doer</em>: a woman doing it to someone else.</p>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-0.5 font-normal">Site</th>
                  <th className="w-20 py-0.5 font-normal" title="For the woman at whose site it happens — also when she does it herself">for her</th>
                  <th className="w-20 py-0.5 font-normal" title="For a woman who does it to someone else — empty: nothing. Done to herself, only “for her” counts">for the doer</th>
                  <th className="w-12 py-0.5 text-right font-normal">uses</th>
                  <th className="w-9" />
                </tr>
              </thead>
              <tbody>
                {rows.map(({ site: s, pair: p }) => {
                  const n = contacts.use.pairs[`${s.id}|${a.id}`] ?? 0;
                  return (
                    <tr key={s.id} data-testid={`where-${s.name}`}>
                      <td className="py-0.5 pr-1">{s.name} {s.owner !== "WOMAN" && <span className="text-muted-foreground">· {OWNER[s.owner]}</span>}</td>
                      <td className="py-0.5 pr-1">
                        <SpheresValueInput value={p.points} allowNegative label={`${a.name} at ${s.name}: points for her`}
                          onCommit={(v) => save(() => setSiteActionAction(a.id, s.id, { points: v ?? 0, pointsGiver: p.pointsGiver }), () => setSiteActionAction(a.id, s.id, p))} />
                      </td>
                      <td className="py-0.5 pr-1">
                        <SpheresValueInput value={p.pointsGiver} allowNull allowNegative label={`${a.name} at ${s.name}: points for the giver`}
                          onCommit={(v) => save(() => setSiteActionAction(a.id, s.id, { points: p.points, pointsGiver: v }), () => setSiteActionAction(a.id, s.id, p))} />
                      </td>
                      <td className="py-0.5 text-right tabular-nums text-muted-foreground">{n || ""}</td>
                      <td className="py-0.5 text-right">
                        <button type="button" className={ICON_BTN} disabled={n > 0} aria-label={`Remove ${s.name} from ${a.name}`}
                          title={n ? `${n} sentences use it — it cannot be removed` : `${a.name} is no longer possible at ${s.name}`}
                          onClick={() => run(() => removeSiteActionAction(a.id, s.id), () => setSiteActionAction(a.id, s.id, p))}>
                          <X size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {/* two extra groups combined as a matrix at a port (2026-12-16: outer × inner labia) */}
            {rows.map(({ site: s, pair: p }) => <SpheresSiteMatrix key={`m-${s.id}`} action={a} site={s} matrix={p.matrix} />)}
            {free.length > 0 && (
              <label className="inline-flex items-center gap-1">
                <Plus size={12} className="text-muted-foreground" aria-hidden="true" />
                <select className={SELECT} value="" aria-label={`Add a site to ${a.name}`}
                  onChange={(e) => e.target.value && run(() => setSiteActionAction(a.id, e.target.value, { points: 0, pointsGiver: null }), () => removeSiteActionAction(a.id, e.target.value))}>
                  <option value="">Site…</option>
                  {free.map((s) => <option key={s.id} value={s.id}>{s.name}{s.owner !== "WOMAN" ? ` (${OWNER[s.owner]})` : ""}</option>)}
                </select>
              </label>
            )}
          </div>

          <div className="space-y-1" data-testid={`details-${a.name}`}>
            {(() => {
              // the "+" details (2026-12-15): its family's, each switch on or off here — click cycles family → own → family
              const fam = contacts.families.find((f) => f.id === a.familyId);
              const base = fam?.details ?? DEFAULT_DETAILS.NONE;
              const cycle = (d: string) => {
                const own = a.detailsOn.includes(d) || a.detailsOff.includes(d);
                const patch = own
                  ? { detailsOn: a.detailsOn.filter((x) => x !== d), detailsOff: a.detailsOff.filter((x) => x !== d) }
                  : base.includes(d) ? { detailsOff: [...a.detailsOff, d] } : { detailsOn: [...a.detailsOn, d] };
                run(() => updateContactActionAction(a.id, patch), () => updateContactActionAction(a.id, { detailsOn: a.detailsOn, detailsOff: a.detailsOff }));
              };
              return (
                <>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Details <span className="font-normal normal-case tracking-normal">— what the + menus offer; as its family{fam ? ` (${fam.name})` : ""} unless switched here</span>
                  </h3>
                  <div className="flex flex-wrap items-center gap-1">
                    {SENTENCE_DETAILS.map((d) => {
                      const own = a.detailsOn.includes(d) || a.detailsOff.includes(d);
                      const isOn = a.detailsOn.includes(d) || (base.includes(d) && !a.detailsOff.includes(d));
                      return (
                        <button key={d} type="button" aria-pressed={isOn} onClick={() => cycle(d)}
                          title={own ? `Its own: ${isOn ? "on" : "off"} — click to follow the family again` : `As its family: ${isOn ? "on" : "off"} — click to switch it ${isOn ? "off" : "on"} for ${a.name}`}
                          className={cn("rounded-md border px-1.5 py-0.5 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isOn ? "border-primary/60 bg-primary/20 text-foreground" : "border-muted-foreground/30 text-muted-foreground hover:bg-muted/50",
                            own ? "font-semibold ring-1 ring-amber-400/60" : "border-dashed")}>
                          {SENTENCE_DETAIL_LABELS[d]}{own ? " •" : ""}
                        </button>
                      );
                    })}
                  </div>
                </>
              );
            })()}
          </div>

          <div className="space-y-1" data-testid={`inverse-${a.name}`}>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Told from the other side <span className="font-normal normal-case tracking-normal">— entered so, stored as another verb with the two ends swapped; the side that acted leads</span></h3>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">stored as</span>
              <select className="h-7 rounded-md border border-muted-foreground/30 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring" value={a.inverseOfId ?? ""} aria-label={`${a.name} is stored as`}
                onChange={(e) => run(() => updateContactActionAction(a.id, { inverseOfId: e.target.value || null }), () => updateContactActionAction(a.id, { inverseOfId: a.inverseOfId }))}>
                <option value="">— (it is canonical)</option>
                {contacts.actions.filter((x) => x.id !== a.id && !x.inverseOfId).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
              {a.inverseOfId && (
                <>
                  <span className="text-muted-foreground">at</span>
                  {rows.map((r) => (
                    <button key={r.site.id} type="button" aria-pressed={a.inverseAtSiteIds.includes(r.site.id)}
                      onClick={() => run(() => updateContactActionAction(a.id, { inverseAtSiteIds: a.inverseAtSiteIds.includes(r.site.id) ? a.inverseAtSiteIds.filter((x) => x !== r.site.id) : [...a.inverseAtSiteIds, r.site.id] }), () => updateContactActionAction(a.id, { inverseAtSiteIds: a.inverseAtSiteIds }))}
                      className={cn("rounded-md border px-1.5 py-0.5", a.inverseAtSiteIds.includes(r.site.id) ? "border-primary/60 bg-primary/20 font-semibold" : "border-muted-foreground/30 text-muted-foreground hover:text-foreground")}>
                      {r.site.name}
                    </button>
                  ))}
                  <span className="text-muted-foreground">depth</span>
                  <SpheresTextInput value={a.inverseDepth} optional placeholder="—" label={`Depth ${a.name} gives`} onCommit={(v) => save(() => updateContactActionAction(a.id, { inverseDepth: v }))} className="w-24" />
                </>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">By <span className="font-normal normal-case tracking-normal">— the ports that do it as a means, with the sizes it comes in (no points)</span></h3>
            {meansRows.length === 0 && <p className="text-xs italic text-muted-foreground">No port does it yet.</p>}
            {meansRows.length > 0 && (
              <table className="w-full text-xs">
                <tbody>
                  {meansRows.map(({ site: s, sizes }) => (
                    <tr key={s.id} data-testid={`by-${s.name}`}>
                      <td className="w-40 py-0.5 pr-1">{s.name} {s.owner !== "WOMAN" && <span className="text-muted-foreground">· {OWNER[s.owner]}</span>}</td>
                      <td className="py-0.5 pr-1">
                        <SpheresTextInput value={sizes.join(", ") || null} optional placeholder="sizes: 1 finger, fist …" label={`${a.name} by ${s.name}: sizes`}
                          onCommit={(v) => save(() => setSiteMeansAction(a.id, s.id, (v ?? "").split(",")))} />
                      </td>
                      <td className="w-9 py-0.5 text-right">
                        <button type="button" className={ICON_BTN} aria-label={`${s.name} no longer does ${a.name}`}
                          onClick={() => run(() => removeSiteMeansAction(a.id, s.id), () => setSiteMeansAction(a.id, s.id, sizes))}>
                          <X size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {meansFree.length > 0 && (
              <label className="inline-flex items-center gap-1">
                <Plus size={12} className="text-muted-foreground" aria-hidden="true" />
                <select className={SELECT} value="" aria-label={`Add a port that does ${a.name}`}
                  onChange={(e) => e.target.value && run(() => setSiteMeansAction(a.id, e.target.value, []), () => removeSiteMeansAction(a.id, e.target.value))}>
                  <option value="">Port…</option>
                  {meansFree.map((s) => <option key={s.id} value={s.id}>{s.name}{s.owner !== "WOMAN" ? ` (${OWNER[s.owner]})` : ""}</option>)}
                </select>
              </label>
            )}
          </div>

          <div className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Extras <span className="font-normal normal-case tracking-normal">— one option per extra on a sentence</span></h3>
            {a.extraGroups.length === 0 && <p className="text-xs italic text-muted-foreground">No extras.</p>}
            {a.extraGroups.map((g, i) => (
              <SpheresContactExtraGroup key={g.id} action={a} group={g} index={i} sites={rows.map((r) => r.site)} use={contacts.use.options} strands={strands} />
            ))}
            <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); if (addingGroup.trim()) save(() => createExtraGroupAction(a.id, addingGroup)).then(() => setAddingGroup("")).catch(() => {}); }}>
              <Plus size={12} className="text-muted-foreground" aria-hidden="true" />
              <input value={addingGroup} onChange={(e) => setAddingGroup(e.target.value)} placeholder="New extra (Depth, Pace …)" aria-label={`New extra of ${a.name}`}
                className="h-7 w-52 rounded-md border border-muted-foreground/30 bg-muted/30 px-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring" />
              <button type="submit" disabled={!addingGroup.trim()} className="h-7 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted/40 hover:text-foreground disabled:opacity-40">Add</button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
