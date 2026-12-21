import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  ClipboardList,
  Clock,
  Package,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Star,
  Store,
  Users,
  Wallet,
} from 'lucide-react';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import { PageLoader } from '../components/ui/Loading';
import {
  AdminErrorState,
  AdminPageHeader,
  AdminStatCard,
  AdminStatusBadge,
} from '../components/admin/AdminUI';
import { OrderStatusBadge, PaymentStatusBadge } from '../components/customer/StatusBadges';
import { getApiError } from '../lib/errors';
import { formatDateTime } from '../lib/format';
import { formatPrice } from '../lib/marketplace';
import { SALESPERSON_STATUS_LABELS, getAuditActionLabel } from '../lib/admin';
import { adminService } from '../services/adminService';

export default function AdminHomePage() {
  const [stats, setStats] = useState(null);
  const [activity, setActivity] = useState([]);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    else {
      setStatus('loading');
      setLoadError(null);
    }
    try {
      const [statsData, auditData] = await Promise.all([
        adminService.getStats(),
        adminService.getAuditLogs({ limit: 5 }).catch(() => null),
      ]);
      setStats(statsData);
      setActivity(auditData?.items || []);
      setStatus('ready');
    } catch (error) {
      if (!silent) {
        setLoadError(getApiError(error));
        setStatus('error');
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (status === 'loading') return <PageLoader label="Loading platform overview…" />;
  if (status === 'error') {
    return (
      <AdminErrorState
        title="We couldn't load the platform overview"
        error={loadError}
        onRetry={() => load()}
      />
    );
  }
  if (!stats) return null;

  const users = stats.users || {};
  const salespeople = stats.salespeople || {};
  const products = stats.products || {};
  const orders = stats.orders || {};
  const revenue = stats.revenue || {};
  const refunds = stats.refunds || {};
  const moderation = stats.moderation || {};
  const recentOrders = Array.isArray(stats.recentOrders) ? stats.recentOrders : [];
  const pendingSalespeople = Array.isArray(stats.pendingSalespeople) ? stats.pendingSalespeople : [];
  const roles = users.byRole || {};
  const productStatuses = products.byStatus || {};

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Administration"
        title="Admin dashboard"
        description="Live platform totals, moderation queues and recent activity from the existing admin APIs."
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

      <section aria-label="Platform summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard
          label="Gross revenue"
          value={formatPrice(revenue.grossRevenue)}
          hint={`${Number(revenue.paidOrders) || 0} paid order${Number(revenue.paidOrders) === 1 ? '' : 's'}`}
          icon={Wallet}
          tone="emerald"
        />
        <AdminStatCard
          label="Commission earned"
          value={formatPrice(revenue.commissionEarned)}
          hint={`Seller earnings ${formatPrice(revenue.sellerEarnings)}`}
          icon={Receipt}
          tone="brand"
        />
        <AdminStatCard
          label="Orders"
          value={Number(orders.total) || 0}
          hint={`${Number(orders.pendingDeliveryOrDispute) || 0} disputed or awaiting return`}
          icon={Package}
          tone="sky"
        />
        <AdminStatCard
          label="Users"
          value={Number(users.total) || 0}
          hint={`${Number(roles.USER) || 0} customers · ${Number(roles.SALESPERSON) || 0} sellers`}
          icon={Users}
          tone="slate"
        />
        <AdminStatCard
          label="Pending seller applications"
          value={Number(salespeople.pendingApplications) || 0}
          hint={`${Number(salespeople.byStatus?.APPROVED) || 0} approved seller${Number(salespeople.byStatus?.APPROVED) === 1 ? '' : 's'}`}
          icon={Store}
          tone="amber"
        />
        <AdminStatCard
          label="Products"
          value={Number(products.total) || 0}
          hint={`${Number(productStatuses.PENDING) || 0} in review · ${Number(products.hidden) || 0} hidden`}
          icon={BadgeCheck}
          tone="brand"
        />
        <AdminStatCard
          label="Pending refunds"
          value={Number(refunds.pendingCount) || 0}
          hint={`${formatPrice(refunds.pendingAmount)} awaiting action`}
          icon={RotateCcw}
          tone="amber"
        />
        <AdminStatCard
          label="Open reports"
          value={Number(moderation.openReports) || 0}
          hint={`${Number(moderation.pendingReviews) || 0} review${Number(moderation.pendingReviews) === 1 ? '' : 's'} to moderate`}
          icon={ShieldAlert}
          tone="red"
        />
      </section>

      <section
        aria-labelledby="admin-moderation-queue"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="admin-moderation-queue"
            className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900"
          >
            <Clock className="h-5 w-5 text-brand-700" aria-hidden="true" />
            Moderation queue
          </h2>
          <Link
            to="/admin/analytics"
            className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:text-brand-900"
          >
            Open analytics
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: 'Seller applications',
              count: salespeople.pendingApplications,
              to: '/admin/sellers?status=PENDING',
              description: 'Review verification details and approve or reject.',
            },
            {
              label: 'Product listings',
              count: moderation.pendingProducts,
              to: '/admin/products?status=PENDING',
              description: 'Approve or reject listings waiting for review.',
            },
            {
              label: 'Reviews',
              count: moderation.pendingReviews,
              to: '/admin/reviews?status=PENDING',
              description: 'Publish or reject customer reviews.',
            },
            {
              label: 'Open reports',
              count: moderation.openReports,
              to: '/admin/reports?status=OPEN',
              description: 'Investigate reported products, users and orders.',
            },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="group rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition-colors hover:border-brand-300 hover:bg-brand-50/50"
            >
              <p className="text-2xl font-extrabold text-slate-900">{Number(item.count) || 0}</p>
              <p className="mt-0.5 text-sm font-bold text-slate-800">{item.label}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{item.description}</p>
              <span className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-brand-700">
                Open queue
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
        <section
          aria-labelledby="admin-recent-orders"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="admin-recent-orders"
              className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900"
            >
              <Receipt className="h-5 w-5 text-brand-700" aria-hidden="true" />
              Recent orders
            </h2>
            <Link
              to="/admin/orders"
              className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:text-brand-900"
            >
              View all orders
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          {recentOrders.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
              No orders have been placed yet.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {recentOrders.map((order) => (
                <li key={order.id} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    to={`/admin/orders/${order.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-1 py-1 transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-slate-900">{order.orderNumber}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatDateTime(order.createdAt)} · {order.buyer?.fullName || 'Customer'} →{' '}
                        {order.seller?.fullName || 'Seller'}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <OrderStatusBadge status={order.status} />
                        <PaymentStatusBadge status={order.paymentStatus} />
                      </div>
                    </div>
                    <p className="text-sm font-extrabold text-slate-900">
                      {formatPrice(order.total)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900">Seller applications</h2>
              <Link
                to="/admin/sellers?status=PENDING"
                className="text-xs font-bold text-brand-700 hover:text-brand-900"
              >
                View all
              </Link>
            </div>
            {pendingSalespeople.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-center text-xs text-slate-600">
                No seller applications are waiting for review.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {pendingSalespeople.map((profile) => (
                  <li key={profile.id} className="py-2.5 first:pt-0 last:pb-0">
                    <Link
                      to={`/admin/sellers/${profile.id}`}
                      className="flex items-center justify-between gap-3 rounded-lg px-1 py-1 transition-colors hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {profile.businessName}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {profile.city || '—'} · {profile.user?.fullName || 'Applicant'}
                        </p>
                      </div>
                      <AdminStatusBadge
                        status="PENDING"
                        label={SALESPERSON_STATUS_LABELS.PENDING}
                        className="shrink-0"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                <ClipboardList className="h-4 w-4 text-brand-700" aria-hidden="true" />
                Recent admin activity
              </h2>
              <Link
                to="/admin/audit-logs"
                className="text-xs font-bold text-brand-700 hover:text-brand-900"
              >
                Audit logs
              </Link>
            </div>
            {activity.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                No recent audit activity is available.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {activity.map((entry) => (
                  <li key={entry.id} className="border-b border-slate-100 pb-2.5 last:border-b-0 last:pb-0">
                    <p className="text-xs font-bold text-slate-800">
                      {getAuditActionLabel(entry.action)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {entry.actor?.fullName || 'System'} · {formatDateTime(entry.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {moderation.pendingProducts > 0 || refunds.pendingCount > 0 ? (
        <Alert variant="warning" title="Items need attention">
          {Number(moderation.pendingProducts) || 0} product listing
          {Number(moderation.pendingProducts) === 1 ? '' : 's'} and{' '}
          {Number(refunds.pendingCount) || 0} refund{Number(refunds.pendingCount) === 1 ? '' : 's'} are
          waiting for an admin decision.
        </Alert>
      ) : null}
    </div>
  );
}
