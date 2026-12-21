import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { cx } from '../../lib/cx';

const VARIANTS = {
  error: {
    icon: AlertCircle,
    container: 'border-red-200 bg-red-50 text-red-800',
    iconClass: 'text-red-500',
  },
  warning: {
    icon: AlertTriangle,
    container: 'border-amber-200 bg-amber-50 text-amber-900',
    iconClass: 'text-amber-500',
  },
  success: {
    icon: CheckCircle2,
    container: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    iconClass: 'text-emerald-600',
  },
  info: {
    icon: Info,
    container: 'border-sky-200 bg-sky-50 text-sky-800',
    iconClass: 'text-sky-500',
  },
};

export default function Alert({ variant = 'info', title, children, className = '' }) {
  const config = VARIANTS[variant] || VARIANTS.info;
  const Icon = config.icon;

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cx('flex gap-3 rounded-xl border px-3.5 py-3 text-sm', config.container, className)}
    >
      <Icon className={cx('mt-0.5 h-4 w-4 shrink-0', config.iconClass)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cx(title ? 'mt-0.5' : '', 'leading-relaxed')}>{children}</div> : null}
      </div>
    </div>
  );
}
