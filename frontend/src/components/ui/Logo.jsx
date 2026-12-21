import { Link } from 'react-router-dom';
import { Store } from 'lucide-react';
import { cx } from '../../lib/cx';

export default function Logo({ to = '/', variant = 'dark', showTagline = true, className = '' }) {
  const content = (
    <span className={cx('inline-flex items-center gap-2.5', className)}>
      <span
        className={cx(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-sm',
          variant === 'light'
            ? 'bg-brand-400 text-brand-950'
            : 'bg-brand-700 text-white',
        )}
      >
        <Store className="h-[18px] w-[18px]" strokeWidth={2.4} aria-hidden="true" />
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={cx(
            'text-[15px] font-extrabold tracking-tight',
            variant === 'light' ? 'text-white' : 'text-slate-900',
          )}
        >
          Hamro <span className={variant === 'light' ? 'text-brand-300' : 'text-brand-700'}>Naya Bazar</span>
        </span>
        {showTagline ? (
          <span
            className={cx(
              'mt-1 text-[10px] font-semibold uppercase tracking-[0.16em]',
              variant === 'light' ? 'text-brand-200/80' : 'text-slate-400',
            )}
          >
            Secondhand marketplace
          </span>
        ) : null}
      </span>
    </span>
  );

  if (!to) return content;
  return (
    <Link to={to} className="inline-flex rounded-xl focus-visible:ring-offset-2" aria-label="Hamro Naya Bazar home">
      {content}
    </Link>
  );
}
