import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Package,
  Receipt,
  RefreshCw,
  Star,
  Wallet,
} from 'lucide-react';
import Alert from '../components/ui/Alert';
import Button, { buttonClasses } from '../components/ui/Button';
import { PageLoader } from '../components/ui/Loading';
import { OrderStatusBadge, PaymentStatusBadge } from '../components/customer/StatusBadges';
import { ProductStatusBadge, SellerApprovalNotice, SellerStatCard } from '../components/seller/SellerUI';
import { getApiError } from '../lib/errors';
import { formatDateTime } from '../lib/format';
import { formatPrice } from '../lib/marketplace';
import { PRODUCT_STATUSES } from '../lib/seller';
import { useRealtimeEvent } from '../lib/useRealtime';
import { sellerService } from '../services/sellerService';

function formatCount(value) {
  return Number(value) || 0;
}

export default function SellerDashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchDashboard = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    else {
      setStatus('loading');
      setLoadError(null);
    }
    try {
      const data = await sellerService.getDashboard();
      setDashboard(data);
      setStatus('ready');
      setLoadError(null);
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
    fetchDashboard();
  }, [fetchDashboard]);

  useRealtimeEvent('order:status-updated', () => fetchDashboard({ silent: true }));
  useRealtimeEvent('order:payment-updated', () => fetchDashboard({ silent: true }));
  useRealtimeEvent('realtime:connected', () => fetchDashboard({ silent: true }));

  if (status === 'loading') {
    return <PageLoader label="Loading your seller dashboard…" />;
  }

  if (status === 'error') {
    return (
      <Alert variant="error" title="We couldn't load your dashboard">
        {loadError?.message || 'Please try again.'}
        <div className="mt-3">
          <Button variant="secondary" size="sm" onClick={() => fetchDashboard()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Try again
          </Button>
        </div>
      </Alert>
    );
  }

  if (!dashboard) return null;

  const profile = dashboard.profile || {};
  const products = dashboard.products || {};
  const orders = dashboard.orders || {};
  const earnings = dashboard.earnings || {};
  const reviews = dashboard.reviews || {};
  const recentOrders = Array.isArray(dashboard.recentOrders) ? dashboard.recentOrders : [];
  const byStatus = products.byStatus || {};
  const approved = profile.status === 'APPROVED';
  const businessName = profile.businessName || 'Your store';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">
            Seller workspace
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            {businessName}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
            Live sales, earnings and inventory for your store. Data comes straight from your seller
            account.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => fetchDashboard({ silent: true })}
            loading={refreshing}
            loadingText="Refreshing…"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
          {approved ? (
            <Link to="/seller/products/new" className={buttonClasses({ size: 'sm' })}>
              Add product
            </Link>
          ) : null}
        </div>
      </div>

      {!approved ? <SellerApprovalNotice profile={profile} /> : null}

      {approved ? (
        <>
          <section aria-label="Sales summary" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SellerStatCard
              label="Net earnings"
              value={formatPrice(earnings.netEarnings)}
              hint={`${formatCount(orders.delivered)} delivered order${formatCount(orders.delivered) === 1 ? '' : 's'}`}
              icon={Wallet}
              tone="emerald"
            />
            <SellerStatCard
              label="Pending earnings"
              value={formatPrice(earnings.pendingEarnings)}
              hint={`${formatCount(orders.active)} active order${formatCount(orders.active) === 1 ? '' : 's'}`}
              icon={Receipt}
              tone="amber"
            />
            <SellerStatCard
              label="Products"
              value={formatCount(products.total)}
              hint={`${formatCount(byStatus.APPROVED)} approved · ${formatCount(byStatus.PENDING)} in review`}
              icon={Package}
              tone="brand"
            />
            <SellerStatCard
              label="Units sold"
              value={formatCount(products.unitsSold)}
              hint={`${formatCount(products.stockOnHand)} unit${formatCount(products.stockOnHand) === 1 ? '' : 's'} in stock`}
              icon={BarChart3}
              tone="sky"
            />
          </section>

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
            <section
              aria-labelledby="seller-recent-orders"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="seller-recent-orders"
                  className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900"
                >
                  <Receipt className="h-5 w-5 text-brand-700" aria-hidden="true" />
                  Recent orders
                </h2>
                <Link
                  to="/seller/orders"
                  className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:text-brand-900"
                >
                  View all orders
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {recentOrders.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
                  No orders yet. New orders will appear here as soon as a customer checks out.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100">
                  {recentOrders.map((order) => (
                    <li key={order.id} className="py-3 first:pt-0 last:pb-0">
                      <Link
                        to={`/seller/orders/${order.id}`}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-1 py-1 transition-colors hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-slate-900">{order.orderNumber}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {formatDateTime(order.createdAt)}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <OrderStatusBadge status={order.status} />
                            <PaymentStatusBadge status={order.paymentStatus} />
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-extrabold text-slate-900">
                            {formatPrice(order.total)}
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-emerald-700">
                            You earn {formatPrice(order.sellerEarning)}
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="space-y-4">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
                <h2 className="text-base font-extrabold text-slate-900">Product statistics</h2>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Total views</dt>
                    <dd className="font-semibold text-slate-900">{formatCount(products.totalViews)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Wishlist saves</dt>
                    <dd className="font-semibold text-slate-900">
                      {formatCount(products.totalWishlistAdds)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Units sold</dt>
                    <dd className="font-semibold text-slate-900">{formatCount(products.unitsSold)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Stock on hand</dt>
                    <dd className="font-semibold text-slate-900">
                      {formatCount(products.stockOnHand)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <Star className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                      Average rating
                    </dt>
                    <dd className="font-semibold text-slate-900">
                      {Number(reviews.averageRating) > 0
                        ? `${Number(reviews.averageRating).toFixed(1)} (${formatCount(reviews.count)})`
                        : 'No reviews yet'}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Listings by status
                  </h3>
                  <ul className="mt-2 space-y-1.5">
                    {PRODUCT_STATUSES.map((productStatus) => (
                      <li
                        key={productStatus}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <ProductStatusBadge status={productStatus} />
                        <span className="font-bold text-slate-800">
                          {formatCount(byStatus[productStatus])}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
                <h2 className="text-base font-extrabold text-slate-900">Earnings summary</h2>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Completed sales</dt>
                    <dd className="font-semibold text-slate-900">
                      {formatPrice(earnings.deliveredSales)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Platform commission</dt>
                    <dd className="font-semibold text-slate-900">
                      {formatPrice(earnings.platformCommission)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
                    <dt className="font-semibold text-slate-700">Net earnings</dt>
                    <dd className="font-extrabold text-emerald-700">
                      {formatPrice(earnings.netEarnings)}
                    </dd>
                  </div>
                </dl>
                <Link
                  to="/seller/earnings"
                  className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:text-brand-900"
                >
                  Open earnings report
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </section>
            </div>
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="text-base font-extrabold text-slate-900">Quick links</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link to="/seller/products" className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
                <Package className="h-3.5 w-3.5" aria-hidden="true" />
                Manage products
              </Link>
              <Link to="/seller/orders" className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
                <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                Fulfill orders
              </Link>
              <Link to="/seller/earnings" className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
                <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                Earnings
              </Link>
              <Link to="/seller/messages" className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
                Customer messages
              </Link>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
