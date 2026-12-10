"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SearchSyntaxChips, SearchSyntaxHelp } from "@/components/shared/search-syntax-hint";
import type { SearchField } from "@/lib/search-query";
import { toast } from "sonner";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Search,
  X,
  ArrowUpDown,
  Check,
  ChevronDown,
  FilterX,
  Calendar,
  User,
  Layers,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { clearBrowseContext } from "@/lib/browse-context";
import { TagFilterButton, TagFilterChips, TagQueryBox } from "@/components/tags";
import type { TagFacetGroup } from "@/lib/services/tag-filter-service";
import type { TaggableEntity } from "@/lib/tag-domains";
import { parseTagQuery, serializeTagQuery, type TagQuery } from "@/lib/tag-query";

// ─── Types ────────────────────────────────────────────────────────────────────

type SortOption = {
  value: string;
  label: string;
};

type PillFilter = {
  type: "pill";
  param: string;
  label: string;
  /** Value treated as the default (active when no param; clears the param on click). Defaults to "all". */
  defaultValue?: string;
  options: { value: string; label: string; count?: number }[];
};

type FacetFilter = {
  type: "facet";
  param: string;
  label: string;
  options: { value: string; label: string; count?: number }[];
  searchable?: boolean;
};

// Multi-select variant of `facet`. URL is a comma-separated list of
// option values for the single `param` key (e.g. `?rating=5,4,unrated`).
// Each option toggles independently; absent param = no filter.
//
// `label` is the plain-text label (used for the Command search index and
// as fallback rendering). `displayLabel` is an optional React node that
// replaces the text rendering — lets pages style stars yellow, render
// icons, etc. The same `displayLabel` is also used in the active filter
// chip so the styling stays consistent.
type MultiFacetFilter = {
  type: "multifacet";
  param: string;
  label: string;
  options: {
    value: string;
    label: string;
    displayLabel?: React.ReactNode;
    count?: number;
  }[];
  searchable?: boolean;
  /** Show currently-selected options at the top of the list (frozen while the
   *  dropdown is open) so they're easy to find and unselect. For long lists. */
  sortSelectedFirst?: boolean;
  /**
   * Offer a A-Z ⇄ count switch inside the dropdown.
   *
   * For facets where both orders answer a real question: alphabetical to find
   * the one you have in mind, by count to see where the weight sits. The
   * options arrive in alphabetical order; the switch re-sorts them in the
   * client and is not part of the URL — it is a way of looking, not a filter.
   */
  sortable?: boolean;
};

// Visual multi-select shown inline: each option a tile + label + count, toggled
// independently (URL like multifacet: `?tone=mono,mixed`). For a short list
// whose options are best told apart by eye — the tone filter (ADR-0041).
type SwatchFilter = {
  type: "swatches";
  param: string;
  label: string;
  options: { value: string; label: string; swatch: React.ReactNode; count?: number }[];
};

type ToggleFilter = {
  type: "toggle";
  param: string;
  label: string;
};

type DateRangeFilter = {
  type: "daterange";
  paramFrom: string;
  paramTo: string;
  label: string;
  /** Allow partial entry (yyyy / yyyy-mm); the page expands to a full bound. */
  allowPartial?: boolean;
};

type TypeaheadFilter = {
  type: "typeahead";
  param: string;
  label: string;
  apiPath: string;
  displayParam?: string;
  /** Render as an always-visible inline input (beside the search field) instead
   *  of a button that opens a popover. */
  inline?: boolean;
};

// ADR-0033 tag filter: the URL holds the tag query text (`tags=location:beach,pool -setting:studio`).
type TagsFilter = {
  type: "tags";
  param: string;
  entityType: TaggableEntity;
  facets: TagFacetGroup[];
  /** "people", "sets"… — for the counts' tooltip */
  countNoun: string;
  /** Unparseable or unknown terms in the current query, shown as warnings */
  problems?: string[];
};

type FilterGroup = PillFilter | FacetFilter | MultiFacetFilter | SwatchFilter | ToggleFilter | DateRangeFilter | TypeaheadFilter | TagsFilter;

type GroupByOption = {
  value: string;
  label: string;
};

type BrowserToolbarConfig = {
  basePath: string;
  searchPlaceholder: string;
  /** The search syntax's fields (2026-12-10): with them the box shows its "?" and how it read the query */
  searchFields?: SearchField[];
  sortOptions: SortOption[];
  defaultSort: string;
  filterGroups: FilterGroup[];
  /** Secondary/maintenance filters, revealed behind an "Advanced" expander. */
  advancedFilterGroups?: FilterGroup[];
  resultCount: number;
  totalCount: number;
  /** sessionStorage key for the browse context — used to clear it on filter reset */
  browseContextKey?: string;
  /** When provided, renders a "Group by" dropdown next to the sort control. */
  groupByOptions?: GroupByOption[];
  defaultGroupBy?: string;
};

export type {
  BrowserToolbarConfig,
  FilterGroup,
  PillFilter,
  FacetFilter,
  MultiFacetFilter,
  ToggleFilter,
  DateRangeFilter,
  TypeaheadFilter,
  TagsFilter,
  SortOption,
  GroupByOption,
};

// ─── Component ────────────────────────────────────────────────────────────────

