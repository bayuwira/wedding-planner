import { Shimmer, SkeletonHeader, SkeletonKpis, SkeletonSectionCard } from "@/components/Skeleton";

export default function TabunganLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Memuat tabungan">
      <SkeletonHeader buttons={1} />
      <SkeletonKpis count={4} />
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex justify-between">
          <Shimmer className="h-4 w-56 rounded" />
          <Shimmer className="h-4 w-12 rounded" />
        </div>
        <Shimmer className="mt-3 h-2.5 w-full rounded-full" />
        <Shimmer className="mt-2.5 h-3 w-64 max-w-full rounded" />
      </div>
      <SkeletonSectionCard rows={3} />
      <SkeletonSectionCard rows={5} />
    </div>
  );
}
