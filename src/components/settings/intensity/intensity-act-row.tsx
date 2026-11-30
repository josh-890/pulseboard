"use client";

import { useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { updateIntensityActAction } from "@/lib/actions/intensity-catalog-actions";
import type { IntensityCatalog } from "@/lib/services/intensity-catalog-service";
import { cn } from "@/lib/utils";
import { ladderColor } from "@/lib/intensity-ladders";
import { IntensityHoverText } from "@/components/intensity/intensity-hover-text";
import { useCatalogCall } from "./use-catalog-call";
import { swallowClickAfterDrag } from "./use-act-board";

export type IntensityActRowProps = {
  act: IntensityCatalog["scenarios"][number]["acts"][number];
  /** Descriptions folded away: only on hover */
  showDescription: boolean;
  /** Open in the act's panel */
  selected?: boolean;
  /** Its actlets as chips, with their points (2026-12-01) — else "+ N actlets" */
  showActlets?: boolean;
  /** Its ladder — the card takes its colour */
  ladder?: { name: string; color: string } | null;
  /** Another ladder is lit up */
  dimmed?: boolean;
  onOpen: (id: string) => void;
};

const points = (p: number) => (p > 0 ? `+${p}` : p < 0 ? `−${-p}` : "±0");

// One act in its cell, a card: its title (what a session offers to tick), the
// description behind it, and how many sessions tick it. Click (or Enter) opens
// its panel (K2); double-click (or F2) renames it right here. It drags to any
// cell (K1) — that is how its level changes; press and move, or Space. A field
// inside doesn't start a drag.
const isControl = (t: EventTarget) =>
  !!(t as HTMLElement).closest("input, textarea, button, [data-no-drag]");

export function IntensityActRow({
  act,
  showDescription,
  selected = false,
  showActlets = false,
  ladder = null,
  dimmed = false,
  onOpen,
}: IntensityActRowProps) {
  const { call } = useCatalogCall();
  const used = act._count.contributions;
  const [renaming, setRenaming] = useState(false);
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: act.id });

  async function rename(text: string) {
    setRenaming(false);
    const name = text.trim();
    if (!name || name === act.name) return;
    await call(() => updateIntensityActAction(act.id, { name })).catch(() =>
      setRenaming(true),
    );
  }

  return (
    <li
      ref={(el) => {
        setNodeRef(el);
        setActivatorNodeRef(el);
      }}
      data-act-id={act.id}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      aria-roledescription="act card"
      aria-label={`${act.name}, level ${act.level}${ladder ? `, ladder ${ladder.name}` : ""} — open with Enter, drag with Space`}
      aria-current={selected ? "true" : undefined}
      // Typing is not a drag
      onMouseDown={(e) => !isControl(e.target) && listeners?.onMouseDown?.(e)}
      onTouchStart={(e) => !isControl(e.target) && listeners?.onTouchStart?.(e)}
      onKeyDown={(e) => {
        if (isControl(e.target)) return;
        if (e.key === "Enter") {
          e.preventDefault();
          onOpen(act.id);
        } else if (e.key === "F2") {
          e.preventDefault();
          setRenaming(true);
        } else {
          listeners?.onKeyDown?.(e);
        }
      }}
      onClickCapture={swallowClickAfterDrag}
      onClick={(e) => !isControl(e.target) && onOpen(act.id)}
      onDoubleClick={(e) => {
        if (isControl(e.target)) return;
        e.preventDefault();
        setRenaming(true);
      }}
      className={cn(
        "group/act relative cursor-grab rounded-lg border px-1.5 py-0.5 transition-opacity duration-150 active:cursor-grabbing",
        ladder ? ladderColor(ladder.color).card : "bg-muted/30 border-white/10",
        "focus-visible:ring-primary/60 outline-none focus-visible:ring-2",
        dimmed && !selected && "opacity-25 hover:opacity-70",
        selected && "border-primary/60 bg-primary/10 ring-primary/40 ring-1",
        isDragging && "opacity-30",
      )}
    >
      {renaming ? (
        <input
          autoFocus
          defaultValue={act.name}
          aria-label={`Rename ${act.name}`}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => void rename(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setRenaming(false);
            }
          }}
          className="border-primary/30 bg-background focus:ring-primary/50 w-full rounded-md border px-1.5 py-0.5 text-sm outline-none focus:ring-1"
        />
      ) : (
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <IntensityHoverText
              side="top"
              text={showDescription ? null : act.description}
            >
              <span
                aria-label={`Act ${act.name}, level ${act.level}`}
                className={cn(
                  "block px-1 py-0.5 text-sm font-medium",
                  !showDescription &&
                    act.description &&
                    "decoration-muted-foreground/50 underline decoration-dotted underline-offset-4",
                )}
              >
                {act.name}
              </span>
            </IntensityHoverText>
            {act.actlets.length > 0 && showActlets && (
              <span className="flex flex-wrap gap-0.5 px-1 pb-0.5" data-testid="act-actlet-chips">
                {act.actlets.map((a) => (
                  <span
                    key={a.id}
                    title={a.groupId ? `${a.name} — one of its group per photo` : `${a.name} — combines freely`}
                    className={cn(
                      "rounded border border-current/40 px-1 text-[10px] leading-4 whitespace-nowrap tabular-nums opacity-90",
                      a.groupId && "border-dashed",
                    )}
                  >
                    {a.name} {points(a.points)}
                  </span>
                ))}
              </span>
            )}
            {act.actlets.length > 0 && !showActlets && (
              <span
                className="text-muted-foreground block truncate px-1 text-[10px]"
                title={act.actlets.map((a) => `${a.name} (${a.points > 0 ? "+" : ""}${a.points})`).join(" · ")}
                data-testid="act-actlet-count"
              >
                + {act.actlets.length} {act.actlets.length === 1 ? "actlet" : "actlets"}
              </span>
            )}
          </div>
          {used > 0 && (
            <span
              className="text-muted-foreground shrink-0 pt-1 text-[10px] tabular-nums"
              title={`Ticked in ${used} ${used === 1 ? "session" : "sessions"}`}
            >
              {used}×
            </span>
          )}
        </div>
      )}
      {showDescription && act.description && !renaming && (
        <p className="text-muted-foreground px-1 pb-0.5 text-xs whitespace-pre-line">
          {act.description}
        </p>
      )}
    </li>
  );
}
