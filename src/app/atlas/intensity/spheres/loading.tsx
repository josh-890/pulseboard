import { Skeleton } from "@/components/ui/skeleton";

export default function SpheresMapLoading() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="mb-2 h-4 w-16" />
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-xl" />
          <div>
            <Skeleton className="h-7 w-40" />
            <Skeleton className="mt-1 h-4 w-96 max-w-full" />
          </div>
        </div>
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-7 w-48 rounded-lg" />
        <Skeleton className="h-7 w-16 rounded-lg" />
        <Skeleton className="h-7 w-20 rounded-lg" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-2 rounded-xl border border-white/20 p-3">
          {Array.from({ length: 12 }, (_, r) => (
            <div key={r} className="flex items-center gap-3">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-10 flex-1 rounded-md" />
            </div>
          ))}
        </div>
        <Skeleton className="h-48 rounded-xl" />
      </div>
    </div>
  );
}
