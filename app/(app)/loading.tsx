import { Shimmer, SkeletonKpis } from "@/components/Skeleton";

export default function DashboardLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Memuat dashboard">
      {/* Editorial hero strip */}
      <div className="flex flex-col justify-between gap-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:flex-row sm:items-end sm:p-7">
        <div className="space-y-2.5">
          <Shimmer className="h-3 w-28 rounded" />
          <Shimmer className="h-8 w-52 rounded-lg" />
          <Shimmer className="h-4 w-36 rounded" />
        </div>
        <div className="space-y-1.5 sm:text-right">
          <Shimmer className="h-10 w-20 rounded-lg sm:ml-auto" />
          <Shimmer className="h-3 w-28 rounded" />
        </div>
      </div>

      <SkeletonKpis count={3} />

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div className="space-y-1.5">
              <Shimmer className="h-4 w-44 rounded" />
              <Shimmer className="h-3 w-64 max-w-full rounded" />
            </div>
            <Shimmer className="h-6 w-20 rounded-full" />
          </div>
          <Shimmer className="h-2.5 w-full rounded-full" />
          <div className="space-y-3 pt-1">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-1.5">
                <div className="flex justify-between">
                  <Shimmer className="h-4 w-32 rounded" />
                  <Shimmer className="h-4 w-28 rounded" />
                </div>
                <Shimmer className="h-1.5 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="space-y-3">
            <Shimmer className="h-4 w-28 rounded" />
            <Shimmer className="h-8 w-36 rounded-lg" />
            <Shimmer className="h-3 w-32 rounded" />
            <Shimmer className="mt-2 h-2 w-full rounded-full" />
          </div>
          <Shimmer className="mt-5 h-4 w-44 rounded" />
        </div>
      </div>

      <SkeletonKpis count={3} />
    </div>
  );
}
