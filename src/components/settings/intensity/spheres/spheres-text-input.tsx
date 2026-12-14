"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type SpheresTextInputProps = {
  value: string | null;
  label: string;
  placeholder?: string;
  /** Empty saves as null (descriptions, hints); otherwise empty puts the old text back */
  optional?: boolean;
  multiline?: boolean;
  onCommit: (value: string | null) => Promise<unknown>;
  className?: string;
  /** A datalist id whose options are offered (single line only) */
  list?: string;
};

// A text of the catalogue, saved on Enter (Ctrl+Enter when multiline) or blur; Escape puts the old text back.
export function SpheresTextInput({ value, label, placeholder, optional, multiline, onCommit, className, list }: SpheresTextInputProps) {
  const [text, setText] = useState(value ?? "");
  const [busy, setBusy] = useState(false);
  const cancelled = useRef(false);
  useEffect(() => setText(value ?? ""), [value]);

  async function commit() {
    const next = text.trim() || null;
    if (next === (value ?? null)) return;
    if (!next && !optional) {
      setText(value ?? "");
      return;
    }
    setBusy(true);
    try {
      await onCommit(next);
    } catch {
      setText(value ?? "");
    } finally {
      setBusy(false);
    }
  }
  const props = {
    value: text,
    placeholder,
    "aria-label": label,
    "aria-busy": busy || undefined,
    onBlur: () => {
      if (cancelled.current) {
        cancelled.current = false;
        return;
      }
      void commit();
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (e.key === "Enter" && (!multiline || e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        e.currentTarget.blur();
      }
      if (e.key === "Escape") {
        cancelled.current = true;
        setText(value ?? "");
        e.currentTarget.blur();
      }
    },
    className: cn(
      "w-full min-w-0 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-sm hover:border-white/15 focus:border-white/15 focus:bg-muted/30 focus:outline-none focus:ring-1 focus:ring-ring aria-[busy]:opacity-60",
      className,
    ),
  };
  return multiline ? (
    <textarea rows={2} {...props} onChange={(e) => setText(e.target.value)} className={cn(props.className, "resize-y text-xs text-muted-foreground")} />
  ) : (
    <input type="text" list={list} {...props} onChange={(e) => setText(e.target.value)} />
  );
}
