import { Skeleton } from "@/components/ui/skeleton";

export default function IntensityCompareLoading() {
  return (
    <div className="flex h-[calc(100dvh-5.5rem)] flex-col gap-3 pt-3 md:h-[calc(100dvh-6rem)]">
      <div className="flex gap-2">
        <Skeleton className="h-8 w-16 rounded-lg" />
        <Skeleton className="h-8 w-24 rounded-lg" />
        <Skeleton className="h-8 w-40 rounded-lg" />
        <Skeleton className="h-8 w-24 rounded-lg" />
      </div>
      <div className="flex min-h-0 flex-1 gap-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-full flex-1 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
