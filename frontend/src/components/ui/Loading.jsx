import { cx } from '../../lib/cx';

export function Skeleton({ className = '' }) {
  return <span className={cx('block animate-pulse rounded-lg bg-slate-200', className)} />;
}

export function ProductGridSkeleton({ count = 8, className = '' }) {
  return (
    <div className={cx('grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4', className)} aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
          <Skeleton className="aspect-[4/3] w-full rounded-none" />
          <div className="space-y-3 p-4">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
            <div className="flex items-center justify-between gap-3 pt-2">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-8 w-8 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function PageLoader({ label = 'Loading…', className = '' }) {
  return (
    <div className={cx('flex flex-col items-center justify-center py-20 text-center', className)} role="status">
      <span className="h-9 w-9 animate-spin rounded-full border-2 border-brand-200 border-t-brand-700" aria-hidden="true" />
      <p className="mt-4 text-sm font-medium text-slate-500">{label}</p>
    </div>
  );
}
