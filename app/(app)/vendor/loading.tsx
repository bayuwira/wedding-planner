import { Shimmer, SkeletonFilterBar, SkeletonHeader } from "@/components/Skeleton";

export default function VendorLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Memuat direktori vendor">
      <SkeletonHeader buttons={1} />
      <SkeletonFilterBar pills={1} withSearch />
      <Shimmer className="h-3.5 w-32 rounded" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="space-y-2">
              <Shimmer className="h-3 w-20 rounded" />
              <Shimmer className="h-4 w-40 rounded" />
              <Shimmer className="h-3 w-52 max-w-full rounded" />
            </div>
            <div className="mt-4 flex justify-between border-t border-[var(--border)] pt-3">
              <div className="flex gap-1.5">
                <Shimmer className="h-7 w-20 rounded-lg" />
                <Shimmer className="h-7 w-20 rounded-lg" />
              </div>
              <Shimmer className="h-7 w-16 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
