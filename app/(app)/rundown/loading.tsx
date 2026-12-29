import { SkeletonFilterBar, SkeletonHeader, SkeletonSectionCard } from "@/components/Skeleton";

export default function RundownLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Memuat rundown">
      <SkeletonHeader buttons={4} />
      <SkeletonFilterBar pills={3} withSearch />
      <SkeletonSectionCard rows={6} />
    </div>
  );
}
