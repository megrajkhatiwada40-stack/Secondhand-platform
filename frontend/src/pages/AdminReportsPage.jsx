import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import Pagination from '../components/ui/Pagination';
import { useToast } from '../components/ui/ToastProvider';
import { AdminErrorState, AdminListSkeleton, AdminPageHeader, AdminStatusBadge } from '../components/admin/AdminUI';
import { getApiError } from '../lib/errors';
import { formatDateTime } from '../lib/format';
import {
  REPORT_REASONS,
  REPORT_STATUSES,
  REPORT_STATUS_LABELS,
  REPORT_TARGET_LABELS,
  REPORT_TARGET_TYPES,
} from '../lib/admin';
import { reportUpdateSchema } from '../lib/schemas/adminSchemas';
import { adminService } from '../services/adminService';

const PAGE_LIMIT = 10;

function getTargetLink(report) {
  if (!report) return null;
  if (report.targetType === 'PRODUCT') {
    const id = report.productId || report.targetId;
    return id ? { to: `/admin/products/${id}`, label: 'Open product' } : null;
  }
  if (report.targetType === 'ORDER') {
    const id = report.orderId || report.targetId;
    return id ? { to: `/admin/orders/${id}`, label: 'Open order' } : null;
  }
  if (report.targetType === 'SALESPERSON' || report.targetType === 'USER') {
    const id = report.reportedUserId || report.targetId;
    return id ? { to: `/admin/users/${id}`, label: 'Open user' } : null;
  }
  return null;
}

