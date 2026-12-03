"use client";

import { forwardRef } from "react";
import { Plus, Users } from "lucide-react";
import { menOf, type Participants } from "@/lib/intensity-participants";
import type { PhotoLead } from "./photo-intensity";
import { cn } from "@/lib/utils";

export type PickerParticipantsProps = {
  /** The session's leads on the photos in hand */
  leads: PhotoLead[];
  /** Others only appearing — shown, never chosen */
  others: { id: string; label: string }[];
  /** Men on camera in the session — one chip each */
  men: number;
  /** A man's note by M-position (2026-12-03): "the blond one" — told apart on his chip */
  manNotes?: Record<number, string | null>;
  value: Participants;
  onChange: (next: Participants) => void;
  /** One man more on camera — offered while the session has none */
  onAddMan?: () => void;
  avatarOf: (personId: string) => string | null | undefined;
  /** Enter / ↓: on to the act */
  onDone: () => void;
  /** The viewer's A lands here while nobody is chosen */
  focusTarget?: boolean;
  dark?: boolean;
};

/** The key a woman's chip answers to: the first letter of her name not taken yet */
export function participantKeys(leads: PhotoLead[]): Map<string, string> {
  const taken = new Set<string>();
  const out = new Map<string, string>();
  for (const l of leads) {
    const letters = l.label.toLowerCase().replace(/[^a-z]/g, "");
    const key = [...letters].find((c) => !taken.has(c)) ?? [..."abcdefghijklmnopqrstuvwxyz"].find((c) => !taken.has(c)) ?? "";
    taken.add(key);
    out.set(l.personId, key);
  }
  return out;
}

// ① Who takes part (2026-12-02, grilling round 3): the women on the photo by
// name and the men as M1 … — men are not recorded as people, only counted.
// A letter toggles a woman, ⇧letter chooses her alone; a digit toggles a man.
// The choice decides the column and whom a partner act is with.
export const PickerParticipants = forwardRef<HTMLDivElement, PickerParticipantsProps>(function PickerParticipants(
  { leads, others, men, manNotes, value, onChange, onAddMan, avatarOf, onDone, focusTarget, dark },
  ref,
) {
  const keys = participantKeys(leads);
  const muted = dark ? "text-white/55" : "text-muted-foreground";
  const toggleWoman = (id: string, only: boolean) =>
    onChange(only ? { women: [id], men: 0 } : { ...value, women: value.women.includes(id) ? value.women.filter((x) => x !== id) : [...value.women, id] });
  // Each man on his own (2026-12-03): which of them takes part is kept — his relation counts
  const chosenMen = menOf(value);
  const toggleMan = (n: number) => {
    const menAt = chosenMen.includes(n) ? chosenMen.filter((x) => x !== n) : [...chosenMen, n].sort((a, b) => a - b);
    onChange({ ...value, men: menAt.length, menAt });
  };

  function onKey(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      onDone();
      return;
    }
    if (/^[1-9]$/.test(e.key) && Number(e.key) <= men) {
      e.preventDefault();
      toggleMan(Number(e.key));
      return;
    }
    const lead = leads.find((l) => keys.get(l.personId) === e.key.toLowerCase());
    if (lead) {
      e.preventDefault();
      toggleWoman(lead.personId, e.shiftKey);
    }
  }

  const chip = (on: boolean) =>
    cn(
      "flex min-w-0 items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2",
      dark ? "focus-visible:ring-white/60" : "focus-visible:ring-ring",
      on
        ? "border-primary/60 bg-primary/20"
        : dark
          ? "border-white/20 text-white/60 hover:border-white/40 hover:text-white"
          : "border-border/50 text-muted-foreground hover:border-border hover:text-foreground",
    );
  const kbd = cn("font-mono text-[9px]", muted);

  return (
    <div
      ref={ref}
      role="group"
      aria-label="Who takes part"
      tabIndex={0}
      data-picker-focus={focusTarget || undefined}
      onKeyDown={onKey}
      data-testid="picker-participants"
      className={cn("flex flex-wrap items-center gap-1 rounded-md p-0.5 focus-visible:outline-none focus-visible:ring-2", dark ? "focus-visible:ring-white/40" : "focus-visible:ring-ring/60")}
    >
      <Users size={13} aria-hidden className={cn("mr-0.5 shrink-0", muted)} />
      {leads.map((l) => {
        const on = value.women.includes(l.personId);
        const avatar = avatarOf(l.personId);
        return (
          <button
            key={l.personId}
            type="button"
            tabIndex={-1}
            aria-pressed={on}
            onClick={() => toggleWoman(l.personId, false)}
            onDoubleClick={() => toggleWoman(l.personId, true)}
            title={`${l.label} — ${keys.get(l.personId)} toggles, ⇧${keys.get(l.personId)?.toUpperCase()} or double-click: only her`}
            className={chip(on)}
          >
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element -- MinIO URL
              <img src={avatar} alt="" className="h-5 w-5 shrink-0 rounded-full object-cover" />
            ) : (
              <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px]", dark ? "bg-white/15" : "bg-muted")}>{l.label.slice(0, 1)}</span>
            )}
            <span className="truncate">{l.label}</span>
            <kbd className={kbd}>{keys.get(l.personId)}</kbd>
          </button>
        );
      })}
      {Array.from({ length: men }, (_, i) => i + 1).map((n) => (
        <button
          key={`m${n}`}
          type="button"
          tabIndex={-1}
          aria-pressed={chosenMen.includes(n)}
          onClick={() => toggleMan(n)}
          title={`${manNotes?.[n] ? `${manNotes[n]} — ` : ""}a man on camera — ${n} toggles`}
          className={cn(chip(chosenMen.includes(n)), "pl-2")}
        >
          M{n}
          {manNotes?.[n] && <span className="max-w-24 truncate font-normal opacity-80">{manNotes[n]}</span>}
          <kbd className={kbd}>{n}</kbd>
        </button>
      ))}
      {men === 0 && onAddMan && (
        <button
          type="button"
          tabIndex={-1}
          onClick={onAddMan}
          title="A man is on camera in this session — counts him and makes him a participant"
          className={cn("inline-flex items-center gap-0.5 rounded-full border border-dashed px-2 py-0.5 text-[11px]", dark ? "border-white/20 text-white/55 hover:text-white" : "border-border text-muted-foreground hover:text-foreground")}
        >
          <Plus size={11} aria-hidden /> Man
        </button>
      )}
      {others.map((o) => (
        <span
          key={o.id}
          title="Only appearing — carries no intensity"
          aria-disabled="true"
          className={cn("rounded-full border border-dashed px-2 py-0.5 text-[11px]", dark ? "border-white/15 text-white/35" : "border-border/50 text-muted-foreground/60")}
        >
          {o.label}
        </span>
      ))}
    </div>
  );
});
