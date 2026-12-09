"use client";

import type { SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import { SPHERES, type Sphere } from "@/lib/intensity-spheres";
import { updateStrandAction } from "@/lib/actions/intensity-spheres-editor-actions";
import type { StrandPatch } from "@/lib/services/intensity-spheres-editor-service";
import { sphereName } from "@/components/intensity/rating-card/rating-card-model";
import { SpheresValueInput } from "./spheres-value-input";
import { SpheresTextInput } from "./spheres-text-input";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresRolesTabProps = {
  strand: SpheresStrand;
  /** Acts on this strand — its kind is fixed while there are any */
  used: number;
};

export const STRAND_KINDS = [
  { id: "STEPS", label: "Steps", hint: "One step per act (Display, Stimulation …)" },
  { id: "OPENINGS", label: "Openings", hint: "What fills each opening decides (Penetration, Use · Openings)" },
  { id: "PLACES", label: "Places", hint: "Each receiving woman has her own place step (Finish)" },
] as const;

const LIMITS = [
  { key: "minWomen", label: "Women at least", hint: "Fewer women in ① hide the strand" },
  { key: "maxWomen", label: "Women at most", hint: "More women in ① hide the strand" },
  { key: "minMen", label: "Men at least", hint: "Penetration and Finish need a man" },
  { key: "minOthers", label: "Others at least", hint: "Oral needs another person" },
] as const;

const SELECT = "h-8 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50";

// The strand itself (S4a): its sphere, kind, hint and the role schema's limits on the people chosen in ①.
export function SpheresRolesTab({ strand, used }: SpheresRolesTabProps) {
  const { save } = useSpheresEdit();
  const patch = (p: StrandPatch, old?: StrandPatch) => save(() => updateStrandAction(strand.id, p), old ? () => updateStrandAction(strand.id, old) : undefined);

  return (
    <div className="grid max-w-2xl gap-4">
      <div className="grid gap-1">
        <span className="text-xs font-medium text-muted-foreground">Hint</span>
        <SpheresTextInput value={strand.hint} label="Strand hint" placeholder="What belongs here…" optional multiline onCommit={(v) => patch({ hint: v })} />
      </div>
      <div className="flex flex-wrap gap-4">
        <label className="grid gap-1">
          <span className="text-xs font-medium text-muted-foreground">Sphere</span>
          <select className={SELECT} value={strand.sphere} aria-label="Sphere"
            onChange={(e) => patch({ sphere: e.target.value as Sphere }, { sphere: strand.sphere }).catch(() => {})}>
            {SPHERES.map((s) => <option key={s} value={s}>{sphereName(s)}</option>)}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-xs font-medium text-muted-foreground">Kind</span>
          <select className={SELECT} value={strand.kind} aria-label="Kind" disabled={used > 0}
            title={used > 0 ? `Fixed while ${used} acts use the strand` : STRAND_KINDS.find((k) => k.id === strand.kind)?.hint}
            onChange={(e) => patch({ kind: e.target.value as SpheresStrand["kind"] }).catch(() => {})}>
            {STRAND_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
        </label>
      </div>
      <div className="grid gap-1">
        <span className="text-xs font-medium text-muted-foreground">People in ① — empty for no limit</span>
        <div className="flex flex-wrap gap-4">
          {LIMITS.map((l) => (
            <label key={l.key} className="flex items-center gap-2 text-sm" title={l.hint}>
              <span>{l.label}</span>
              <SpheresValueInput value={strand.limits[l.key]} label={l.label} allowNull whole onCommit={(v) => patch({ [l.key]: v }, { [l.key]: strand.limits[l.key] })} />
            </label>
          ))}
        </div>
      </div>
      <div className="grid gap-2">
        <span className="text-xs font-medium text-muted-foreground">Objects and openings</span>
        <label className="flex items-center gap-2 text-sm" title="The card builds sentences — who · does · where · with what — instead of Region, the object line and the fills; their points come from the contact catalogue">
          <input type="checkbox" checked={strand.usesContacts} aria-label="The strand reads sentences"
            onChange={() => patch({ usesContacts: !strand.usesContacts }, { usesContacts: strand.usesContacts }).catch(() => {})} />
          Reads sentences (who · does · where · with what)
        </label>
        {strand.kind !== "OPENINGS" && (
          <label className="flex items-center gap-2 text-sm" title="The card offers the object catalogue instead of a Means modifier; its load counts by the Region chosen">
            <input type="checkbox" checked={strand.objectPicker} onChange={() => patch({ objectPicker: !strand.objectPicker }, { objectPicker: strand.objectPicker }).catch(() => {})} />
            The means is an object (load index by the region)
          </label>
        )}
        {strand.kind === "OPENINGS" && (
          <label className="flex items-center gap-2 text-sm" title="Added when the anus is filled (a man or an object); empty for the default 1.5">
            <span>A filled anus</span>
            <SpheresValueInput value={strand.anusPoints} label="Points of a filled anus" prefix="+" allowNull onCommit={(v) => patch({ anusPoints: v }, { anusPoints: strand.anusPoints })} />
          </label>
        )}
      </div>
    </div>
  );
}
