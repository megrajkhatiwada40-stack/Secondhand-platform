import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Info, RefreshCw, Wallet } from 'lucide-react';
import Alert from '../components/ui/Alert';
import Button, { buttonClasses } from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { PageLoader } from '../components/ui/Loading';
import { OrderStatusBadge, PaymentStatusBadge } from '../components/customer/StatusBadges';
import { SellerApprovalNotice, SellerStatCard } from '../components/seller/SellerUI';
import { getApiError } from '../lib/errors';
import { formatDateTime } from '../lib/format';
import { formatPrice } from '../lib/marketplace';
import { ORDER_STATUS_LABELS } from '../lib/orders';
import { sellerService } from '../services/sellerService';

export default function SellerEarningsPage() {
  const [profile, setProfile] = useState(null);
  const [earnings, setEarnings] = useState(null);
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
      const profileData = await sellerService.getProfile();
      setProfile(profileData);
      if (profileData?.status !== 'APPROVED') {
        setStatus('gated');
        return;
      }
      const data = await sellerService.getEarnings();
      setEarnings(data);
      setStatus('ready');
    } catch (error) {
      setLoadError(getApiError(error));
      setStatus('error');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (status === 'loading') return <PageLoader label="Loading earnings…" />;

  if (status === 'gated') return <SellerApprovalNotice profile={profile} />;

  if (status === 'error') {
    return (
      <Alert variant="error" title="We couldn't load your earnings">
        {loadError?.message || 'Please try again.'}
        <div className="mt-3">
          <Button variant="secondary" size="sm" onClick={() => load()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Try again
          </Button>
        </div>
      </Alert>
    );
  }

  if (!earnings) return null;

  const summary = earnings.summary || {};
  const transactions = Array.isArray(earnings.transactions) ? earnings.transactions : [];
  const ordersByStatus = earnings.ordersByStatus || {};

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Payouts</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Earnings
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
            Commission and net earnings for delivered orders, plus pending amounts for orders still
            in progress.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => load({ silent: true })}
          loading={refreshing}
          loadingText="Refreshing…"
          className="self-start sm:self-auto"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </Button>
      </div>

      <section aria-label="Earnings summary" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SellerStatCard
          label="Completed sales"
          value={formatPrice(summary.deliveredSales)}
          hint={`${Number(summary.deliveredOrders) || 0} delivered order${Number(summary.deliveredOrders) === 1 ? '' : 's'}`}
          icon={Wallet}
          tone="emerald"
        />
        <SellerStatCard
          label="Platform commission"
          value={formatPrice(summary.commissions)}
          hint="Deducted from delivered product subtotals"
          icon={BarChart3}
          tone="slate"
        />
        <SellerStatCard
          label="Net earnings"
          value={formatPrice(summary.netEarnings)}
          hint="After commission on delivered orders"
          icon={Wallet}
          tone="emerald"
        />
        <SellerStatCard
          label="Pending earnings"
          value={formatPrice(summary.pendingEarnings)}
          hint={`${Number(summary.pendingOrders) || 0} order${Number(summary.pendingOrders) === 1 ? '' : 's'} in progress`}
          icon={BarChart3}
          tone="amber"
        />
      </section>

      <Alert variant="info" title="How payouts work">
        <span className="inline-flex items-start gap-1.5">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Net earnings become available after orders are delivered. The platform handles refunds,
          commissions and payouts. There is no seller payout request endpoint, so payout timing is
          managed by an administrator.
        </span>
      </Alert>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
        <h2 className="text-base font-extrabold text-slate-900">Orders by status</h2>
        {Object.keys(ordersByStatus).length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No orders yet.</p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-2">
            {Object.entries(ordersByStatus).map(([orderStatus, count]) => (
              <li
                key={orderStatus}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1"
              >
                <OrderStatusBadge status={orderStatus} />
                <span className="text-xs font-bold text-slate-800">{Number(count) || 0}</span>
                <span className="sr-only">{ORDER_STATUS_LABELS[orderStatus] || orderStatus}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Earnings transactions</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              The latest {transactions.length} order{transactions.length === 1 ? '' : 's'} for your store.
            </p>
          </div>
          <Link
            to="/seller/orders"
            className={buttonClasses({ variant: 'secondary', size: 'sm' })}
          >
            View orders
          </Link>
        </div>

        {transactions.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={Wallet}
              title="No earnings yet"
              description="Completed orders will appear here with their commission and net earning."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">Order</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Payment</th>
                  <th scope="col" className="px-3 py-3 text-right font-semibold">Subtotal</th>
                  <th scope="col" className="px-3 py-3 text-right font-semibold">Commission</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">You earn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((transaction) => (
                  <tr key={transaction.orderId} className="align-top">
                    <td className="px-5 py-3">
                      <Link
                        to={`/seller/orders/${transaction.orderId}`}
                        className="font-bold text-brand-700 hover:text-brand-900"
                      >
                        {transaction.orderNumber}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {formatDateTime(transaction.createdAt)}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <OrderStatusBadge status={transaction.status} />
                    </td>
                    <td className="px-3 py-3">
                      <PaymentStatusBadge status={transaction.paymentStatus} />
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-900">
                      {formatPrice(transaction.subtotal)}
                    </td>
                    <td className="px-3 py-3 text-right text-slate-700">
                      − {formatPrice(transaction.commissionAmount)}
                      <span className="ml-1 text-[10px] text-slate-400">
                        {Math.round(Number(transaction.commissionRate) * 100)}%
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right font-extrabold text-emerald-700">
                      {formatPrice(transaction.sellerEarning)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
