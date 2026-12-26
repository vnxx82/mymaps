export function SummaryCardSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat ringkasan latihan"
      className="surface-card rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <div className="skeleton-block h-3 w-24" />
          <div className="skeleton-block h-6 w-40" />
        </div>
        <div className="skeleton-block h-7 w-24 rounded-full" />
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="space-y-1.5">
            <div className="skeleton-block h-3 w-14" />
            <div className="skeleton-block h-7 w-20" />
          </div>
        ))}
      </div>
      <div className="skeleton-block h-2 w-full rounded-full" />
    </div>
  );
}

export function FeedCardSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat kartu aktivitas"
      className="surface-card rounded-2xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center gap-3">
        <div className="skeleton-block w-9 h-9 rounded-full shrink-0" />
        <div className="space-y-1.5">
          <div className="skeleton-block h-3 w-24" />
          <div className="skeleton-block h-2.5 w-32" />
        </div>
      </div>
      <div className="skeleton-block h-5 w-44" />
      <div className="grid grid-cols-3 gap-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="space-y-1">
            <div className="skeleton-block h-2.5 w-10" />
            <div className="skeleton-block h-6 w-16" />
          </div>
        ))}
      </div>
      <div className="skeleton-block h-36 w-full rounded-xl" />
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat halaman"
      className="max-w-3xl mx-auto px-4 py-5 space-y-4"
    >
      <SummaryCardSkeleton />
      <FeedCardSkeleton />
    </div>
  );
}

export function MapSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat peta"
      className="w-full h-full skeleton-block rounded-2xl flex items-center justify-center text-xs font-medium text-muted"
    >
      Memuat peta...
    </div>
  );
}
