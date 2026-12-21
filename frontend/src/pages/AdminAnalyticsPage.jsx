import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Eye,
  Heart,
  Package,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Users,
  Wallet,
} from 'lucide-react';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { PageLoader } from '../components/ui/Loading';
import { AdminErrorState, AdminPageHeader, AdminStatCard } from '../components/admin/AdminUI';
import { buildAdminAnalytics, formatPercent } from '../lib/admin';
import { getApiError } from '../lib/errors';
import { formatPrice } from '../lib/marketplace';
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
} from '../lib/orders';
import { PRODUCT_STATUSES, PRODUCT_STATUS_LABELS } from '../lib/seller';
import { adminService } from '../services/adminService';

const SAMPLE_LIMIT = 100;

function StatusBar({ label, count, total, tone = 'bg-brand-600' }) {
  const percent = total > 0 ? Math.round((count / total) * 1000) / 10 : 0;
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-700">{label}</span>
        <span className="text-slate-500">
          {count} · {percent}%
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        <div
          className={`h-full rounded-full ${tone}`}
          style={{ width: `${Math.min(100, percent)}%` }}
        />
      </div>
    </div>
  );
}

export default function AdminAnalyticsPage() {
  const [stats, setStats] = useState(null);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [salespeople, setSalespeople] = useState([]);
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
      const [statsData, orderResult, productResult, sellerResult] = await Promise.all([
        adminService.getStats(),
        adminService.getOrders({ limit: SAMPLE_LIMIT }),
        adminService.getProducts({ limit: SAMPLE_LIMIT }),
        adminService.getSalespeople({ limit: SAMPLE_LIMIT }),
      ]);
      setStats(statsData);
      setOrders(orderResult.items || []);
      setProducts(productResult.items || []);
      setSalespeople(sellerResult.items || []);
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

  const analytics = useMemo(
    () => buildAdminAnalytics({ orders, products, salespeople }),
    [orders, products, salespeople],
  );

  if (status === 'loading') return <PageLoader label="Building analytics…" />;
  if (status === 'error') {
    return (
      <AdminErrorState
        title="We couldn't load analytics"
        error={loadError}
        onRetry={() => load()}
      />
    );
  }

  const revenue = stats?.revenue || {};
  const orderTotals = stats?.orders || {};
  const productTotals = stats?.products || {};
  const userTotals = stats?.users || {};
  const orderSampleTotal = analytics.orderSummary.totalOrders;
  const productSampleTotal = analytics.productSummary.totalProducts;
  const topProducts = analytics.productPerformance.slice(0, 10);
  const sellerRows = analytics.sellerPerformance.slice(0, 12);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Insights"
        title="Analytics"
        description="All-time platform totals plus operational breakdowns from the latest records available through the admin APIs."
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

      <Alert variant="info" title="How these numbers are calculated">
        The headline cards are all-time totals from the platform statistics endpoint. Status and
        performance breakdowns below use the latest {SAMPLE_LIMIT} orders, products and sellers
        returned by the existing list APIs, so they are a recent sample rather than a full history.
      </Alert>

      <section aria-label="All-time platform totals" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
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
          label="Total orders"
          value={Number(orderTotals.total) || 0}
          hint={`${Number(orderTotals.pendingDeliveryOrDispute) || 0} awaiting delivery, return or dispute`}
          icon={Package}
          tone="sky"
        />
        <AdminStatCard
          label="Total users"
          value={Number(userTotals.total) || 0}
          hint={`${Number(userTotals.byRole?.USER) || 0} customers · ${Number(userTotals.byRole?.SALESPERSON) || 0} sellers`}
          icon={Users}
          tone="slate"
        />
      </section>

      <section
        aria-labelledby="admin-sample-orders"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="admin-sample-orders" className="text-lg font-extrabold tracking-tight text-slate-900">
              Latest {orderSampleTotal} orders
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Recent order mix and value, excluding cancelled orders from value totals.
            </p>
          </div>
          <Link to="/admin/orders" className="text-xs font-bold text-brand-700 hover:text-brand-900">
            Open all orders
          </Link>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <AdminStatCard label="Sample orders" value={orderSampleTotal} icon={ShoppingBag} tone="brand" />
          <AdminStatCard
            label="Active orders"
            value={analytics.orderSummary.activeOrders}
            icon={RefreshCw}
            tone="sky"
          />
          <AdminStatCard
            label="Order value"
            value={formatPrice(analytics.orderSummary.orderValue)}
            hint={`Collected ${formatPrice(analytics.orderSummary.collectedValue)}`}
            icon={Wallet}
            tone="emerald"
          />
          <AdminStatCard
            label="Delivered / cancelled"
            value={`${analytics.orderSummary.deliveredOrders} / ${analytics.orderSummary.cancelledOrders}`}
            hint={`${analytics.orderSummary.disputedOrders} disputed`}
            icon={Receipt}
            tone="amber"
          />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">Orders by status</h3>
            {orderSampleTotal === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No orders have been placed yet.</p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {ORDER_STATUSES.map((value) => (
                  <StatusBar
                    key={value}
                    label={ORDER_STATUS_LABELS[value] || value}
                    count={analytics.ordersByStatus[value] || 0}
                    total={orderSampleTotal}
                    tone={
                      value === 'CANCELLED'
                        ? 'bg-red-500'
                        : value === 'DISPUTED'
                          ? 'bg-amber-500'
                          : value === 'DELIVERED'
                            ? 'bg-emerald-500'
                            : 'bg-brand-600'
                    }
                  />
                ))}
              </div>
            )}
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">Products by status</h3>
            {productSampleTotal === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No products have been listed yet.</p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {PRODUCT_STATUSES.map((value) => (
                  <StatusBar
                    key={value}
                    label={PRODUCT_STATUS_LABELS[value] || value}
                    count={analytics.productsByStatus[value] || 0}
                    total={productSampleTotal}
                    tone={
                      value === 'APPROVED'
                        ? 'bg-emerald-500'
                        : value === 'PENDING'
                          ? 'bg-amber-500'
                          : value === 'REJECTED'
                            ? 'bg-red-500'
                            : 'bg-brand-600'
                    }
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="admin-product-performance"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="admin-product-performance" className="text-lg font-extrabold tracking-tight text-slate-900">
              Product performance
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Top products from the latest sample, ranked by units sold then views.
            </p>
          </div>
          <Link to="/admin/products" className="text-xs font-bold text-brand-700 hover:text-brand-900">
            Moderate products
          </Link>
        </div>
        {topProducts.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No product data is available yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {topProducts.map((product) => (
              <li key={product.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <Link
                    to={`/admin/products/${product.id}`}
                    className="text-sm font-bold text-slate-900 hover:text-brand-700"
                  >
                    {product.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {product.category?.name || 'Uncategorized'} · {formatPrice(product.price)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                    {Number(product.soldCount) || 0} sold
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    {Number(product.viewsCount) || 0}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                    {Number(product.wishlistCount) || 0}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px]">
                    {PRODUCT_STATUS_LABELS[product.status] || product.status}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
        {productSampleTotal > 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            Sample totals: {analytics.productSummary.totalSold} sold ·{' '}
            {analytics.productSummary.totalViews} views ·{' '}
            {analytics.productSummary.totalWishlist} wishlist saves.
          </p>
        ) : null}
      </section>

      <section
        aria-labelledby="admin-seller-performance"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="admin-seller-performance" className="text-lg font-extrabold tracking-tight text-slate-900">
              Seller performance
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Sellers ranked by recent order value in the latest sample. Cancelled orders are
              excluded from recent value.
            </p>
          </div>
          <Link to="/admin/sellers" className="text-xs font-bold text-brand-700 hover:text-brand-900">
            Manage sellers
          </Link>
        </div>
        {sellerRows.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No seller activity in this sample"
            description="Seller performance will appear after orders are placed."
            className="mt-4"
          />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead>
                <tr className="text-[11px] uppercase tracking-wide text-slate-500">
                  <th scope="col" className="pb-2 pr-4 font-bold">Seller</th>
                  <th scope="col" className="pb-2 pr-4 font-bold">Status</th>
                  <th scope="col" className="pb-2 pr-4 text-right font-bold">Orders</th>
                  <th scope="col" className="pb-2 pr-4 text-right font-bold">Delivered</th>
                  <th scope="col" className="pb-2 pr-4 text-right font-bold">Cancelled</th>
                  <th scope="col" className="pb-2 pr-4 text-right font-bold">Recent value</th>
                  <th scope="col" className="pb-2 text-right font-bold">Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sellerRows.map((seller) => (
                  <tr key={seller.userId}>
                    <td className="py-2.5 pr-4">
                      {seller.profileId ? (
                        <Link
                          to={`/admin/sellers/${seller.profileId}`}
                          className="font-bold text-slate-900 hover:text-brand-700"
                        >
                          {seller.businessName}
                        </Link>
                      ) : (
                        <span className="font-bold text-slate-900">{seller.businessName}</span>
                      )}
                      <span className="mt-0.5 block text-xs text-slate-500">{seller.ownerName}</span>
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-600">{seller.status}</td>
                    <td className="py-2.5 pr-4 text-right font-semibold text-slate-800">{seller.recentOrders}</td>
                    <td className="py-2.5 pr-4 text-right text-slate-600">{seller.deliveredOrders}</td>
                    <td className="py-2.5 pr-4 text-right text-slate-600">{seller.cancelledOrders}</td>
                    <td className="py-2.5 pr-4 text-right font-semibold text-slate-800">
                      {formatPrice(seller.recentOrderValue)}
                    </td>
                    <td className="py-2.5 text-right text-slate-600">
                      {seller.commissionRate == null ? '—' : formatPercent(seller.commissionRate)}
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
