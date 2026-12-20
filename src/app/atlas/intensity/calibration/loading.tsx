import { Skeleton } from "@/components/ui/skeleton";

export default function ScaleCalibrationLoading() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="mb-2 h-4 w-16" />
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-xl" />
          <div>
            <Skeleton className="h-7 w-48" />
            <Skeleton className="mt-1 h-4 w-96 max-w-full" />
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-12 w-44 rounded-lg" />)}
      </div>
      <Skeleton className="h-5 w-80 max-w-full" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: 7 }, (_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
      </div>
      <Skeleton className="h-11 rounded-xl" />
    </div>
  );
}
