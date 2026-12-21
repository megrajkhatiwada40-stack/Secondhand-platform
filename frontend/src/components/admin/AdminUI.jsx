import { cx } from '../../lib/cx';

const STATUS_TONES = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  APPROVED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  PENDING: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  SUSPENDED: 'bg-red-50 text-red-700 ring-red-600/20',
  REJECTED: 'bg-red-50 text-red-700 ring-red-600/20',
  OPEN: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  REVIEWING: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  RESOLVED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  DISMISSED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  INACTIVE: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  UNKNOWN: 'bg-slate-100 text-slate-600 ring-slate-500/20',
};

const STATUS_LABELS = {
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
  PENDING: 'Pending review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  OPEN: 'Open',
  REVIEWING: 'Reviewing',
  RESOLVED: 'Resolved',
  DISMISSED: 'Dismissed',
  INACTIVE: 'Inactive',
  UNKNOWN: 'Unknown',
};

export function AdminStatusBadge({ status, label, className = '' }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
        STATUS_TONES[status] || STATUS_TONES.UNKNOWN,
        className,
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden="true" />
      {label || STATUS_LABELS[status] || status || 'Unknown'}
    </span>
  );
}

export function AdminPageHeader({ eyebrow, title, description, actions, className = '' }) {
  return (
    <div className={cx('flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">{eyebrow}</p>
        ) : null}
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function AdminStatCard({ label, value, hint, icon: Icon, tone = 'brand', className = '' }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    sky: 'bg-sky-50 text-sky-700',
    red: 'bg-red-50 text-red-700',
    slate: 'bg-slate-100 text-slate-600',
  };
  return (
    <div className={cx('rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5', className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        {Icon ? (
          <span
            className={cx(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
              tones[tone] || tones.brand,
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        ) : null}
      </div>
      <p className="mt-1 break-words text-2xl font-extrabold tracking-tight text-slate-900">{value}</p>
      {hint ? <p className="mt-1 text-xs leading-relaxed text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function AdminErrorState({ title, error, onRetry, className = '' }) {
  return (
    <div
      role="alert"
      className={cx(
        'flex gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800',
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 leading-relaxed">{error?.message || 'Please try again.'}</p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <path d="M21 3v6h-6" />
            </svg>
            Try again
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function AdminListSkeleton({ rows = 4, label = 'Loading…' }) {
  return (
    <div role="status" aria-label={label} className="space-y-3">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <span className="block h-4 w-40 animate-pulse rounded-lg bg-slate-200" />
            <span className="block h-6 w-24 animate-pulse rounded-full bg-slate-200" />
          </div>
          <span className="mt-3 block h-3 w-2/3 animate-pulse rounded-lg bg-slate-200" />
        </div>
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function AdminDetailGrid({ children, className = '' }) {
  return <dl className={cx('grid gap-3 sm:grid-cols-2', className)}>{children}</dl>;
}

export function AdminDetailItem({ label, children, className = '' }) {
  return (
    <div className={cx('rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5', className)}>
      <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-semibold text-slate-800">{children}</dd>
    </div>
  );
}
