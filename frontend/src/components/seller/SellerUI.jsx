import { Link } from 'react-router-dom';
import { AlertCircle, Ban, Clock, FileText, ShieldCheck, Store } from 'lucide-react';
import { cx } from '../../lib/cx';
import { buttonClasses } from '../ui/Button';
import {
  PRODUCT_STATUS_LABELS,
  PRODUCT_STATUS_TONES,
} from '../../lib/seller';

export function SellerStatCard({ label, value, hint, icon: Icon, tone = 'brand', className = '' }) {
  return (
    <div
      className={cx(
        'rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        {Icon ? (
          <span
            className={cx(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
              tone === 'emerald' && 'bg-emerald-50 text-emerald-700',
              tone === 'amber' && 'bg-amber-50 text-amber-700',
              tone === 'sky' && 'bg-sky-50 text-sky-700',
              tone === 'brand' && 'bg-brand-50 text-brand-700',
              tone === 'slate' && 'bg-slate-100 text-slate-600',
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        ) : null}
      </div>
      <p className="mt-1 break-words text-2xl font-extrabold tracking-tight text-slate-900">
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs leading-relaxed text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function ProductStatusBadge({ status, className = '' }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
        PRODUCT_STATUS_TONES[status] || 'bg-slate-100 text-slate-700 ring-slate-500/20',
        className,
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden="true" />
      {PRODUCT_STATUS_LABELS[status] || status || 'Unknown'}
    </span>
  );
}

const NOTICE_STYLES = {
  PENDING: {
    icon: Clock,
    container: 'border-amber-200 bg-amber-50',
    title: 'Your seller application is under review',
    body: 'You can finish your profile now. Product management and order fulfillment unlock after an admin approves your store.',
  },
  REJECTED: {
    icon: AlertCircle,
    container: 'border-red-200 bg-red-50',
    title: 'Your seller application needs changes',
    body: 'Update your store details and verification links, then resubmit your application.',
  },
  SUSPENDED: {
    icon: Ban,
    container: 'border-red-200 bg-red-50',
    title: 'Your seller account is suspended',
    body: 'Selling tools are unavailable until an admin reactivates your account. Contact support for help.',
  },
  DRAFT: {
    icon: FileText,
    container: 'border-slate-200 bg-slate-50',
    title: 'Finish your seller application',
    body: 'Add your store details and verification documents, then submit the application for review.',
  },
};

/**
 * Shown when a salesperson cannot use the selling endpoints yet.
 * The backend still enforces approval on every seller request.
 */
export function SellerApprovalNotice({ profile, className = '' }) {
  const style = NOTICE_STYLES[profile?.status] || NOTICE_STYLES.DRAFT;
  const Icon = style.icon;
  const reason =
    profile?.status === 'REJECTED'
      ? profile.rejectionReason
      : profile?.status === 'SUSPENDED'
        ? profile.suspensionReason
        : null;

  return (
    <section className={cx('rounded-2xl border p-5 sm:p-6', style.container, className)}>
      <div className="flex items-start gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/80 text-slate-700">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold text-slate-900">{style.title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-700">{style.body}</p>
          {reason ? (
            <p className="mt-3 rounded-xl bg-white/80 px-3.5 py-2.5 text-sm text-slate-700 ring-1 ring-inset ring-black/5">
              <span className="font-semibold">Admin feedback:</span> {reason}
            </p>
          ) : null}
          <Link
            to="/seller/profile"
            className={buttonClasses({ variant: 'secondary', size: 'sm', className: 'mt-4' })}
          >
            <Store className="h-3.5 w-3.5" aria-hidden="true" />
            Go to store profile
          </Link>
        </div>
      </div>
    </section>
  );
}

export function ApprovedBanner({ profile }) {
  if (profile?.status !== 'APPROVED') return null;
  return (
    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
      Verified seller
    </p>
  );
}
