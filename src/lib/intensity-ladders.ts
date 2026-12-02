// The palette for intensity ladders (2026-12-01): each key is a tint for a
// card (background, text, border) that reads in light and dark. Full class
// names, so Tailwind keeps them.

export const LADDER_COLORS = {
  orange: { label: "Orange", card: "bg-orange-100 text-orange-950 border-orange-300 dark:bg-orange-500/25 dark:text-orange-50 dark:border-orange-400/50", dot: "bg-orange-500", edge: "border-orange-500" },
  rose: { label: "Rose", card: "bg-rose-100 text-rose-950 border-rose-300 dark:bg-rose-500/25 dark:text-rose-50 dark:border-rose-400/50", dot: "bg-rose-500", edge: "border-rose-500" },
  blue: { label: "Blue", card: "bg-blue-100 text-blue-950 border-blue-300 dark:bg-blue-500/25 dark:text-blue-50 dark:border-blue-400/50", dot: "bg-blue-500", edge: "border-blue-500" },
  fuchsia: { label: "Fuchsia", card: "bg-fuchsia-100 text-fuchsia-950 border-fuchsia-300 dark:bg-fuchsia-500/25 dark:text-fuchsia-50 dark:border-fuchsia-400/50", dot: "bg-fuchsia-500", edge: "border-fuchsia-500" },
  teal: { label: "Teal", card: "bg-teal-100 text-teal-950 border-teal-300 dark:bg-teal-500/25 dark:text-teal-50 dark:border-teal-400/50", dot: "bg-teal-500", edge: "border-teal-500" },
  yellow: { label: "Olive", card: "bg-yellow-100 text-yellow-950 border-yellow-300 dark:bg-yellow-500/25 dark:text-yellow-50 dark:border-yellow-400/50", dot: "bg-yellow-600", edge: "border-yellow-600" },
  lime: { label: "Green", card: "bg-lime-100 text-lime-950 border-lime-300 dark:bg-lime-500/25 dark:text-lime-50 dark:border-lime-400/50", dot: "bg-lime-600", edge: "border-lime-600" },
  indigo: { label: "Indigo", card: "bg-indigo-100 text-indigo-950 border-indigo-300 dark:bg-indigo-500/25 dark:text-indigo-50 dark:border-indigo-400/50", dot: "bg-indigo-500", edge: "border-indigo-500" },
  amber: { label: "Amber", card: "bg-amber-100 text-amber-950 border-amber-300 dark:bg-amber-500/25 dark:text-amber-50 dark:border-amber-400/50", dot: "bg-amber-500", edge: "border-amber-500" },
  slate: { label: "Grey", card: "bg-slate-100 text-slate-950 border-slate-300 dark:bg-slate-400/25 dark:text-slate-50 dark:border-slate-300/50", dot: "bg-slate-500", edge: "border-slate-500" },
  red: { label: "Red", card: "bg-red-100 text-red-950 border-red-300 dark:bg-red-500/25 dark:text-red-50 dark:border-red-400/50", dot: "bg-red-600", edge: "border-red-600" },
  sky: { label: "Sky", card: "bg-sky-100 text-sky-950 border-sky-300 dark:bg-sky-500/25 dark:text-sky-50 dark:border-sky-400/50", dot: "bg-sky-500", edge: "border-sky-500" },
  emerald: { label: "Emerald", card: "bg-emerald-100 text-emerald-950 border-emerald-300 dark:bg-emerald-500/25 dark:text-emerald-50 dark:border-emerald-400/50", dot: "bg-emerald-500", edge: "border-emerald-500" },
  violet: { label: "Violet", card: "bg-violet-100 text-violet-950 border-violet-300 dark:bg-violet-500/25 dark:text-violet-50 dark:border-violet-400/50", dot: "bg-violet-500", edge: "border-violet-500" },
} as const;

export type LadderColor = keyof typeof LADDER_COLORS;

export const isLadderColor = (c: string): c is LadderColor => c in LADDER_COLORS;

/** A ladder's tint — an unknown key falls back to grey */
export const ladderColor = (c: string | null | undefined) => LADDER_COLORS[c && isLadderColor(c) ? c : "slate"];
