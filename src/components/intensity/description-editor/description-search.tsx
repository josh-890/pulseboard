"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import type { EditorData, SentenceDraft } from "@/lib/services/description-editor-service";
import { cn } from "@/lib/utils";
import type { EditorTemplate } from "@/lib/services/description-editor-service";
import { actionName, parseSentence, portName, sentenceFromName } from "./description-model";
import { DescriptionTemplatePreview } from "./description-template-preview";

export type DescriptionSearchProps = {
  data: EditorData;
  onAdd: (s: SentenceDraft) => void;
  /** ←/→ in the empty field: the previous / next photo */
  onPrev?: () => void;
  onNext?: () => void;
  /** ⏎ in the empty field: save + the next photo (S4c) */
  onEnterEmpty?: () => void;
  /** Alt+M: mark / unmark the photo (S4c) */
  onMark?: () => void;
  /** A template chosen (2026-12-15) */
  onTemplate?: (t: EditorTemplate) => void;
};

type Hit = { key: string; group: "Sentences" | "Templates" | "Words"; title: string; hint: string; s?: SentenceDraft; t?: EditorTemplate };

/** "n blo" — names only; "t …" — templates only (they join with S5) */
function scopeOf(text: string): { scope: "n" | "t" | null; q: string } {
  const m = /^([nt])\s+(.*)$/i.exec(text.trimStart());
  return m ? { scope: m[1].toLowerCase() as "n" | "t", q: m[2].trim().toLowerCase() } : { scope: null, q: text.trim().toLowerCase() };
}

