import { SkeletonFilterBar, SkeletonHeader, SkeletonKpis, SkeletonSectionCard } from "@/components/Skeleton";

export default function TamuLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Memuat daftar tamu">
      <SkeletonHeader buttons={2} />
      <SkeletonKpis count={4} />
      <SkeletonFilterBar pills={4} withSearch />
      <SkeletonSectionCard rows={5} />
    </div>
  );
}
