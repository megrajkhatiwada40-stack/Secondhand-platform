import { forwardRef } from 'react';
import { cx } from '../../lib/cx';

export function inputClasses(invalid = false, className = '') {
  return cx(
    'block w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm transition-colors',
    'focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/25',
    'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500',
    invalid
      ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
      : 'border-slate-300 hover:border-slate-400',
    className,
  );
}

const Input = forwardRef(function Input(
  { invalid = false, className = '', type = 'text', ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      type={type}
      aria-invalid={invalid || undefined}
      className={inputClasses(invalid, className)}
      {...props}
    />
  );
});

export default Input;
