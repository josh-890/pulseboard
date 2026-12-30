// Mirrors the Shopping List (2026-12-30): title + summary, channel chips, channel groups of set rows
export default function ShoppingListLoading() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-col gap-2">
        <div className="h-8 w-52 animate-pulse rounded-lg bg-muted/60" />
        <div className="h-4 w-72 animate-pulse rounded bg-muted/40" />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: 9 }).map((_, i) => (
          <div key={i} className="h-6 w-20 animate-pulse rounded-full bg-muted/50" />
        ))}
      </div>
      {[3, 2].map((rows, g) => (
        <div key={g} className="rounded-2xl border border-slate-200 p-3 dark:border-border/40">
          <div className="mb-3 flex items-center gap-2">
            <div className="h-6 w-6 animate-pulse rounded bg-muted/60" />
            <div className="h-5 w-32 animate-pulse rounded bg-muted/60" />
          </div>
          <div className="flex flex-col gap-2">
            {Array.from({ length: rows }).map((_, i) => (
              <div key={i} className="flex gap-3 rounded-xl border border-slate-200 p-2 dark:border-border/40">
                <div className="h-[80px] w-[56px] animate-pulse rounded-lg bg-muted/50" />
                <div className="flex flex-1 flex-col gap-2 py-1">
                  <div className="h-3 w-24 animate-pulse rounded bg-muted/50" />
                  <div className="h-4 w-3/4 animate-pulse rounded bg-muted/50" />
                  <div className="h-8 w-1/2 animate-pulse rounded bg-muted/40" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
