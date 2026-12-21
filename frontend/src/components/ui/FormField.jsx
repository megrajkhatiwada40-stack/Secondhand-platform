import { cx } from '../../lib/cx';

export default function FormField({
  label,
  htmlFor,
  error,
  hint,
  required = false,
  optional = false,
  children,
  className = '',
}) {
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-sm font-semibold text-slate-700">
          {label}
          {required ? (
            <span className="ml-1 text-red-500" aria-hidden="true">
              *
            </span>
          ) : null}
          {optional ? (
            <span className="ml-1.5 text-xs font-normal text-slate-400">Optional</span>
          ) : null}
        </label>
        {hint ? <span className="text-xs text-slate-400">{hint}</span> : null}
      </div>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className={cx('mt-1.5 text-xs font-medium text-red-600')}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
