import { Link2, Plus, Trash2 } from 'lucide-react';
import Button from './Button';
import Input from './Input';
import { cx } from '../../lib/cx';

export default function UrlListField({
  id,
  value = [''],
  onChange,
  onBlur,
  error,
  disabled = false,
  max = 10,
  itemLabel = 'Verification document',
  placeholder = 'https://example.com/document.jpg',
  addLabel = 'Add another document',
  helpText = 'Add public links to your citizenship, business registration, or shop photos. Only http and https links are accepted.',
}) {
  const urls = value.length > 0 ? value : [''];

  const updateAt = (index, nextValue) => {
    const next = urls.map((url, i) => (i === index ? nextValue : url));
    onChange?.(next);
  };

  const addRow = () => {
    if (urls.length >= max) return;
    onChange?.([...urls, '']);
  };

  const removeAt = (index) => {
    if (urls.length <= 1) return;
    onChange?.(urls.filter((_, i) => i !== index));
  };

  return (
    <div>
      <div className="space-y-2">
        {urls.map((url, index) => (
          <div key={index} className="flex items-start gap-2">
            <div className="relative flex-1">
              <Link2
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                id={index === 0 ? id : `${id}-${index}`}
                type="url"
                inputMode="url"
                value={url}
                onChange={(event) => updateAt(index, event.target.value)}
                onBlur={onBlur}
                disabled={disabled}
                invalid={Boolean(error)}
                placeholder={placeholder}
                aria-label={`${itemLabel} ${index + 1}`}
                aria-describedby={error ? `${id}-error` : undefined}
                className="pl-9"
              />
            </div>
            <button
              type="button"
              onClick={() => removeAt(index)}
              disabled={disabled || urls.length <= 1}
              aria-label={`Remove ${itemLabel.toLowerCase()} ${index + 1}`}
              className={cx(
                'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-400 transition-colors',
                'hover:border-red-200 hover:bg-red-50 hover:text-red-600',
                'disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:bg-transparent disabled:hover:text-slate-400',
              )}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <Button
          variant="subtle"
          size="sm"
          onClick={addRow}
          disabled={disabled || urls.length >= max}
          className="w-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {addLabel}
        </Button>
        <span className="text-xs text-slate-400">
          {urls.length}/{max} links
        </span>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-slate-500">
        {helpText}
      </p>

      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-xs font-medium text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}
