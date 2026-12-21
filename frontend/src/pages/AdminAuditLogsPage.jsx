import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, ClipboardList, RefreshCw, Search, X } from 'lucide-react';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import { AdminErrorState, AdminListSkeleton, AdminPageHeader } from '../components/admin/AdminUI';
import { getAuditActionLabel } from '../lib/admin';
import { getApiError } from '../lib/errors';
import { formatDateTime } from '../lib/format';
import { ROLE_LABELS } from '../lib/roles';
import { adminService } from '../services/adminService';

const PAGE_LIMIT = 10;
const EMPTY_FILTERS = {
  actorId: '',
  action: '',
  entityType: '',
  entityId: '',
  from: '',
  to: '',
};

function toIsoStart(date) {
  return date ? new Date(`${date}T00:00:00.000Z`).toISOString() : '';
}

function toIsoEnd(date) {
  return date ? new Date(`${date}T23:59:59.999Z`).toISOString() : '';
}

function metadataString(value) {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
}

function getAuditLink(entry) {
  const type = entry.entityType;
  const id = entry.entityId;
  const metadata = entry.metadata || {};
  if (type === 'User' && id) return { to: `/admin/users/${id}`, label: 'Open user' };
  if (type === 'Product' && id) return { to: `/admin/products/${id}`, label: 'Open product' };
  if (type === 'SalespersonProfile' && id) {
    return { to: `/admin/sellers/${id}`, label: 'Open seller' };
  }
  if (type === 'Order' && id) return { to: `/admin/orders/${id}`, label: 'Open order' };
  if (type === 'Refund' && metadata.orderId) {
    return { to: `/admin/orders/${metadata.orderId}`, label: 'Open order' };
  }
  if (type === 'Review' && metadata.productId) {
    return { to: `/admin/products/${metadata.productId}`, label: 'Open product' };
  }
  if (type === 'PlatformSetting') return { to: '/admin/settings', label: 'Open settings' };
  if (type === 'Category') return { to: '/admin/categories', label: 'Open categories' };
  if (type === 'Announcement') return { to: '/admin/settings', label: 'Open announcements' };
  if (type === 'Report') return { to: '/admin/reports', label: 'Open reports' };
  return null;
}

