import { Skeleton } from '@/components/ui/skeleton';

interface LeadSkeletonProps {
  count?: number;
}

export function LeadSkeleton({ count = 3 }: LeadSkeletonProps) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }, (_, idx) => (
        <div
          key={idx}
          className="w-full max-w-[480px] space-y-3 rounded-[8px] border border-edge-subtle bg-surface p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-8 w-28" />
            <div className="flex gap-1.5">
              <Skeleton className="h-7 w-20 rounded-full" />
              <Skeleton className="h-7 w-16 rounded-full" />
            </div>
          </div>

          <Skeleton className="h-7 w-44" />
          <Skeleton className="h-5 w-4/5" />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>

          <Skeleton className="h-2 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      ))}
    </div>
  );
}