// The search line at the top of the description editor (the user, 2026-12-15): the cursor is in it when the editor
// opens, typing lists the hits grouped by kind (VS Code / Raycast: no prefix in names, an optional filter prefix);
// ↑↓ choose, ⏎ adds and empties the field, Esc empties it — or, empty, hands the keyboard back to the viewer; ←→ in
// the empty field turn the photo.
export function DescriptionSearch({ data, onAdd, onPrev, onNext, onEnterEmpty, onMark, onTemplate }: DescriptionSearchProps) {
  const [text, setText] = useState("");
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus({ preventScroll: true }); }, [data.mediaItemId]);

  const hits = useMemo((): Hit[] => {
    const { scope, q } = scopeOf(text);
    if (!q) return [];
    const out: Hit[] = [];
    if (scope !== "t" && q.length >= 2) {
      for (const n of data.names) {
        const words = [n.name, ...n.aliases].flatMap((x) => [x.toLowerCase(), ...x.toLowerCase().split(/\s+/)]);
        if (!words.some((w) => w.startsWith(q))) continue;
        const s = sentenceFromName(data, n);
        const alias = n.aliases.find((a) => a.toLowerCase().startsWith(q));
        const grade = s && data.grades.flatMap((g) => g.steps).find((x) => x.id === s.gradeStepId)?.code;
        if (s) out.push({ key: `n:${n.id}`, group: "Sentences", title: n.name, s,
          hint: [alias && `also ${alias}`, actionName(data, s.actionId), grade, portName(data, s.toSiteId)].filter(Boolean).join(" · ") });
        if (out.length >= 8) break;
      }
    }
    if (scope !== "n" && q.length >= 2) {
      let n = 0;
      for (const t of data.templates) {
        const words = [t.name, ...t.aliases].flatMap((x) => [x.toLowerCase(), ...x.toLowerCase().split(/\s+/)]);
        if (!words.some((w) => w.startsWith(q))) continue;
        const k = t.draft.sentences.length;
        out.push({ key: `t:${t.id}`, group: "Templates", title: t.name, t,
          hint: [`⧉ ${k} sentence${k === 1 ? "" : "s"}`, t.women.length > 1 || t.men ? [t.women.join("+"), t.men ? `M1${t.men > 1 ? `–M${t.men}` : ""}` : ""].filter(Boolean).join(" ") : "", t.tagNames.length ? `+ ${t.tagNames.join(", ")}` : ""].filter(Boolean).join(" · ") });
        if (++n >= 6) break;
      }
    }
    if (!scope) {
      const parsed = parseSentence(data, text);
      if (parsed.sentence) out.push({ key: "words", group: "Words", title: parsed.label, hint: "from your words", s: parsed.sentence });
    }
    return out;
  }, [data, text]);
  const parsedHint = useMemo(() => {
    const { scope, q } = scopeOf(text);
    if (scope || !q || hits.some((h) => h.group === "Words")) return null;
    const p = parseSentence(data, text);
    return p.sentence ? null : p.label;
  }, [data, text, hits]);
  const at = Math.min(sel, Math.max(0, hits.length - 1));

  const add = (h: Hit) => { if (h.t) onTemplate?.(h.t); else if (h.s) onAdd(h.s); setText(""); setSel(0); input.current?.focus(); };
  const groups = [...new Set(hits.map((h) => h.group))];

  return (
    <div className="relative" data-testid="description-search">
      <label className="flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-black/40 px-2 focus-within:border-sky-400/80 focus-within:ring-1 focus-within:ring-sky-400/40">
        <Search size={14} className="shrink-0 text-white/50" aria-hidden="true" />
        <input
          ref={input} value={text} role="combobox" aria-expanded={hits.length > 0} aria-controls="description-search-hits" aria-label="Describe — a name or words"
          aria-activedescendant={hits[at] ? `description-hit-${at}` : undefined}
          placeholder="Blowjob · presenting anus · m1 penis anna mouth …  (n / t to filter)"
          onChange={(e) => { setText(e.target.value); setSel(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && hits.length) { e.preventDefault(); setSel((at + 1) % hits.length); }
            else if (e.key === "ArrowUp" && hits.length) { e.preventDefault(); setSel((at - 1 + hits.length) % hits.length); }
            else if (e.key === "Enter" && hits[at]) { e.preventDefault(); add(hits[at]); }
            else if (e.key === "Enter" && !text.trim() && onEnterEmpty) { e.preventDefault(); onEnterEmpty(); }
            else if (e.altKey && (e.key === "m" || e.key === "M" || e.code === "KeyM") && onMark) { e.preventDefault(); onMark(); }
            else if (e.key === "Escape") {
              e.preventDefault(); e.stopPropagation();
              if (text) { setText(""); setSel(0); } else input.current?.blur();
            } else if (!text && e.key === "ArrowLeft" && onPrev) { e.preventDefault(); onPrev(); }
            else if (!text && e.key === "ArrowRight" && onNext) { e.preventDefault(); onNext(); }
          }}
          className="h-9 w-full bg-transparent text-[13px] text-white placeholder:text-white/35 focus:outline-none"
        />
      </label>
      {hits.length > 0 && (
        <ul id="description-search-hits" role="listbox" aria-label="Hits" className="mt-1 space-y-1 rounded-lg border border-white/15 bg-zinc-900/95 p-1">
          {groups.map((g) => (
            <li key={g}>
              <p className="px-2 pt-1 text-[10px] uppercase tracking-wider text-white/40">{g}</p>
              <ul>
                {hits.map((h, i) => h.group === g && (
                  <li key={h.key}>
                    <button type="button" id={`description-hit-${i}`} role="option" aria-selected={i === at} onMouseEnter={() => setSel(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => add(h)}
                      className={cn("flex w-full items-baseline gap-2 rounded px-2 py-1 text-left text-[12px] text-white/85", i === at && "bg-sky-400/20 text-white")}>
                      <span className="w-3 shrink-0 text-sky-200">{i === at ? "⏎" : ""}</span>
                      <span className="truncate font-medium">{h.title}</span>
                      {h.hint && <span className="ml-auto shrink-0 truncate text-[11px] text-white/45">{h.hint}</span>}
                      {h.t && h.t.uses > 0 && <DescriptionTemplatePreview templateId={h.t.id} uses={h.t.uses} />}
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      {!hits.length && parsedHint && <p className="mt-1 px-1 text-[11px] text-white/50">{parsedHint}</p>}
    </div>
  );
}
