import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  RefreshCw,
  ShieldAlert,
  Store,
} from 'lucide-react';
import Button, { buttonClasses } from '../components/ui/Button';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import { PageLoader } from '../components/ui/Loading';
import { useToast } from '../components/ui/ToastProvider';
import {
  AdminDetailGrid,
  AdminDetailItem,
  AdminErrorState,
  AdminPageHeader,
  AdminStatusBadge,
} from '../components/admin/AdminUI';
import { SALESPERSON_STATUS_LABELS, formatPercent } from '../lib/admin';
import { approveSellerSchema, moderationReasonSchema } from '../lib/schemas/adminSchemas';
import { getApiError } from '../lib/errors';
import { formatDateTime } from '../lib/format';
import { adminService } from '../services/adminService';

export default function AdminSellerDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const [seller, setSeller] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const [modal, setModal] = useState(null);
  const [reason, setReason] = useState('');
  const [commissionInput, setCommissionInput] = useState('');
  const [modalError, setModalError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reactivateOpen, setReactivateOpen] = useState(false);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else {
        setStatus('loading');
        setLoadError(null);
      }
      try {
        const data = await adminService.getSalesperson(id);
        setSeller(data);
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
    [id],
  );

  useEffect(() => {
    setSeller(null);
    load();
  }, [load]);

  const openModal = (type) => {
    setModal(type);
    setReason('');
    setCommissionInput('');
    setModalError(null);
  };

  const closeModal = () => {
    if (!busy) setModal(null);
  };

  const handleAction = async (event) => {
    event.preventDefault();
    if (!seller || !modal || busy) return;
    setModalError(null);

    if (modal === 'approve') {
      const parsed = approveSellerSchema.safeParse({ commissionRate: commissionInput });
      if (!parsed.success) {
        setModalError(parsed.error.issues[0]?.message || 'Check the commission rate.');
        return;
      }
      setBusy(true);
      try {
        await adminService.approveSalesperson(seller.id, {
          ...(parsed.data.commissionRate != null ? { commissionRate: parsed.data.commissionRate } : {}),
        });
        setModal(null);
        toast.success('Seller application approved.');
        await load({ silent: true });
      } catch (error) {
        const apiError = getApiError(error);
        setModalError(apiError.message || 'This action could not be completed.');
        if ([404, 409, 422].includes(apiError.status)) load({ silent: true });
      } finally {
        setBusy(false);
      }
      return;
    }

    const parsed = moderationReasonSchema.safeParse({ reason });
    if (!parsed.success) {
      setModalError(parsed.error.issues[0]?.message || 'Add a reason.');
      return;
    }
    setBusy(true);
    try {
      if (modal === 'reject') await adminService.rejectSalesperson(seller.id, { reason: parsed.data.reason });
      if (modal === 'suspend') await adminService.suspendSalesperson(seller.id, { reason: parsed.data.reason });
      setModal(null);
      toast.success(modal === 'reject' ? 'Seller application rejected.' : 'Seller suspended.');
      await load({ silent: true });
    } catch (error) {
      const apiError = getApiError(error);
      setModalError(apiError.message || 'This action could not be completed.');
      if ([404, 409, 422].includes(apiError.status)) load({ silent: true });
    } finally {
      setBusy(false);
    }
  };

  const handleReactivate = async () => {
    if (!seller || busy) return;
    setBusy(true);
    try {
      await adminService.reactivateSalesperson(seller.id);
      setReactivateOpen(false);
      toast.success('Seller reactivated.');
      await load({ silent: true });
    } catch (error) {
      const apiError = getApiError(error);
      toast.error(apiError.message || 'This action could not be completed.');
      if ([404, 409, 422].includes(apiError.status)) load({ silent: true });
    } finally {
      setBusy(false);
    }
  };

  if (status === 'loading') return <PageLoader label="Loading seller application…" />;

  if (status === 'error') {
    const notFound = loadError?.status === 404;
    return (
      <div>
        <Link
          to="/admin/sellers"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:text-brand-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          All sellers
        </Link>
        {notFound ? (
          <EmptyState
            className="mt-5"
            icon={Store}
            title="Seller application not found"
            description="This seller profile does not exist."
            action={
              <Link to="/admin/sellers" className={buttonClasses()}>
                Back to sellers
              </Link>
            }
          />
        ) : (
          <AdminErrorState
            className="mt-5"
            title="We couldn't load this seller"
            error={loadError}
            onRetry={() => load()}
          />
        )}
      </div>
    );
  }

  if (!seller) return null;
  const documents = Array.isArray(seller.verificationDocuments) ? seller.verificationDocuments : [];

  return (
    <div className="space-y-5">
      <Link
        to="/admin/sellers"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:text-brand-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All sellers
      </Link>

      <AdminPageHeader
        eyebrow="Seller application"
        title={seller.businessName}
        description={`Owned by ${seller.user?.fullName || '—'} (${seller.user?.email || '—'})`}
        actions={
          <>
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
            {seller.status === 'PENDING' ? (
              <>
                <Button size="sm" onClick={() => openModal('approve')}>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Approve application
                </Button>
                <Button variant="outlineDanger" size="sm" onClick={() => openModal('reject')}>
                  Reject application
                </Button>
              </>
            ) : null}
            {seller.status === 'APPROVED' ? (
              <Button variant="outlineDanger" size="sm" onClick={() => openModal('suspend')}>
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                Suspend seller
              </Button>
            ) : null}
            {seller.status === 'SUSPENDED' ? (
              <Button size="sm" onClick={() => setReactivateOpen(true)}>
                Reactivate seller
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <AdminStatusBadge
          status={seller.status}
          label={SALESPERSON_STATUS_LABELS[seller.status] || seller.status}
        />
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
          Commission{' '}
          {seller.commissionRate == null ? 'platform default' : formatPercent(seller.commissionRate)}
        </span>
      </div>

      {seller.rejectionReason ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span className="font-semibold">Rejection reason:</span> {seller.rejectionReason}
        </p>
      ) : null}
      {seller.suspensionReason ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span className="font-semibold">Suspension reason:</span> {seller.suspensionReason}
        </p>
      ) : null}
      {seller.status === 'REJECTED' ? (
        <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          The seller can update their profile and resubmit this application.
        </p>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
        <h2 className="text-lg font-extrabold tracking-tight text-slate-900">Store details</h2>
        <AdminDetailGrid className="mt-4">
          <AdminDetailItem label="Business name">{seller.businessName}</AdminDetailItem>
          <AdminDetailItem label="Owner">
            {seller.user ? (
              <Link to={`/admin/users/${seller.user.id}`} className="text-brand-700 hover:underline">
                {seller.user.fullName}
              </Link>
            ) : (
              '—'
            )}
          </AdminDetailItem>
          <AdminDetailItem label="Owner email">{seller.user?.email || '—'}</AdminDetailItem>
          <AdminDetailItem label="Owner account">
            {seller.user?.status ? (
              <AdminStatusBadge status={seller.user.status} />
            ) : (
              '—'
            )}
          </AdminDetailItem>
          <AdminDetailItem label="Business phone">{seller.phone || '—'}</AdminDetailItem>
          <AdminDetailItem label="City">{seller.city || '—'}</AdminDetailItem>
          <AdminDetailItem label="Business address" className="sm:col-span-2">
            {seller.businessAddress || '—'}
          </AdminDetailItem>
          <AdminDetailItem label="Description" className="sm:col-span-2">
            {seller.description || 'No description provided.'}
          </AdminDetailItem>
          <AdminDetailItem label="Applied">{formatDateTime(seller.createdAt)}</AdminDetailItem>
          <AdminDetailItem label="Approved">
            {seller.approvedAt ? formatDateTime(seller.approvedAt) : 'Not approved'}
          </AdminDetailItem>
          <AdminDetailItem label="Last updated">{formatDateTime(seller.updatedAt)}</AdminDetailItem>
          <AdminDetailItem label="Products listed">
            {Number(seller.user?._count?.products) || 0}
          </AdminDetailItem>
        </AdminDetailGrid>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900">
          <FileText className="h-5 w-5 text-brand-700" aria-hidden="true" />
          Verification documents
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Private documents supplied by the seller for this application. Open only when needed.
        </p>
        {documents.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm text-slate-600">
            No verification documents were supplied.
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {documents.map((url, index) => (
              <li key={`${url}-${index}`}>
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 break-all rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-brand-700 transition-colors hover:border-brand-300 hover:bg-brand-50"
                >
                  <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Document {index + 1}
                  <span className="truncate text-xs font-normal text-slate-500">{url}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Modal
        open={Boolean(modal)}
        title={
          modal === 'approve'
            ? 'Approve seller application?'
            : modal === 'reject'
              ? 'Reject seller application?'
              : 'Suspend seller?'
        }
        description={
          modal === 'approve'
            ? 'Approval unlocks product listing and selling tools for this store.'
            : modal === 'reject'
              ? 'The applicant will be notified with your reason and can update and resubmit.'
              : 'The seller and their linked user account will be suspended and signed out.'
        }
        onClose={closeModal}
      >
        <form onSubmit={handleAction} noValidate>
          {modalError ? (
            <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {modalError}
            </p>
          ) : null}
          {modal === 'approve' ? (
            <>
              <label htmlFor="admin-seller-commission" className="block text-sm font-semibold text-slate-800">
                Commission rate <span className="text-xs font-normal text-slate-400">Optional</span>
              </label>
              <input
                id="admin-seller-commission"
                type="number"
                min="0"
                max="1"
                step="0.01"
                value={commissionInput}
                onChange={(event) => setCommissionInput(event.target.value)}
                disabled={busy}
                placeholder="Leave blank for platform default"
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
              />
              <p className="mt-1.5 text-xs text-slate-500">
                Decimal between 0 and 1. For example, 0.10 means 10%. Leave blank to keep the
                platform default.
              </p>
            </>
          ) : (
            <>
              <label htmlFor="admin-seller-reason" className="block text-sm font-semibold text-slate-800">
                Reason <span className="text-red-500">*</span>
              </label>
              <textarea
                id="admin-seller-reason"
                rows={4}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={1000}
                disabled={busy}
                placeholder={
                  modal === 'reject'
                    ? 'Tell the applicant what needs to change.'
                    : 'Explain why this store is being suspended.'
                }
                className="mt-1.5 block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
              />
            </>
          )}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={closeModal} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={modal === 'approve' ? 'primary' : 'danger'}
              loading={busy}
              loadingText="Updating…"
            >
              {modal === 'approve'
                ? 'Approve application'
                : modal === 'reject'
                  ? 'Reject application'
                  : 'Suspend seller'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={reactivateOpen}
        title="Reactivate this seller?"
        description={`${seller.businessName} and the linked owner account will be reactivated.`}
        confirmLabel="Reactivate seller"
        tone="primary"
        loading={busy}
        onClose={() => setReactivateOpen(false)}
        onConfirm={handleReactivate}
      />
    </div>
  );
}