type BrowserToolbarProps = {
  config: BrowserToolbarConfig;
  children?: React.ReactNode;
};

export function BrowserToolbar({ config, children }: BrowserToolbarProps) {
  const {
    basePath,
    searchPlaceholder,
    searchFields,
    sortOptions,
    defaultSort,
    filterGroups,
    browseContextKey,
  } = config;
  const advancedFilterGroups = config.advancedFilterGroups ?? [];

  const router = useRouter();
  const searchParams = useSearchParams();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  // Publish the toolbar's measured height to a CSS var so nested sticky
  // headers (group headers, year headers) can offset beneath the now-sticky
  // toolbar. Height varies as filters wrap / the active-filter banner shows.
  useEffect(() => {
    const el = toolbarRef.current;
    if (!el) return;
    const root = document.documentElement;
    const setVar = () => root.style.setProperty("--toolbar-h", `${el.offsetHeight}px`);
    setVar();
    const ro = new ResizeObserver(setVar);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.setProperty("--toolbar-h", "0px");
    };
  }, []);

  // Search state
  const [searchValue, setSearchValue] = useState(
    searchParams.get("q") ?? "",
  );
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipSearchSyncRef = useRef(false);

  // The address can change the search from outside — Undo, Back, a pivot. The
  // field follows it then; otherwise the debounced sync below would see "field
  // empty, URL has q", delete q again, and — firing late with the old params —
  // write the old filters back over a reset (2026-10-21). Adjusted during
  // render, so the field never shows a stale term; a typed trailing space, which
  // the URL drops, is not a change.
  const urlQ = searchParams.get("q") ?? "";
  const [seenUrlQ, setSeenUrlQ] = useState(urlQ);
  if (urlQ !== seenUrlQ) {
    setSeenUrlQ(urlQ);
    if (searchValue.trim() !== urlQ) setSearchValue(urlQ);
  }

  // Current sort
  const currentSort = searchParams.get("sort") ?? defaultSort;

  // Current groupBy
  const defaultGroupBy = config.defaultGroupBy ?? "none";
  const currentGroupBy = searchParams.get("groupBy") ?? defaultGroupBy;

  // Helper to update URL params
  const updateParams = useCallback(
    (updater: (params: URLSearchParams) => void) => {
      const params = new URLSearchParams(searchParams.toString());
      updater(params);
      // Reset loaded count when filters change
      params.delete("loaded");
      router.replace(`${basePath}?${params.toString()}`);
    },
    [searchParams, router, basePath],
  );

  // Sort stickiness: apply saved sort on mount if URL has no sort param
  useEffect(() => {
    const currentSortParam = searchParams.get("sort");
    if (!currentSortParam) {
      try {
        const saved = localStorage.getItem(`pulseboard-sort-${basePath}`);
        if (saved && sortOptions.some((o) => o.value === saved) && saved !== defaultSort) {
          const params = new URLSearchParams(searchParams.toString());
          params.set("sort", saved);
          params.delete("loaded");
          router.replace(`${basePath}?${params.toString()}`);
        }
      } catch {
        // localStorage unavailable (SSR or restricted context)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    // A reset just emptied the field and navigates on its own: writing the
    // (still old) params minus q would undo it before the new page arrives
    if (skipSearchSyncRef.current) {
      skipSearchSyncRef.current = false;
      return;
    }

    debounceRef.current = setTimeout(() => {
      const currentQ = searchParams.get("q") ?? "";
      const trimmed = searchValue.trim();
      if (trimmed === currentQ) return;
      updateParams((params) => {
        if (trimmed) {
          params.set("q", trimmed);
        } else {
          params.delete("q");
        }
      });
    }, 300);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [searchValue, searchParams, updateParams]);

  // Keyboard shortcuts: "/" to focus search, Escape to clear
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(
          (e.target as HTMLElement).tagName,
        ) &&
        !(e.target as HTMLElement).isContentEditable
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  function handleSearchClear() {
    setSearchValue("");
    updateParams((params) => params.delete("q"));
  }

  function handleSearchKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      handleSearchClear();
      searchInputRef.current?.blur();
    }
  }

  function handleGroupByChange(value: string) {
    updateParams((params) => {
      if (!value || value === defaultGroupBy) {
        params.delete("groupBy");
      } else {
        params.set("groupBy", value);
      }
    });
  }

  function handleSortChange(value: string) {
    try {
      localStorage.setItem(`pulseboard-sort-${basePath}`, value);
    } catch {
      // localStorage unavailable
    }
    updateParams((params) => {
      if (value === defaultSort) {
        params.delete("sort");
      } else {
        params.set("sort", value);
      }
    });
  }

  function handlePillSelect(param: string, value: string, defaultValue?: string) {
    const clearValue = defaultValue ?? "all";
    updateParams((params) => {
      if (value === clearValue) {
        params.delete(param);
      } else {
        params.set(param, value);
      }
    });
  }

  function handleFacetSelect(param: string, value: string) {
    updateParams((params) => {
      const current = params.get(param);
      if (current === value) {
        params.delete(param);
      } else {
        params.set(param, value);
      }
    });
  }

  function handleMultiFacetToggle(param: string, value: string) {
    updateParams((params) => {
      const current = params.get(param);
      const selected = current ? current.split(",").filter(Boolean) : [];
      const next = selected.includes(value)
        ? selected.filter((v) => v !== value)
        : [...selected, value];
      if (next.length === 0) {
        params.delete(param);
      } else {
        params.set(param, next.join(","));
      }
    });
  }

  function handleToggle(param: string) {
    updateParams((params) => {
      if (params.has(param)) {
        params.delete(param);
      } else {
        params.set(param, "true");
      }
    });
  }

  function handleDateRangeChange(paramFrom: string, paramTo: string, from: string, to: string) {
    updateParams((params) => {
      if (from) params.set(paramFrom, from); else params.delete(paramFrom);
      if (to) params.set(paramTo, to); else params.delete(paramTo);
    });
  }

  function handleTypeaheadSelect(param: string, displayParam: string | undefined, id: string, displayName: string) {
    updateParams((params) => {
      if (id) {
        params.set(param, id);
        if (displayParam) params.set(displayParam, displayName);
      } else {
        params.delete(param);
        if (displayParam) params.delete(displayParam);
      }
    });
  }

  // Collect active filter chips — each chip knows which params to remove.
  // `label` is ReactNode so multifacet chips can reuse the option's
  // displayLabel (e.g. yellow stars) and stay visually consistent with
  // the dropdown. `key` is a separate stable string for React.
  const activeChips: {
    key: string;
    label: React.ReactNode;
    params: string[];
    replacementValue?: string;
  }[] = [];
  for (const group of [...filterGroups, ...advancedFilterGroups]) {
    if (group.type === "pill" || group.type === "facet") {
      const paramValue = searchParams.get(group.param);
      const skipValue = group.type === "pill" ? (group.defaultValue ?? "all") : "all";
      if (!paramValue || paramValue === skipValue) continue;
      const opt = group.options.find((o) => o.value === paramValue);
      if (opt) {
        activeChips.push({
          key: `${group.param}:${opt.value}`,
          label: `${group.label}: ${opt.label}`,
          params: [group.param],
        });
      }
    } else if (group.type === "multifacet" || group.type === "swatches") {
      const paramValue = searchParams.get(group.param);
      if (!paramValue) continue;
      const selected = paramValue.split(",").filter(Boolean);
      for (const value of selected) {
        const opt = group.options.find((o) => o.value === value);
        if (!opt) continue;
        // Each selected value gets its own removable chip. Removing one
        // rewrites the param to the remaining comma-joined values (or
        // deletes the param entirely if it was the last one).
        const remaining = selected.filter((v) => v !== value);
        activeChips.push({
          key: `${group.param}:${opt.value}`,
          label: (
            <>
              {group.label}: {"swatch" in opt ? <span className="inline-flex items-center gap-1">{opt.swatch}{opt.label}</span> : (opt.displayLabel ?? opt.label)}
            </>
          ),
          params: [group.param],
          replacementValue: remaining.length > 0 ? `${group.param}=${remaining.join(",")}` : undefined,
        });
      }
    } else if (group.type === "toggle") {
      if (searchParams.get(group.param) === "true") {
        activeChips.push({ key: group.param, label: group.label, params: [group.param] });
      }
    } else if (group.type === "daterange") {
      const from = searchParams.get(group.paramFrom);
      const to = searchParams.get(group.paramTo);
      if (from || to) {
        // One year, month or day (a card pivot sets from = to) reads as itself
        const range = from && to ? (from === to ? from : `${from} – ${to}`) : from ? `from ${from}` : `to ${to}`;
        activeChips.push({
          key: `${group.paramFrom}:${group.paramTo}`,
          label: `${group.label}: ${range}`,
          params: [group.paramFrom, group.paramTo],
        });
      }
    } else if (group.type === "typeahead") {
      // Inline typeaheads show the current selection in their own field, so no
      // separate active chip is needed.
      const paramValue = group.inline ? null : searchParams.get(group.param);
      if (paramValue) {
        const displayValue = group.displayParam
          ? (searchParams.get(group.displayParam) ?? paramValue)
          : paramValue;
        activeChips.push({
          key: group.param,
          label: `${group.label}: ${displayValue}`,
          params: [group.param, ...(group.displayParam ? [group.displayParam] : [])],
        });
      }
    }
  }

  const tagGroups = [...filterGroups, ...advancedFilterGroups].filter((g): g is TagsFilter => g.type === "tags");
  const activeTagGroups = tagGroups.filter((g) => !!searchParams.get(g.param));

  const hasActiveFilters =
    activeChips.length > 0 ||
    activeTagGroups.length > 0 ||
    currentSort !== defaultSort ||
    currentGroupBy !== defaultGroupBy ||
    searchParams.has("q");

  function setTagText(param: string, text: string) {
    updateParams((p) => {
      if (text) p.set(param, text);
      else p.delete(param);
    });
  }

  // Panel and chips edit the parsed query; the box writes the text as typed
  function setTagQuery(param: string, q: TagQuery) {
    setTagText(param, serializeTagQuery(q));
  }

  function handleClearAll() {
    skipSearchSyncRef.current = searchValue !== "";
    setSearchValue("");
    clearBrowseContext(browseContextKey);
    router.replace(basePath);
  }

  // Esc, last in line (2026-10-20): once nothing else takes it — no dialog,
  // lightbox, menu or popover open, no selection bar, no field focused — it
  // clears the filters. As a history step, so Back brings them back, and the
  // toast offers Undo.
  const escResetRef = useRef<() => void>(() => {});
  useEffect(() => {
    escResetRef.current = () => {
      if (!hasActiveFilters) return;
      const before = `${basePath}?${searchParams.toString()}`;
      skipSearchSyncRef.current = searchValue !== "";
      setSearchValue("");
      clearBrowseContext(browseContextKey);
      router.push(basePath);
      // Shown at once, while the unfiltered page may still be rendering — long
      // enough that Undo outlives a slow navigation (default 4 s did not)
      toast("Filters cleared", {
        duration: 10_000,
        action: { label: "Undo", onClick: () => router.push(before) },
      });
    };
  });
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const target = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable) return;
      // Something else is open and Esc is its to close (it may still be in the DOM this tick)
      if (
        document.querySelector(
          '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-radix-popper-content-wrapper], [data-tag-selection-active]',
        )
      ) {
        return;
      }
      escResetRef.current();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  function handleRemoveChip(params: string[], replacementValue?: string) {
    updateParams((p) => {
      for (const param of params) p.delete(param);
      if (replacementValue) {
        // Multi-facet chip removal: param has other selected values that
        // should survive. replacementValue is the `param=v1,v2` form.
        const [k, v] = replacementValue.split("=");
        if (k && v) p.set(k, v);
      }
    });
  }

  const currentSortLabel =
    sortOptions.find((o) => o.value === currentSort)?.label ?? "Sort";

  // Count active advanced filters (for the "Advanced" expander badge).
  const advancedActiveCount = advancedFilterGroups.reduce((n, g) => {
    if (g.type === "daterange") return n + (searchParams.get(g.paramFrom) || searchParams.get(g.paramTo) ? 1 : 0);
    if (g.type === "toggle") return n + (searchParams.get(g.param) === "true" ? 1 : 0);
    if (g.type === "multifacet" || g.type === "swatches") return n + (searchParams.get(g.param) ? 1 : 0);
    if (g.type === "pill") {
      const v = searchParams.get(g.param);
      return n + (v && v !== (g.defaultValue ?? "all") ? 1 : 0);
    }
    return n + (searchParams.get(g.param) ? 1 : 0);
  }, 0);

  const renderGroup = (group: FilterGroup): React.ReactNode => {
    if (group.type === "pill") {
      const current = searchParams.get(group.param) ?? group.defaultValue ?? "all";
      return (
        <div key={group.param} className="flex flex-wrap gap-1.5" role="group" aria-label={`Filter by ${group.label}`}>
          {group.options.map((option) => {
            const isActive = current === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handlePillSelect(group.param, option.value, group.defaultValue)}
                aria-pressed={isActive}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-all duration-150",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  isActive
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "border-white/20 bg-card/50 text-muted-foreground hover:border-white/30 hover:bg-card/80 hover:text-foreground",
                )}
              >
                {option.label}
                {option.count !== undefined && !isActive && (
                  <span className="ml-1 opacity-60">{option.count}</span>
                )}
              </button>
            );
          })}
        </div>
      );
    }

    if (group.type === "swatches") {
      const current = searchParams.get(group.param);
      const selected = current ? current.split(",").filter(Boolean) : [];
      return (
        <div
          key={group.param}
          role="group"
          aria-label={`Filter by ${group.label}`}
          data-testid={`swatch-filter-${group.param}`}
          className="inline-flex items-center gap-0.5 rounded-full border border-white/20 bg-card/50 p-0.5"
        >
          {group.options.map((option) => {
            const isActive = selected.includes(option.value);
            const empty = option.count === 0 && !isActive;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handleMultiFacetToggle(group.param, option.value)}
                aria-pressed={isActive}
                disabled={empty}
                title={empty ? `No ${option.label} sets here` : undefined}
                data-value={option.value}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-all duration-150",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  "disabled:cursor-not-allowed disabled:opacity-40",
                  isActive
                    ? "bg-primary/15 text-foreground ring-1 ring-primary/60 shadow-sm"
                    : "text-muted-foreground hover:bg-card/80 hover:text-foreground",
                )}
              >
                {option.swatch}
                <span>{option.label}</span>
                {option.count !== undefined && (
                  <span className="tabular-nums opacity-60">{option.count}</span>
                )}
              </button>
            );
          })}
        </div>
      );
    }

    if (group.type === "facet") {
      const current = searchParams.get(group.param);
      return (
        <FacetDropdown
          key={group.param}
          filter={group}
          currentValue={current ?? undefined}
          onChange={(v) => handleFacetSelect(group.param, v)}
        />
      );
    }

    if (group.type === "multifacet") {
      const current = searchParams.get(group.param);
      const selected = current ? current.split(",").filter(Boolean) : [];
      return (
        <MultiFacetDropdown
          key={group.param}
          filter={group}
          selected={selected}
          onToggle={(v) => handleMultiFacetToggle(group.param, v)}
        />
      );
    }

    if (group.type === "toggle") {
      const isActive = searchParams.get(group.param) === "true";
      return (
        <button
          key={group.param}
          type="button"
          onClick={() => handleToggle(group.param)}
          aria-pressed={isActive}
          className={cn(
            "rounded-full border px-3 py-1 text-xs font-medium transition-all duration-150",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
            isActive
              ? "border-primary bg-primary text-primary-foreground shadow-sm"
              : "border-white/20 bg-card/50 text-muted-foreground hover:border-white/30 hover:bg-card/80 hover:text-foreground",
          )}
        >
          {group.label}
        </button>
      );
    }

    if (group.type === "daterange") {
      const fromVal = searchParams.get(group.paramFrom) ?? "";
      const toVal = searchParams.get(group.paramTo) ?? "";
      const isActive = !!(fromVal || toVal);
      return (
        <DateRangeDropdown
          key={`${group.paramFrom}-${group.paramTo}`}
          label={group.label}
          fromValue={fromVal}
          toValue={toVal}
          isActive={isActive}
          allowPartial={group.allowPartial}
          onChange={(from, to) => handleDateRangeChange(group.paramFrom, group.paramTo, from, to)}
        />
      );
    }

    if (group.type === "tags") {
      const text = searchParams.get(group.param) ?? "";
      return (
        <div key={group.param} className="flex min-w-0 flex-1 basis-full items-center gap-2 sm:basis-auto">
          <TagFilterButton
            facets={group.facets}
            query={parseTagQuery(text).query}
            onChange={(q) => setTagQuery(group.param, q)}
            countNoun={group.countNoun}
          />
          <TagQueryBox
            value={text}
            onSubmit={(next) => setTagText(group.param, next)}
            facets={group.facets}
            entityType={group.entityType}
          />
        </div>
      );
    }

    if (group.type === "typeahead") {
      const currentId = searchParams.get(group.param);
      const currentDisplay = group.displayParam
        ? (searchParams.get(group.displayParam) ?? undefined)
        : undefined;
      return (
        <TypeaheadDropdown
          key={group.param}
          label={group.label}
          apiPath={group.apiPath}
          currentId={currentId ?? undefined}
          currentDisplay={currentDisplay}
          onSelect={(id, name) => handleTypeaheadSelect(group.param, group.displayParam, id, name)}
          onClear={() => handleTypeaheadSelect(group.param, group.displayParam, "", "")}
        />
      );
    }

    return null;
  };

  return (
    <div
      ref={toolbarRef}
      className="sticky top-0 z-30 -mx-4 space-y-3 border-b border-white/10 bg-background/80 px-4 py-3 backdrop-blur-md md:-mx-8 md:px-8"
    >
      {/* Main toolbar row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
        {/* Search */}
        <div className="relative w-full sm:max-w-xs">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            ref={searchInputRef}
            type="search"
            placeholder={searchPlaceholder}
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            className={cn("pl-9 pr-16", searchValue && "pr-20", searchFields && "pr-24")}
            aria-label={searchPlaceholder}
          />
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {searchValue && (
              <button
                type="button"
                onClick={handleSearchClear}
                aria-label="Clear search"
                className="rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X size={14} />
              </button>
            )}
            {!searchValue && (
              <kbd className="pointer-events-none hidden rounded border border-white/15 bg-muted/50 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline-block">
                /
              </kbd>
            )}
            {searchFields && <SearchSyntaxHelp fields={searchFields} />}
          </div>
          {searchFields && <SearchSyntaxChips query={searchValue} fields={searchFields} className="absolute left-0 top-full z-20 mt-0.5 rounded-md bg-background/95 p-0.5 shadow-sm" />}
        </div>

        {/* Inline typeaheads (e.g. Person) — always visible beside the search */}
        {filterGroups.map((group) => {
          if (group.type !== "typeahead" || !group.inline) return null;
          const currentId = searchParams.get(group.param);
          const currentDisplay = group.displayParam
            ? (searchParams.get(group.displayParam) ?? undefined)
            : undefined;
          return (
            <InlineTypeahead
              key={group.param}
              label={group.label}
              apiPath={group.apiPath}
              currentId={currentId ?? undefined}
              currentDisplay={currentDisplay}
              onSelect={(id, name) => handleTypeaheadSelect(group.param, group.displayParam, id, name)}
              onClear={() => handleTypeaheadSelect(group.param, group.displayParam, "", "")}
            />
          );
        })}

        {/* Sort dropdown */}
        <SortDropdown
          options={sortOptions}
          currentValue={currentSort}
          currentLabel={currentSortLabel}
          onChange={handleSortChange}
        />

        {/* Group by dropdown (optional) */}
        {config.groupByOptions && config.groupByOptions.length > 0 && (
          <GroupByDropdown
            options={config.groupByOptions}
            currentValue={currentGroupBy}
            onChange={handleGroupByChange}
          />
        )}

        {/* Filter groups (inline typeaheads are rendered beside the search above) */}
        {filterGroups.map((group) =>
          group.type === "typeahead" && group.inline ? null : renderGroup(group),
        )}

        {/* Advanced (maintenance) filters — revealed behind an expander */}
        {advancedFilterGroups.length > 0 && (
          <button
            type="button"
            onClick={() => setAdvancedOpen((o) => !o)}
            aria-expanded={advancedOpen}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-all duration-150",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              advancedActiveCount > 0
                ? "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20"
                : "border-white/20 bg-card/50 text-muted-foreground hover:border-white/30 hover:bg-card/80 hover:text-foreground",
            )}
          >
            Advanced
            {advancedActiveCount > 0 && (
              <span className="rounded-full bg-primary/20 px-1.5 text-[10px]">{advancedActiveCount}</span>
            )}
            <ChevronDown size={12} className={cn("transition-transform", advancedOpen && "rotate-180")} />
          </button>
        )}

        {/* Extra children (e.g., headshot slot selector) */}
        {children}
      </div>

      {/* Advanced filter row (collapsible) */}
      {advancedFilterGroups.length > 0 && advancedOpen && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-white/10 bg-card/30 px-3 py-2">
          {advancedFilterGroups.map(renderGroup)}
        </div>
      )}

      {/* Active filter banner */}
      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2">
          <span className="mr-1 text-xs font-medium text-amber-400/80">
            Filtered view
          </span>
          {currentSort !== defaultSort && (
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-muted/50 px-2.5 py-1 text-xs font-medium text-muted-foreground">
              <ArrowUpDown size={10} />
              {currentSortLabel}
            </span>
          )}
          {currentGroupBy !== defaultGroupBy && (
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-muted/50 px-2.5 py-1 text-xs font-medium text-muted-foreground">
              <Layers size={10} />
              {config.groupByOptions?.find((o) => o.value === currentGroupBy)?.label ?? currentGroupBy}
            </span>
          )}
          {activeTagGroups.map((g) => (
            <TagFilterChips
              key={g.param}
              entityType={g.entityType}
              facets={g.facets}
              query={parseTagQuery(searchParams.get(g.param) ?? "").query}
              onChange={(q) => setTagQuery(g.param, q)}
              problems={g.problems}
            />
          ))}
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => handleRemoveChip(chip.params, chip.replacementValue)}
              className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {chip.label}
              <X size={10} />
            </button>
          ))}
          <div className="ml-auto">
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-400 transition-colors hover:bg-amber-500/20 hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
            >
              <FilterX size={12} />
              Clear all
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SortDropdown({
  options,
  currentValue,
  currentLabel,
  onChange,
}: {
  options: SortOption[];
  currentValue: string;
  currentLabel: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 border-white/20 bg-card/50 text-xs text-muted-foreground hover:border-white/30 hover:bg-card/80 hover:text-foreground"
        >
          <ArrowUpDown size={12} />
          {currentLabel}
          <ChevronDown size={12} />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[200px] p-0" align="start">
        <Command>
          <CommandList>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.value}
                  onSelect={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                >
                  <Check
                    size={14}
                    className={cn(
                      "mr-2",
                      currentValue === option.value
                        ? "opacity-100"
                        : "opacity-0",
                    )}
                  />
                  {option.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

// Multi-select counterpart of FacetDropdown. Popover stays open across
// clicks; each item toggles inclusion in the comma-separated URL value.
// Trigger displays "{Label}: N" when one or more options are picked.
//
// Exported so in-page filter bars (e.g. the Career tab) can compose
// multifacet dropdowns without using the full BrowserToolbar shell.
export function MultiFacetDropdown({
  filter,
  selected,
  onToggle,
}: {
  filter: MultiFacetFilter;
  selected: string[];
  onToggle: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  // Selection snapshot taken when the dropdown opens, so selected-first ordering
  // stays stable while the user toggles (items don't jump under the cursor).
  const [pinned, setPinned] = useState<string[]>(selected);
  const [byCount, setByCount] = useState(false);
  const activeCount = selected.length;

  const sorted = byCount
    ? [...filter.options].sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || a.label.localeCompare(b.label))
    : filter.options;
  const orderedOptions = filter.sortSelectedFirst
    ? [...sorted].sort(
        (a, b) => Number(pinned.includes(b.value)) - Number(pinned.includes(a.value)),
      )
    : sorted;

  return (
    <Popover open={open} onOpenChange={(o) => { if (o) setPinned(selected); setOpen(o); }}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "h-8 gap-1.5 text-xs",
            activeCount > 0
              ? "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20"
              : "border-white/20 bg-card/50 text-muted-foreground hover:border-white/30 hover:bg-card/80 hover:text-foreground",
          )}
        >
          {activeCount > 0 ? `${filter.label}: ${activeCount}` : filter.label}
          <ChevronDown size={12} />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[220px] p-0" align="start">
        <Command>
          {filter.searchable !== false && filter.options.length > 6 && (
            <CommandInput placeholder={`Search ${filter.label.toLowerCase()}...`} />
          )}
          {filter.sortable && (
            <div className="flex items-center justify-end gap-1 border-b border-border/50 px-2 py-1">
              <button
                type="button"
                onClick={() => setByCount((v) => !v)}
                className="rounded px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                title={byCount ? 'Sorted by count — switch to A–Z' : 'Sorted A–Z — switch to count'}
              >
                {byCount ? 'by count ↓' : 'A–Z'}
              </button>
            </div>
          )}
          <CommandList>
            <CommandEmpty>No results.</CommandEmpty>
            <CommandGroup>
              {orderedOptions.map((option) => {
                const isSelected = selected.includes(option.value);
                return (
                  <CommandItem
                    key={option.value}
                    value={option.label}
                    onSelect={() => {
                      onToggle(option.value);
                      // Deliberately leave popover open so multiple
                      // selections can be made in one gesture.
                    }}
                  >
                    <Check
                      size={14}
                      className={cn(
                        "mr-2 shrink-0",
                        isSelected ? "opacity-100" : "opacity-0",
                      )}
                    />
                    <span className="flex-1">
                      {option.displayLabel ?? option.label}
                    </span>
                    {option.count !== undefined && (
                      <span className="ml-2 text-[11px] text-muted-foreground tabular-nums">
                        {option.count}
                      </span>
                    )}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function FacetDropdown({
  filter,
  currentValue,
  onChange,
}: {
  filter: FacetFilter;
  currentValue?: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selectedLabel = filter.options.find(
    (o) => o.value === currentValue,
  )?.label;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "h-8 gap-1.5 text-xs",
            currentValue
              ? "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20"
              : "border-white/20 bg-card/50 text-muted-foreground hover:border-white/30 hover:bg-card/80 hover:text-foreground",
          )}
        >
          {selectedLabel ?? filter.label}
          <ChevronDown size={12} />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[220px] p-0" align="start">
        <Command>
          {filter.searchable !== false && filter.options.length > 6 && (
            <CommandInput placeholder={`Search ${filter.label.toLowerCase()}...`} />
          )}
          <CommandList>
            <CommandEmpty>No results.</CommandEmpty>
            <CommandGroup>
              {filter.options.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.label}
                  onSelect={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                >
                  <Check
                    size={14}
                    className={cn(
                      "mr-2 shrink-0",
                      currentValue === option.value
                        ? "opacity-100"
                        : "opacity-0",
                    )}
                  />
                  <span className="flex-1">{option.label}</span>
                  {option.count !== undefined && (
                    <span className="ml-2 text-[11px] text-muted-foreground tabular-nums">
                      {option.count}
                    </span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function DateRangeDropdown({
  label,
  fromValue,
  toValue,
  isActive,
  allowPartial,
  onChange,
}: {
  label: string;
  fromValue: string;
  toValue: string;
  isActive: boolean;
  allowPartial?: boolean;
  onChange: (from: string, to: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [localFrom, setLocalFrom] = useState(fromValue);
  const [localTo, setLocalTo] = useState(toValue);

  // Sync local state when external values change (e.g. chip removal)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocalFrom(fromValue);
    setLocalTo(toValue);
  }, [fromValue, toValue]);

  function commit(from: string, to: string) {
    onChange(from, to);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "h-8 gap-1.5 text-xs",
            isActive
              ? "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20"
              : "border-white/20 bg-card/50 text-muted-foreground hover:border-white/30 hover:bg-card/80 hover:text-foreground",
          )}
        >
          <Calendar size={12} />
          {label}
          <ChevronDown size={12} />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[260px] p-3" align="start">
        <div className="space-y-3">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-[10px] text-muted-foreground">From</label>
              <input
                type="text"
                inputMode="numeric"
                placeholder={allowPartial ? "yyyy" : "yyyy-mm-dd"}
                value={localFrom}
                onChange={(e) => setLocalFrom(e.target.value)}
                onBlur={() => commit(localFrom.trim(), localTo.trim())}
                className="w-full rounded-md border border-input bg-background px-2 py-1 text-xs ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-muted-foreground">To</label>
              <input
                type="text"
                inputMode="numeric"
                placeholder={allowPartial ? "yyyy" : "yyyy-mm-dd"}
                value={localTo}
                onChange={(e) => setLocalTo(e.target.value)}
                onBlur={() => commit(localFrom.trim(), localTo.trim())}
                className="w-full rounded-md border border-input bg-background px-2 py-1 text-xs ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </div>
          {isActive && (
            <button
              type="button"
              onClick={() => { setLocalFrom(""); setLocalTo(""); commit("", ""); setOpen(false); }}
              className="w-full rounded-md border border-white/15 bg-muted/50 px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
            >
              Clear range
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function GroupByDropdown({
  options,
  currentValue,
  onChange,
}: {
  options: GroupByOption[];
  currentValue: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const activeOption = options.find((o) => o.value === currentValue);
  const isGrouped = currentValue !== "none" && !!currentValue;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "h-8 gap-1.5 text-xs",
            isGrouped
              ? "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20"
              : "border-white/20 bg-card/50 text-muted-foreground hover:border-white/30 hover:bg-card/80 hover:text-foreground",
          )}
        >
          <Layers size={12} />
          {isGrouped ? activeOption?.label : "Group by"}
          <ChevronDown size={12} />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[200px] p-0" align="start">
        <Command>
          <CommandList>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.value}
                  onSelect={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                >
                  <Check
                    size={14}
                    className={cn(
                      "mr-2",
                      currentValue === option.value ? "opacity-100" : "opacity-0",
                    )}
                  />
                  {option.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

type TypeaheadResult = { id: string; displayName: string; icgId?: string; matchedAlias?: string | null };

function TypeaheadDropdown({
  label,
  apiPath,
  currentId,
  currentDisplay,
  onSelect,
  onClear,
}: {
  label: string;
  apiPath: string;
  currentId?: string;
  currentDisplay?: string;
  onSelect: (id: string, name: string) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TypeaheadResult[]>([]);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!open) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim()) {
      setResults([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`${apiPath}?q=${encodeURIComponent(query.trim())}`);
        const data = await res.json();
        setResults(Array.isArray(data) ? data : []);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query, apiPath, open]);

  const isActive = !!currentId;

  return (
    <Popover
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) { setQuery(""); setResults([]); }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "h-8 gap-1.5 text-xs",
            isActive
              ? "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20"
              : "border-white/20 bg-card/50 text-muted-foreground hover:border-white/30 hover:bg-card/80 hover:text-foreground",
          )}
        >
          <User size={12} />
          {isActive && currentDisplay ? currentDisplay : label}
          {isActive ? (
            <span
              role="button"
              aria-label={`Clear ${label} filter`}
              onClick={(e) => { e.stopPropagation(); onClear(); }}
              className="ml-0.5 rounded p-0.5 hover:text-foreground"
            >
              <X size={10} />
            </span>
          ) : (
            <ChevronDown size={12} />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[260px] p-0" align="start">
        <div className="p-2 border-b">
          <div className="relative">
            <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${label.toLowerCase()}...`}
              className="w-full rounded-md border border-input bg-background py-1.5 pl-7 pr-2 text-xs ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>
        <div className="max-h-[200px] overflow-y-auto">
          {loading && (
            <p className="px-3 py-2 text-xs text-muted-foreground">Searching…</p>
          )}
          {!loading && query && results.length === 0 && (
            <p className="px-3 py-2 text-xs text-muted-foreground">No results.</p>
          )}
          {!loading && !query && (
            <p className="px-3 py-2 text-xs text-muted-foreground">Type to search…</p>
          )}
          {results.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => { onSelect(r.id, r.displayName); setOpen(false); }}
              className={cn(
                "flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-muted/50",
                currentId === r.id && "bg-primary/10 text-primary",
              )}
            >
              <Check
                size={12}
                className={cn("shrink-0", currentId === r.id ? "opacity-100" : "opacity-0")}
              />
              <span className="flex-1 truncate min-w-0">
                {r.displayName}
                {r.matchedAlias && (
                  <span className="font-normal text-muted-foreground"> (a.k.a. {r.matchedAlias})</span>
                )}
              </span>
              {r.icgId && (
                <span className="shrink-0 text-[10px] text-muted-foreground">{r.icgId}</span>
              )}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// Always-visible variant of TypeaheadDropdown: an inline input (beside the main
// search) with a results dropdown while typing. When a value is selected the
// input shows it read-only with a clear button (mirrors the staging-sets bar).
function InlineTypeahead({
  label,
  apiPath,
  currentId,
  currentDisplay,
  onSelect,
  onClear,
}: {
  label: string;
  apiPath: string;
  currentId?: string;
  currentDisplay?: string;
  onSelect: (id: string, name: string) => void;
  onClear: () => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TypeaheadResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const selected = !!currentId;

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (selected || !query.trim()) { setResults([]); return; }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`${apiPath}?q=${encodeURIComponent(query.trim())}`);
        const data = await res.json();
        setResults(Array.isArray(data) ? data : []);
        setOpen(true);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query, apiPath, selected]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  return (
    <div ref={containerRef} className="relative w-full sm:w-56">
      <User size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
      <input
        type="text"
        placeholder={`Filter by ${label.toLowerCase()}…`}
        value={selected ? (currentDisplay ?? "") : query}
        readOnly={selected}
        onChange={(e) => { if (!selected) setQuery(e.target.value); }}
        onFocus={() => { if (!selected && results.length > 0) setOpen(true); }}
        className={cn(
          "h-8 w-full rounded-md border pl-8 pr-8 text-xs ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          selected
            ? "border-primary/30 bg-primary/10 text-primary"
            : "border-white/20 bg-card/50 text-foreground",
        )}
        aria-label={`Filter by ${label.toLowerCase()}`}
      />
      {(selected || query) && (
        <button
          type="button"
          aria-label={`Clear ${label} filter`}
          onClick={() => { if (selected) onClear(); setQuery(""); setResults([]); setOpen(false); }}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground"
        >
          <X size={12} />
        </button>
      )}
      {open && !selected && (query.trim() || loading) && (
        <div className="absolute left-0 top-full z-40 mt-1 max-h-[220px] w-[260px] overflow-y-auto rounded-md border border-white/15 bg-card p-1 shadow-xl">
          {loading && <p className="px-3 py-2 text-xs text-muted-foreground">Searching…</p>}
          {!loading && results.length === 0 && (
            <p className="px-3 py-2 text-xs text-muted-foreground">No results.</p>
          )}
          {results.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => { onSelect(r.id, r.displayName); setQuery(""); setResults([]); setOpen(false); }}
              className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-xs transition-colors hover:bg-muted/50"
            >
              <span className="min-w-0 flex-1 truncate">
                {r.displayName}
                {r.matchedAlias && (
                  <span className="font-normal text-muted-foreground"> (a.k.a. {r.matchedAlias})</span>
                )}
              </span>
              {r.icgId && <span className="shrink-0 text-[10px] text-muted-foreground">{r.icgId}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
