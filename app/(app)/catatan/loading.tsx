import { SkeletonFilterBar, SkeletonHeader, SkeletonSectionCard } from "@/components/Skeleton";

export default function CatatanLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Memuat catatan">
      <SkeletonHeader buttons={3} />
      <SkeletonFilterBar pills={4} withSearch={false} />
      <SkeletonFilterBar pills={4} withSearch />
      <SkeletonSectionCard rows={4} />
      <SkeletonSectionCard rows={3} />
    </div>
  );
}