export default function AdminAuditLogsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = {
    actorId: searchParams.get('actorId') || '',
    action: searchParams.get('action') || '',
    entityType: searchParams.get('entityType') || '',
    entityId: searchParams.get('entityId') || '',
    from: searchParams.get('from') || '',
    to: searchParams.get('to') || '',
  };
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const [draft, setDraft] = useState(filters);
  const [entries, setEntries] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filterError, setFilterError] = useState(null);

  useEffect(() => {
    setDraft({
      actorId: searchParams.get('actorId') || '',
      action: searchParams.get('action') || '',
      entityType: searchParams.get('entityType') || '',
      entityId: searchParams.get('entityId') || '',
      from: searchParams.get('from') || '',
      to: searchParams.get('to') || '',
    });
  }, [searchParams]);

  const updateParams = useCallback(
    (patch) => {
      const next = new URLSearchParams(searchParams);
      Object.entries(patch).forEach(([key, value]) => {
        if (value === '' || value == null || (key === 'page' && Number(value) <= 1)) {
          next.delete(key);
        } else {
          next.set(key, String(value));
        }
      });
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else {
        setStatus('loading');
        setLoadError(null);
      }
      try {
        const result = await adminService.getAuditLogs({
          actorId: filters.actorId.trim(),
          action: filters.action.trim(),
          entityType: filters.entityType.trim(),
          entityId: filters.entityId.trim(),
          from: toIsoStart(filters.from.trim()),
          to: toIsoEnd(filters.to.trim()),
          page,
          limit: PAGE_LIMIT,
        });
        setEntries(result.items);
        setMeta(result.meta);
        setStatus('ready');
      } catch (error) {
        if (!silent) {
          setLoadError(getApiError(error));
          setStatus('error');
        }
      } finally {
        setRefreshing(false);
      }
    },
    [filters.actorId, filters.action, filters.entityType, filters.entityId, filters.from, filters.to, page],
  );

  useEffect(() => {
    load();
  }, [load]);

  const hasFilters = Object.values(filters).some(Boolean);

  const handleApply = (event) => {
    event.preventDefault();
    const next = Object.fromEntries(
      Object.entries(draft).map(([key, value]) => [key, String(value).trim()]),
    );
    if (next.from && next.to && next.from > next.to) {
      setFilterError('The start date must be on or before the end date.');
      return;
    }
    setFilterError(null);
    setSearchParams(
      (() => {
        const params = new URLSearchParams();
        Object.entries(next).forEach(([key, value]) => {
          if (value) params.set(key, value);
        });
        return params;
      })(),
      { replace: true },
    );
  };

  const clearFilters = () => {
    setFilterError(null);
    setDraft(EMPTY_FILTERS);
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const setDraftField = (key) => (event) => {
    setDraft((previous) => ({ ...previous, [key]: event.target.value }));
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Accountability"
        title="Audit logs"
        description="Trace administrative actions across users, sellers, products, orders, refunds, categories, reviews, reports and settings."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => load({ silent: true })}
            loading={refreshing}
            loadingText="Refreshing…"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      <section
        aria-label="Audit log filters"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
      >
        <form onSubmit={handleApply} className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <div>
            <label htmlFor="audit-action" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Action contains
            </label>
            <input
              id="audit-action"
              type="text"
              value={draft.action}
              onChange={setDraftField('action')}
              maxLength={120}
              placeholder="e.g. product.rejected"
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div>
            <label htmlFor="audit-entity-type" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Entity type contains
            </label>
            <input
              id="audit-entity-type"
              type="text"
              value={draft.entityType}
              onChange={setDraftField('entityType')}
              maxLength={80}
              placeholder="e.g. Product"
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div>
            <label htmlFor="audit-actor-id" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Actor user ID
            </label>
            <input
              id="audit-actor-id"
              type="text"
              value={draft.actorId}
              onChange={setDraftField('actorId')}
              placeholder="Exact user ID"
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div>
            <label htmlFor="audit-entity-id" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Entity ID
            </label>
            <input
              id="audit-entity-id"
              type="text"
              value={draft.entityId}
              onChange={setDraftField('entityId')}
              placeholder="Exact record ID"
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div>
            <label htmlFor="audit-from" className="mb-1.5 block text-xs font-semibold text-slate-600">
              From date
            </label>
            <input
              id="audit-from"
              type="date"
              value={draft.from}
              onChange={setDraftField('from')}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div>
            <label htmlFor="audit-to" className="mb-1.5 block text-xs font-semibold text-slate-600">
              To date
            </label>
            <input
              id="audit-to"
              type="date"
              value={draft.to}
              onChange={setDraftField('to')}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          {filterError ? (
            <p role="alert" className="text-xs font-medium text-red-700 md:col-span-2 xl:col-span-3">
              {filterError}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2 md:col-span-2 md:justify-end xl:col-span-3">
            <Button type="submit">
              <Search className="h-4 w-4" aria-hidden="true" />
              Apply filters
            </Button>
            {hasFilters ? (
              <Button variant="ghost" onClick={clearFilters}>
                <X className="h-4 w-4" aria-hidden="true" />
                Clear filters
              </Button>
            ) : null}
          </div>
        </form>
        <p className="mt-3 text-[11px] text-slate-400">
          Dates are applied in UTC (from 00:00 to 23:59). Action and entity type filters are
          case-insensitive partial matches.
        </p>
      </section>

      {status === 'loading' ? <AdminListSkeleton label="Loading audit logs…" /> : null}

      {status === 'error' ? (
        <AdminErrorState
          title="We couldn't load audit logs"
          error={loadError}
          onRetry={() => load()}
        />
      ) : null}

      {status === 'ready' && entries.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No audit entries found"
          description={
            hasFilters
              ? 'No admin activity matches these filters. Try broadening or clearing them.'
              : 'Administrative actions will be recorded here as they happen.'
          }
          action={
            hasFilters ? (
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null
          }
        />
      ) : null}

      {status === 'ready' && entries.length > 0 ? (
        <>
          <ul className="space-y-3">
            {entries.map((entry) => {
              const link = getAuditLink(entry);
              const metadata = metadataString(entry.metadata);
              return (
                <li
                  key={entry.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-extrabold text-slate-900">
                          {getAuditActionLabel(entry.action)}
                        </p>
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                          {entry.action}
                        </code>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatDateTime(entry.createdAt)} ·{' '}
                        {entry.actor
                          ? `${entry.actor.fullName} (${ROLE_LABELS[entry.actor.role] || entry.actor.role})`
                          : 'System'}
                        {entry.actor?.email ? ` · ${entry.actor.email}` : ''}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        <span className="font-semibold">{entry.entityType}</span>
                        {entry.entityId ? ` · ${entry.entityId}` : ' · no entity ID'}
                      </p>
                      {metadata ? (
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs font-semibold text-brand-700 hover:text-brand-900">
                            View metadata
                          </summary>
                          <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-700">
                            {metadata}
                          </pre>
                        </details>
                      ) : null}
                    </div>
                    {link ? (
                      <Link
                        to={link.to}
                        className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                      >
                        {link.label}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination
            meta={meta}
            onPageChange={(nextPage) => updateParams({ page: nextPage })}
            itemLabel="audit entries"
            ariaLabel="Audit log pagination"
          />
        </>
      ) : null}
    </div>
  );
}
