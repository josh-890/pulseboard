import { Skeleton } from "@/components/ui/skeleton";

const WIDTHS = [
  "w-28",
  "w-40",
  "w-32",
  "w-24",
  "w-36",
  "w-28",
  "w-44",
  "w-32",
  "w-24",
  "w-36",
];

export default function IntensityAtlasActLoading() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="mb-2 h-4 w-16" />
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-xl" />
          <div>
            <Skeleton className="h-7 w-48" />
            <Skeleton className="mt-1 h-4 w-64" />
          </div>
        </div>
      </div>
      <div className="flex gap-3">
        <Skeleton className="h-8 w-44 rounded-lg" />
        <Skeleton className="h-8 w-full max-w-xs rounded-lg" />
      </div>
      {[0, 1].map((b) => (
        <div key={b} className="space-y-2">
          <Skeleton className="h-5 w-56" />
          <div className="flex flex-wrap gap-1">
            {WIDTHS.map((w, i) => (
              <Skeleton
                key={i}
                className={`h-[110px] grow sm:h-[160px] ${w}`}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
