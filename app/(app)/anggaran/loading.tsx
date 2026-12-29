import { Shimmer, SkeletonFilterBar, SkeletonHeader, SkeletonSectionCard } from "@/components/Skeleton";

export default function AnggaranLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Memuat anggaran">
      <SkeletonHeader buttons={4} />

      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex justify-between border-b border-[var(--border)] pb-2">
            <Shimmer className="h-3.5 w-32 rounded" />
            <Shimmer className="h-3.5 w-14 rounded" />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Shimmer className="h-10 w-full rounded-lg" />
            <Shimmer className="h-10 w-full rounded-lg" />
            <Shimmer className="h-10 w-full rounded-lg" />
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 md:w-52">
          <Shimmer className="h-3 w-28 rounded" />
          <Shimmer className="mt-2.5 h-9 w-full rounded-xl" />
        </div>
      </div>

      <SkeletonFilterBar pills={4} withSearch={false} />
      <SkeletonFilterBar pills={4} withSearch />

      <SkeletonSectionCard rows={4} />
      <SkeletonSectionCard rows={3} />
    </div>
  );
}
