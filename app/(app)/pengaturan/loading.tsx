import { Shimmer, SkeletonHeader } from "@/components/Skeleton";

export default function PengaturanLoading() {
  return (
    <div className="max-w-xl space-y-6" aria-busy="true" aria-label="Memuat pengaturan">
      <SkeletonHeader buttons={0} />
      <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <Shimmer className="h-14 w-full rounded-xl" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Shimmer className="h-14 w-full rounded-xl" />
          <Shimmer className="h-14 w-full rounded-xl" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Shimmer className="h-14 w-full rounded-xl" />
          <Shimmer className="h-14 w-full rounded-xl" />
        </div>
        <Shimmer className="h-14 w-full rounded-xl" />
        <div className="flex justify-end pt-2">
          <Shimmer className="h-10 w-36 rounded-xl" />
        </div>
      </div>
      <div className="flex items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="space-y-1.5">
          <Shimmer className="h-4 w-24 rounded" />
          <Shimmer className="h-3 w-56 max-w-full rounded" />
        </div>
        <Shimmer className="h-9 w-24 rounded-xl" />
      </div>
    </div>
  );
}
