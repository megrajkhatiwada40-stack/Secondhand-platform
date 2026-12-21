import { cx } from '../../lib/cx';
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONES,
  REFUND_STATUS_LABELS,
  REFUND_STATUS_TONES,
} from '../../lib/orders';

function Pill({ tone, children, className }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
        tone,
        className,
      )}
    >
      {children}
    </span>
  );
}

export function OrderStatusBadge({ status, className = '' }) {
  return (
    <Pill
      tone={ORDER_STATUS_TONES[status] || 'bg-slate-100 text-slate-700 ring-slate-500/20'}
      className={className}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden="true" />
      {ORDER_STATUS_LABELS[status] || status || 'Unknown'}
    </Pill>
  );
}

export function PaymentStatusBadge({ status, className = '' }) {
  if (!status) return null;
  return (
    <Pill
      tone={PAYMENT_STATUS_TONES[status] || 'bg-slate-100 text-slate-700 ring-slate-500/20'}
      className={className}
    >
      {PAYMENT_STATUS_LABELS[status] || status}
    </Pill>
  );
}

export function RefundStatusBadge({ status, className = '' }) {
  return (
    <Pill
      tone={REFUND_STATUS_TONES[status] || 'bg-slate-100 text-slate-700 ring-slate-500/20'}
      className={className}
    >
      {REFUND_STATUS_LABELS[status] || status || 'Unknown'}
    </Pill>
  );
}

export function ReviewStatusBadge({ status, className = '' }) {
  const map = {
    PENDING: ['bg-amber-50 text-amber-800 ring-amber-600/20', 'Awaiting moderation'],
    APPROVED: ['bg-emerald-50 text-emerald-700 ring-emerald-600/20', 'Published'],
    REJECTED: ['bg-red-50 text-red-700 ring-red-600/20', 'Not published'],
  };
  const [tone, label] = map[status] || ['bg-slate-100 text-slate-700 ring-slate-500/20', status];
  return (
    <Pill tone={tone} className={className}>
      {label}
    </Pill>
  );
}
