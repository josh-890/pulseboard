import { Skeleton } from "@/components/ui/skeleton";

export default function IntensityLevelWallLoading() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="mb-2 h-4 w-16" />
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-xl" />
          <div>
            <Skeleton className="h-7 w-36" />
            <Skeleton className="mt-1 h-4 w-96 max-w-full" />
          </div>
        </div>
      </div>
      <div className="flex gap-3">
        <Skeleton className="h-8 w-40 rounded-lg" />
        <Skeleton className="h-8 w-36 rounded-lg" />
      </div>
      <div className="space-y-3 rounded-2xl border border-white/20 p-3">
        {Array.from({ length: 6 }, (_, r) => (
          <div key={r} className="flex gap-3">
            <Skeleton className="h-6 w-10 rounded-full" />
            {Array.from({ length: 4 }, (_, c) => (
              <Skeleton key={c} className="h-28 w-40 rounded-lg" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
