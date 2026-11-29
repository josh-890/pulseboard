"use client";

import { FolderInput, Trash2, Unlink } from "lucide-react";
import { InlineEditable } from "@/components/shared/inline-editable";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deleteIntensitySignAction, updateIntensitySignAction } from "@/lib/actions/intensity-catalog-actions";
import type { IntensityCatalog } from "@/lib/services/intensity-catalog-service";
import { IntensityStepInput } from "./intensity-step-input";
import { useCatalogCall } from "./use-catalog-call";

export type IntensitySignRowProps = {
  sign: IntensityCatalog["signs"][number];
  groups: IntensityCatalog["signGroups"];
};

const ICON =
  "text-muted-foreground shrink-0 rounded p-1 opacity-60 transition-colors group-hover/sign:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

// One sign (2026-11-30) in one line, like an extra: group in/out, its name and
// the visible criterion it is set by, the points it adds to every act on the
// photo, how often it is marked, and delete while unused.
export function IntensitySignRow({ sign, groups }: IntensitySignRowProps) {
  const { call, run } = useCatalogCall();
  const used = sign._count.marks;
  const setGroup = (groupId: string | null) => run(() => updateIntensitySignAction(sign.id, { groupId }));

  return (
    <li className="group/sign bg-muted/20 flex items-start gap-1 rounded-lg border border-white/10 px-1.5 py-1">
      {sign.groupId ? (
        <button
          type="button"
          onClick={() => setGroup(null)}
          aria-label={`Take ${sign.name} out of its group`}
          title="Take it out of the group"
          className={`${ICON} hover:bg-muted/50 hover:text-foreground mt-0.5`}
        >
          <Unlink size={12} aria-hidden="true" />
        </button>
      ) : (
        groups.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`Put ${sign.name} into a group`}
                title="Put it into a group"
                className={`${ICON} hover:bg-muted/50 hover:text-foreground mt-0.5`}
              >
                <FolderInput size={12} aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel className="text-xs">Into the group</DropdownMenuLabel>
              {groups.map((g) => (
                <DropdownMenuItem key={g.id} onSelect={() => setGroup(g.id)}>
                  {g.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )
      )}
      <div className="min-w-0 flex-1">
        <InlineEditable
          value={sign.name}
          onSave={(name) => call(() => updateIntensitySignAction(sign.id, { name }))}
          className="px-1 text-sm font-medium"
        >
          {sign.name}
        </InlineEditable>
        <InlineEditable
          value={sign.description ?? ""}
          onSave={(description) => call(() => updateIntensitySignAction(sign.id, { description }))}
          className="text-muted-foreground px-1 text-[11px] leading-4"
        >
          {sign.description || <span className="italic opacity-70">What on the photo shows it…</span>}
        </InlineEditable>
      </div>
      <IntensityStepInput
        key={sign.points}
        value={sign.points}
        prefix={sign.points < 0 ? undefined : "+"}
        allowNegative
        label={`Points of ${sign.name}`}
        onCommit={(points) => call(() => updateIntensitySignAction(sign.id, { points }))}
      />
      <span className="text-muted-foreground mt-1 w-8 shrink-0 text-right text-[10px] tabular-nums" title="Photos marked with it">
        {used > 0 ? `${used}×` : ""}
      </span>
      <button
        type="button"
        onClick={() => run(() => deleteIntensitySignAction(sign.id))}
        disabled={used > 0}
        aria-label={`Delete ${sign.name}`}
        title={used > 0 ? "Marked on photos — cannot delete" : "Delete"}
        className={`${ICON} hover:bg-destructive/10 hover:text-destructive disabled:hover:text-muted-foreground mt-0.5 disabled:opacity-30 disabled:hover:bg-transparent`}
      >
        <Trash2 size={12} aria-hidden="true" />
      </button>
    </li>
  );
}
