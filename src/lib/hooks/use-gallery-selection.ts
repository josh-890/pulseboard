"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyRange,
  groupSelectionState,
  invertWithin,
  pruneTo,
} from "@/lib/gallery-selection";
import type { SelectionAnchor } from "@/lib/gallery-selection";

type Modifiers = { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean };

type UseGallerySelectionArgs = {
  /** Image ids in the order the grid draws them — what ranges and Select all run over. */
  visibleOrder: string[];
  /** Open an image (lightbox) — a plain click does this when nothing is selected. */
  onOpen: (id: string) => void;
  /** False while a lightbox or dialog owns the keyboard. */
  keyboardEnabled: boolean;
  /**
   * Rating mode (2026-12-02, while the intensity panel is open): a click opens
   * the viewer (with the picker docked) — always, even with photos selected;
   * Ctrl/Cmd or the checkbox adds one, Shift a range; ←→ move a selection,
   * Enter opens it.
   */
  pro?: boolean;
  /** Esc with nothing selected (2026-12-03: closes the intensity panel before the page is left) */
  onEscape?: () => void;
};

/**
 * Multi-select for an image grid (set + session galleries), Google Photos style:
 * checkbox or Space toggles and sets the anchor; Shift extends from the anchor
 * with the anchor's state (see `applyRange`); once something is selected a click
 * on the image selects instead of opening; Ctrl/Cmd+A selects every visible
 * image; Esc clears.
 */
export function useGallerySelection({ visibleOrder, onOpen, keyboardEnabled, pro = false, onEscape }: UseGallerySelectionArgs) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const anchorRef = useRef<SelectionAnchor | null>(null);

  const toggle = useCallback(
    (id: string, mods: Modifiers) => {
      const anchor = anchorRef.current;
      if (mods.shiftKey && anchor) {
        setSelectedIds((prev) => applyRange(prev, visibleOrder, anchor, id));
        return;
      }
      const select = !selectedIds.has(id);
      anchorRef.current = { id, selected: select };
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (select) next.add(id);
        else next.delete(id);
        return next;
      });
    },
    [visibleOrder, selectedIds],
  );

  /** Select exactly these (pro mode's plain click, the panel's jump to a photo) */
  const selectOnly = useCallback((ids: string[]) => {
    anchorRef.current = ids[0] ? { id: ids[0], selected: true } : null;
    setSelectedIds(new Set(ids));
  }, []);

  /** Move a single selection one step in the grid's order, bringing it into view */
  const moveBy = useCallback(
    (delta: number) => {
      if (visibleOrder.length === 0) return;
      const at = anchorRef.current ? visibleOrder.indexOf(anchorRef.current.id) : -1;
      const next = visibleOrder[Math.max(0, Math.min(visibleOrder.length - 1, at + delta))]!;
      selectOnly([next]);
      document.querySelector(`[data-media-id="${CSS.escape(next)}"]`)?.scrollIntoView({ block: "nearest" });
    },
    [visibleOrder, selectOnly],
  );

  const tileClick = useCallback(
    (id: string, e: React.MouseEvent) => {
      if (pro) {
        // A plain click opens the viewer, as with the panel closed (2026-12-03) — selecting is Ctrl / ⇧ / the checkbox
        if (e.shiftKey && anchorRef.current) setSelectedIds((prev) => applyRange(prev, visibleOrder, { id: anchorRef.current!.id, selected: true }, id));
        else if (e.metaKey || e.ctrlKey || e.shiftKey) toggle(id, e);
        else onOpen(id);
        return;
      }
      if (selectedIds.size > 0 || e.shiftKey || e.metaKey || e.ctrlKey) toggle(id, e);
      else onOpen(id);
    },
    [pro, visibleOrder, selectedIds.size, toggle, onOpen],
  );

  const clear = useCallback(() => {
    anchorRef.current = null;
    setSelectedIds(new Set());
  }, []);

  const selectAll = useCallback(() => {
    anchorRef.current = null;
    setSelectedIds(new Set(visibleOrder));
  }, [visibleOrder]);

  const invert = useCallback(() => {
    anchorRef.current = null;
    setSelectedIds((prev) => invertWithin(prev, visibleOrder));
  }, [visibleOrder]);

  const toggleGroup = useCallback((ids: string[]) => {
    anchorRef.current = null;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (groupSelectionState(prev, ids) === "all") for (const id of ids) next.delete(id);
      else for (const id of ids) next.add(id);
      return next;
    });
  }, []);

  /** Drop everything not in `order` — after a filter change or a bulk edit hid images. */
  const pruneToVisible = useCallback((order: string[]) => {
    setSelectedIds((prev) => pruneTo(prev, order));
  }, []);

  const groupState = useCallback(
    (ids: string[]) => groupSelectionState(selectedIds, ids),
    [selectedIds],
  );

  useEffect(() => {
    if (!keyboardEnabled) return;
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector('[role="dialog"], [data-lightbox-open]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a" && visibleOrder.length > 0) {
        e.preventDefault();
        selectAll();
      } else if (pro && !e.metaKey && !e.ctrlKey && !e.altKey && (e.key === "ArrowRight" || e.key === "ArrowLeft") && visibleOrder.length > 0) {
        // Pro mode: the arrows move the selection — only while focus is not in the panel
        if (t?.closest("[data-rating-panel]")) return;
        // Only when something is selected — otherwise ←/→ page through the list as always
        if (selectedIds.size === 0) return;
        e.preventDefault();
        e.stopPropagation();
        moveBy(e.key === "ArrowRight" ? 1 : -1);
      } else if (pro && e.key === "Enter" && anchorRef.current && selectedIds.has(anchorRef.current.id)) {
        if (t?.closest("[data-rating-panel]") || t?.closest("[data-media-id]")) return;
        e.preventDefault();
        onOpen(anchorRef.current.id);
      } else if (e.key === "Escape" && selectedIds.size > 0) {
        // The browse nav bar listens on window and takes Esc as "back to the
        // list" — clearing a selection must not also leave the page.
        e.preventDefault();
        e.stopPropagation();
        clear();
      } else if (e.key === "Escape" && onEscape) {
        // Esc closes the panel first; the next one leaves the page as always
        e.preventDefault();
        e.stopPropagation();
        onEscape();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [keyboardEnabled, visibleOrder, selectedIds, selectAll, clear, pro, moveBy, onOpen, onEscape]);

  return {
    selectedIds,
    setSelectedIds,
    selectOnly,
    moveBy,
    toggle,
    tileClick,
    clear,
    selectAll,
    invert,
    toggleGroup,
    groupState,
    pruneToVisible,
  };
}
