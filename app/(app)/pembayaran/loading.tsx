import { SkeletonFilterBar, SkeletonHeader, SkeletonKpis, SkeletonSectionCard } from "@/components/Skeleton";

export default function PembayaranLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Memuat pembayaran">
      <SkeletonHeader buttons={1} />
      <SkeletonKpis count={4} />
      <SkeletonFilterBar pills={4} withSearch={false} />
      <SkeletonFilterBar pills={4} withSearch />
      <SkeletonSectionCard rows={5} />
    </div>
  );
}
