export function Shimmer({ className = "" }: { className?: string }) {
  return <div className={`shimmer ${className}`} aria-hidden="true" />;
}

export function SkeletonHeader({ buttons = 1 }: { buttons?: number }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="space-y-2">
        <Shimmer className="h-7 w-44 rounded-lg" />
        <Shimmer className="h-4 w-72 max-w-[75vw] rounded-md" />
      </div>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: buttons }).map((_, idx) => (
          <Shimmer key={idx} className="h-9 w-24 rounded-xl" />
        ))}
      </div>
    </div>
  );
}

export function SkeletonKpis({ count = 4 }: { count?: number }) {
  const cols =
    count === 3 ? "sm:grid-cols-3" : count === 2 ? "sm:grid-cols-2" : "grid-cols-2 sm:grid-cols-4";
  return (
    <div className={`grid gap-3 ${cols}`}>
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <Shimmer className="h-3.5 w-24 rounded" />
          <Shimmer className="mt-2.5 h-6 w-32 max-w-full rounded-md" />
          <Shimmer className="mt-2 h-3 w-20 rounded" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonFilterBar({ pills = 4, withSearch = true }: { pills?: number; withSearch?: boolean }) {
  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex gap-1.5 overflow-hidden">
        {Array.from({ length: pills }).map((_, idx) => (
          <Shimmer key={idx} className="h-8 w-20 shrink-0 rounded-full" />
        ))}
      </div>
      {withSearch ? <Shimmer className="h-10 w-full rounded-xl sm:w-56" /> : null}
    </div>
  );
}

export function SkeletonSectionCard({ rows = 4 }: { rows?: number }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-subtle)]/50 px-4 py-3">
        <div className="space-y-1.5">
          <Shimmer className="h-3 w-20 rounded" />
          <Shimmer className="h-4 w-44 rounded" />
        </div>
        <Shimmer className="h-4 w-28 rounded" />
      </div>
      <div className="divide-y divide-[var(--border)]">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div className="min-w-0 flex-1 space-y-1.5">
              <Shimmer className="h-4 w-48 max-w-[70%] rounded" />
              <Shimmer className="h-3 w-32 max-w-[50%] rounded" />
            </div>
            <Shimmer className="h-5 w-20 shrink-0 rounded-full" />
          </div>
        ))}
      </div>
    </section>
  );
}
