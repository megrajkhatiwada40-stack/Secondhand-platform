import { Check, X } from 'lucide-react';
import { cx } from '../../lib/cx';

function Requirement({ met, children }) {
  return (
    <li className={cx('flex items-center gap-1.5', met ? 'text-emerald-700' : 'text-slate-500')}>
      {met ? (
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span>{children}</span>
      <span className="sr-only">{met ? 'met' : 'not met'}</span>
    </li>
  );
}

export default function PasswordChecklist({ password = '', className = '' }) {
  return (
    <ul className={cx('mt-2 grid gap-1 text-xs sm:grid-cols-3', className)} aria-live="polite">
      <Requirement met={password.length >= 8}>At least 8 characters</Requirement>
      <Requirement met={/[A-Za-z]/.test(password)}>Includes a letter</Requirement>
      <Requirement met={/[0-9]/.test(password)}>Includes a number</Requirement>
    </ul>
  );
}