export default function AdminReportsPage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get('status') || '';
  const targetTypeFilter = searchParams.get('targetType') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const [reports, setReports] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState(null);
  const [nextStatus, setNextStatus] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);

  const updateParams = useCallback(
    (patch) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          Object.entries(patch).forEach(([key, value]) => {
            if (value === '' || value == null || (key === 'page' && Number(value) <= 1)) {
              next.delete(key);
            } else {
              next.set(key, String(value));
            }
          });
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else {
        setStatus('loading');
        setLoadError(null);
      }
      try {
        const result = await adminService.getReports({
          status: statusFilter,
          targetType: targetTypeFilter,
          page,
          limit: PAGE_LIMIT,
        });
        setReports(result.items);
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
    [statusFilter, targetTypeFilter, page],
  );

  useEffect(() => {
    load();
  }, [load]);

  const openUpdate = (report) => {
    setSelected(report);
    setNextStatus(report.status);
    setResolutionNote(report.resolutionNote || '');
    setActionError(null);
  };

  const closeUpdate = () => {
    if (!busy) setSelected(null);
  };

  const handleUpdate = async (event) => {
    event.preventDefault();
    if (!selected || busy) return;
    if (nextStatus === selected.status) {
      setActionError('Choose a different status to update this report.');
      return;
    }
    const parsed = reportUpdateSchema.safeParse({
      status: nextStatus,
      resolutionNote,
    });
    if (!parsed.success) {
      setActionError(parsed.error.issues[0]?.message || 'Check the report details.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await adminService.updateReport(selected.id, {
        status: parsed.data.status,
        ...(parsed.data.resolutionNote ? { resolutionNote: parsed.data.resolutionNote } : {}),
      });
      setSelected(null);
      toast.success('Report updated.');
      await load({ silent: true });
    } catch (error) {
      const apiError = getApiError(error);
      setActionError(apiError.message || 'This report could not be updated.');
      if ([404, 409, 422].includes(apiError.status)) load({ silent: true });
    } finally {
      setBusy(false);
    }
  };

  const hasFilters = Boolean(statusFilter || targetTypeFilter);
  const clearFilters = () => setSearchParams(new URLSearchParams(), { replace: true });

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Trust and safety"
        title="Reports"
        description="Review abuse reports about products, sellers, orders and users. Update each report through investigation to resolution or dismissal."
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
        aria-label="Report filters"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
      >
        <div className="grid gap-3 sm:grid-cols-2 sm:max-w-xl">
          <div>
            <label htmlFor="admin-report-status" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Report status
            </label>
            <select
              id="admin-report-status"
              value={statusFilter}
              onChange={(event) => updateParams({ status: event.target.value, page: 1 })}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">All statuses</option>
              {REPORT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {REPORT_STATUS_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="admin-report-target" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Target type
            </label>
            <select
              id="admin-report-target"
              value={targetTypeFilter}
              onChange={(event) => updateParams({ targetType: event.target.value, page: 1 })}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">All targets</option>
              {REPORT_TARGET_TYPES.map((value) => (
                <option key={value} value={value}>
                  {REPORT_TARGET_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {status === 'loading' ? <AdminListSkeleton label="Loading reports…" /> : null}

      {status === 'error' ? (
        <AdminErrorState
          title="We couldn't load reports"
          error={loadError}
          onRetry={() => load()}
        />
      ) : null}

      {status === 'ready' && reports.length === 0 ? (
        <EmptyState
          icon={ShieldAlert}
          title="No reports found"
          description={
            hasFilters
              ? 'Try different filters or clear them.'
              : 'Reports submitted by customers and sellers will appear here.'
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

      {status === 'ready' && reports.length > 0 ? (
        <>
          <ul className="space-y-3">
            {reports.map((report) => {
              const targetLink = getTargetLink(report);
              const finalised = ['RESOLVED', 'DISMISSED'].includes(report.status);
              return (
                <li
                  key={report.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-extrabold text-slate-900">
                          {REPORT_REASONS[report.reason] || report.reason}
                        </p>
                        <AdminStatusBadge
                          status={report.status}
                          label={REPORT_STATUS_LABELS[report.status] || report.status}
                        />
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                          {REPORT_TARGET_LABELS[report.targetType] || report.targetType}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Reported by {report.reporter?.fullName || 'User'}
                        {report.reporter?.email ? ` (${report.reporter.email})` : ''} ·{' '}
                        {formatDateTime(report.createdAt)}
                      </p>
                      {report.description ? (
                        <p className="mt-2 text-sm leading-relaxed text-slate-700">
                          {report.description}
                        </p>
                      ) : null}
                      <p className="mt-1 break-all text-[11px] text-slate-400">
                        Target {report.targetId}
                      </p>
                      {report.resolutionNote ? (
                        <p className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          <span className="font-semibold">Resolution note:</span>{' '}
                          {report.resolutionNote}
                        </p>
                      ) : null}
                      {report.resolvedAt ? (
                        <p className="mt-1 text-[11px] text-slate-500">
                          Finalised by {report.resolvedBy?.fullName || 'Administrator'} on{' '}
                          {formatDateTime(report.resolvedAt)}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {targetLink ? (
                        <Link
                          to={targetLink.to}
                          className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                        >
                          {targetLink.label}
                        </Link>
                      ) : null}
                      {!finalised ? (
                        <Button size="sm" onClick={() => openUpdate(report)}>
                          Update handling
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination
            meta={meta}
            onPageChange={(nextPage) => updateParams({ page: nextPage })}
            itemLabel="reports"
            ariaLabel="Report pagination"
          />
        </>
      ) : null}

      <Modal
        open={Boolean(selected)}
        title="Update report handling"
        description={
          selected
            ? `${REPORT_REASONS[selected.reason] || selected.reason} · ${
                REPORT_TARGET_LABELS[selected.targetType] || selected.targetType
              }`
            : ''
        }
        onClose={closeUpdate}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleUpdate} noValidate>
          {actionError ? (
            <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {actionError}
            </p>
          ) : null}
          <label htmlFor="admin-report-status-update" className="block text-sm font-semibold text-slate-800">
            New status <span className="text-red-500">*</span>
          </label>
          <select
            id="admin-report-status-update"
            value={nextStatus}
            onChange={(event) => setNextStatus(event.target.value)}
            disabled={busy}
            className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
          >
            {REPORT_STATUSES.map((value) => (
              <option key={value} value={value} disabled={value === selected?.status}>
                {REPORT_STATUS_LABELS[value]}
                {value === selected?.status ? ' (current)' : ''}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-slate-500">
            Resolved and dismissed reports are final and cannot be reopened from this workspace.
          </p>
          <label htmlFor="admin-report-note" className="mt-4 block text-sm font-semibold text-slate-800">
            Resolution note{' '}
            {['RESOLVED', 'DISMISSED'].includes(nextStatus) ? (
              <span className="text-red-500">*</span>
            ) : (
              <span className="text-xs font-normal text-slate-400">Optional</span>
            )}
          </label>
          <textarea
            id="admin-report-note"
            rows={4}
            value={resolutionNote}
            onChange={(event) => setResolutionNote(event.target.value)}
            maxLength={2000}
            disabled={busy}
            placeholder="Record what you found and what action was taken."
            className="mt-1.5 block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
          />
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={closeUpdate} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="submit"
              loading={busy}
              loadingText="Saving…"
              disabled={nextStatus === selected?.status}
            >
              Save report update
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
