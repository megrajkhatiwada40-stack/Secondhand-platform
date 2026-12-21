import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw, ShieldAlert, UserRound } from 'lucide-react';
import Button, { buttonClasses } from '../components/ui/Button';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import { PageLoader } from '../components/ui/Loading';
import { RoleBadge } from '../components/ui/Badge';
import { useToast } from '../components/ui/ToastProvider';
import {
  AdminDetailGrid,
  AdminDetailItem,
  AdminErrorState,
  AdminPageHeader,
  AdminStatusBadge,
} from '../components/admin/AdminUI';
import { SALESPERSON_STATUS_LABELS } from '../lib/admin';
import { getApiError } from '../lib/errors';
import { formatDate, formatDateTime } from '../lib/format';
import { ROLE_LABELS } from '../lib/roles';
import { adminService } from '../services/adminService';
import { useAuthStore } from '../store/authStore';

export default function AdminUserDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const currentUser = useAuthStore((state) => state.user);
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [dialogError, setDialogError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else {
        setStatus('loading');
        setLoadError(null);
      }
      try {
        const data = await adminService.getUser(id);
        setUser(data);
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
    setUser(null);
    load();
  }, [load]);

  const canModerate = Boolean(
    user && user.role !== 'ADMIN' && user.id !== currentUser?.id,
  );
  const suspending = user?.status === 'ACTIVE';

  const openStatusDialog = () => {
    setReason('');
    setDialogError(null);
    setDialogOpen(true);
  };

  const handleStatusChange = async () => {
    if (!user || busy) return;
    const trimmed = reason.trim();
    if (suspending && trimmed.length < 3) {
      setDialogError('Add a short reason for suspending this account (at least 3 characters).');
      return;
    }
    setBusy(true);
    setDialogError(null);
    try {
      await adminService.updateUserStatus(user.id, {
        status: suspending ? 'SUSPENDED' : 'ACTIVE',
        ...(trimmed ? { reason: trimmed } : {}),
      });
      setDialogOpen(false);
      toast.success(
        suspending ? 'User account suspended and signed out.' : 'User account reactivated.',
      );
      await load({ silent: true });
    } catch (error) {
      setDialogError(getApiError(error).message || 'This account update could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const handleReactivate = async () => {
    if (!user || busy) return;
    setBusy(true);
    try {
      await adminService.updateUserStatus(user.id, { status: 'ACTIVE' });
      setConfirmOpen(false);
      toast.success('User account reactivated.');
      await load({ silent: true });
    } catch (error) {
      toast.error(getApiError(error).message || 'This account update could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  if (status === 'loading') return <PageLoader label="Loading user…" />;

  if (status === 'error') {
    const notFound = loadError?.status === 404;
    return (
      <div>
        <Link
          to="/admin/users"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:text-brand-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          All users
        </Link>
        {notFound ? (
          <EmptyState
            className="mt-5"
            icon={UserRound}
            title="User not found"
            description="This account does not exist or may have been removed."
            action={
              <Link to="/admin/users" className={buttonClasses()}>
                Back to users
              </Link>
            }
          />
        ) : (
          <AdminErrorState
            className="mt-5"
            title="We couldn't load this user"
            error={loadError}
            onRetry={() => load()}
          />
        )}
      </div>
    );
  }

  if (!user) return null;
  const counts = user._count || {};
  const sellerProfile = user.salespersonProfile;

  return (
    <div className="space-y-5">
      <Link
        to="/admin/users"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:text-brand-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All users
      </Link>

      <AdminPageHeader
        eyebrow="User account"
        title={user.fullName}
        description={user.email}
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
            {canModerate && suspending ? (
              <Button variant="outlineDanger" size="sm" onClick={openStatusDialog}>
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                Suspend account
              </Button>
            ) : null}
            {canModerate && !suspending ? (
              <Button size="sm" onClick={() => setConfirmOpen(true)}>
                Reactivate account
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <RoleBadge role={user.role} />
        <AdminStatusBadge status={user.status} />
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
          {ROLE_LABELS[user.role] || user.role}
        </span>
      </div>

      {!canModerate ? (
        <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600">
          {user.role === 'ADMIN'
            ? 'Administrator accounts cannot be suspended through this workspace.'
            : 'You cannot change the status of your own account.'}
        </p>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
        <h2 className="text-lg font-extrabold tracking-tight text-slate-900">Account details</h2>
        <AdminDetailGrid className="mt-4">
          <AdminDetailItem label="Email">{user.email}</AdminDetailItem>
          <AdminDetailItem label="Phone">{user.phone || '—'}</AdminDetailItem>
          <AdminDetailItem label="Role">{ROLE_LABELS[user.role] || user.role}</AdminDetailItem>
          <AdminDetailItem label="Account status">
            <AdminStatusBadge status={user.status} />
          </AdminDetailItem>
          <AdminDetailItem label="Joined">{formatDateTime(user.createdAt)}</AdminDetailItem>
          <AdminDetailItem label="Last sign in">
            {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'Never'}
          </AdminDetailItem>
          <AdminDetailItem label="Updated">{formatDateTime(user.updatedAt)}</AdminDetailItem>
          <AdminDetailItem label="User ID">{user.id}</AdminDetailItem>
        </AdminDetailGrid>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
        <h2 className="text-lg font-extrabold tracking-tight text-slate-900">Activity totals</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Orders as buyer', counts.buyerOrders],
            ['Orders as seller', counts.sellerOrders],
            ['Products listed', counts.products],
            ['Reviews written', counts.reviewsWritten],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">{Number(value) || 0}</p>
            </div>
          ))}
        </div>
      </section>

      {sellerProfile ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-slate-900">Seller profile</h2>
              <p className="mt-1 text-sm text-slate-600">{sellerProfile.businessName}</p>
            </div>
            <Link
              to={`/admin/sellers/${sellerProfile.id}`}
              className={buttonClasses({ variant: 'secondary', size: 'sm' })}
            >
              Open seller application
            </Link>
          </div>
          <AdminDetailGrid className="mt-4">
            <AdminDetailItem label="Business name">{sellerProfile.businessName}</AdminDetailItem>
            <AdminDetailItem label="Status">
              <AdminStatusBadge
                status={sellerProfile.status}
                label={SALESPERSON_STATUS_LABELS[sellerProfile.status] || sellerProfile.status}
              />
            </AdminDetailItem>
            <AdminDetailItem label="City">{sellerProfile.city || '—'}</AdminDetailItem>
            <AdminDetailItem label="Business phone">{sellerProfile.phone || '—'}</AdminDetailItem>
            <AdminDetailItem label="Approved">
              {sellerProfile.approvedAt ? formatDateTime(sellerProfile.approvedAt) : 'Not approved'}
            </AdminDetailItem>
            <AdminDetailItem label="Profile created">
              {formatDate(sellerProfile.createdAt)}
            </AdminDetailItem>
          </AdminDetailGrid>
        </section>
      ) : null}

      <Modal
        open={dialogOpen}
        title={suspending ? 'Suspend this account?' : 'Reactivate this account?'}
        description={
          suspending
            ? 'The user will be signed out immediately and will not be able to sign in until reactivated.'
            : 'The user will be able to sign in again.'
        }
        onClose={() => {
          if (!busy) setDialogOpen(false);
        }}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            handleStatusChange();
          }}
          noValidate
        >
          {dialogError ? (
            <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {dialogError}
            </p>
          ) : null}
          <label htmlFor="admin-user-status-reason" className="block text-sm font-semibold text-slate-800">
            Reason {suspending ? <span className="text-red-500">*</span> : <span className="text-xs font-normal text-slate-400">Optional</span>}
          </label>
          <textarea
            id="admin-user-status-reason"
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            disabled={busy}
            placeholder={suspending ? 'Explain why this account is being suspended.' : 'Optional note for the audit log.'}
            className="mt-1.5 block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
          />
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDialogOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={suspending ? 'danger' : 'primary'}
              loading={busy}
              loadingText="Updating…"
            >
              {suspending ? 'Suspend account' : 'Reactivate account'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        title="Reactivate this account?"
        description={`${user.fullName} will be able to sign in again.`}
        confirmLabel="Reactivate account"
        tone="primary"
        loading={busy}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleReactivate}
      />
    </div>
  );
}
