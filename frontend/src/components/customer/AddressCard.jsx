import { MapPin, Pencil, Star, Trash2 } from 'lucide-react';
import Button from '../ui/Button';

export default function AddressCard({ address, onEdit, onDelete, onSetDefault, busy = null }) {
  const lines = [
    address.line1,
    address.line2,
    [address.city, address.state, address.postalCode].filter(Boolean).join(', '),
    address.country,
  ].filter(Boolean);

  return (
    <article className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <MapPin className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-900">
              {address.label || 'Address'}
            </h2>
            {address.isDefault ? (
              <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                Default
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-1 text-sm text-slate-600">
        <p className="font-semibold text-slate-900">{address.fullName}</p>
        <p>{address.phone}</p>
        <address className="not-italic leading-relaxed text-slate-600">
          {lines.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </address>
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onEdit?.(address)}
          disabled={Boolean(busy)}
          aria-label={`Edit ${address.label || 'address'}`}
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          Edit
        </Button>
        {!address.isDefault ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onSetDefault?.(address)}
            loading={busy === `default-${address.id}`}
            loadingText="Saving…"
            disabled={Boolean(busy) && busy !== `default-${address.id}`}
            aria-label={`Set ${address.label || 'address'} as default`}
          >
            <Star className="h-3.5 w-3.5" aria-hidden="true" />
            Set as default
          </Button>
        ) : null}
        <Button
          variant="outlineDanger"
          size="sm"
          className="ml-auto"
          onClick={() => onDelete?.(address)}
          disabled={Boolean(busy)}
          aria-label={`Delete ${address.label || 'address'}`}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Delete
        </Button>
      </div>
    </article>
  );
}
