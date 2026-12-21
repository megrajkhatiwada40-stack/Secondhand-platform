import { cx } from '../../lib/cx';
import { ROLE_LABELS } from '../../lib/roles';

const STATUS_STYLES = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  APPROVED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  PENDING: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  SUSPENDED: 'bg-red-50 text-red-700 ring-red-600/20',
  REJECTED: 'bg-red-50 text-red-700 ring-red-600/20',
  DRAFT: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  DEFAULT: 'bg-slate-100 text-slate-700 ring-slate-500/20',
};

const STATUS_DOTS = {
  ACTIVE: 'bg-emerald-500',
  APPROVED: 'bg-emerald-500',
  PENDING: 'bg-amber-500',
  SUSPENDED: 'bg-red-500',
  REJECTED: 'bg-red-500',
  DRAFT: 'bg-slate-400',
  DEFAULT: 'bg-slate-400',
};

const ROLE_STYLES = {
  USER: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  SALESPERSON: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  ADMIN: 'bg-brand-50 text-brand-800 ring-brand-600/20',
};

export function StatusBadge({ status, label, className = '' }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.DEFAULT;
  const dot = STATUS_DOTS[status] || STATUS_DOTS.DEFAULT;
  const text = label || (status ? status.charAt(0) + status.slice(1).toLowerCase() : 'Unknown');

  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
        style,
        className,
      )}
    >
      <span className={cx('h-1.5 w-1.5 rounded-full', dot)} aria-hidden="true" />
      {text}
    </span>
  );
}

export function RoleBadge({ role, className = '' }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
        ROLE_STYLES[role] || STATUS_STYLES.DEFAULT,
        className,
      )}
    >
      {ROLE_LABELS[role] || role || 'Member'}
    </span>
  );
}
