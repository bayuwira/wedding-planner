import { Shimmer, SkeletonFilterBar, SkeletonHeader, SkeletonSectionCard } from "@/components/Skeleton";

export default function ChecklistLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Memuat checklist">
      <SkeletonHeader buttons={1} />
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex justify-between">
          <Shimmer className="h-4 w-44 rounded" />
          <Shimmer className="h-4 w-12 rounded" />
        </div>
        <Shimmer className="mt-3 h-2 w-full rounded-full" />
      </div>
      <SkeletonFilterBar pills={3} withSearch />
      <SkeletonSectionCard rows={4} />
      <SkeletonSectionCard rows={4} />
    </div>
  );
}
