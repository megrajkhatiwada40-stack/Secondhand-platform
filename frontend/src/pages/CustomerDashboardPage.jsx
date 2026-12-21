import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Heart,
  MapPin,
  MessageCircle,
  Package,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  Store,
  Wallet,
} from 'lucide-react';
import Avatar from '../components/ui/Avatar';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Loading';
import { useToast } from '../components/ui/ToastProvider';
import NotificationRow from '../components/customer/NotificationRow';
import OrderCard from '../components/customer/OrderCard';
import { getApiError } from '../lib/errors';
import { formatDate } from '../lib/format';
import { formatPrice } from '../lib/marketplace';
import { ACTIVE_ORDER_STATUSES } from '../lib/orders';
import { useRealtimeEvent } from '../lib/useRealtime';
import { customerService } from '../services/customerService';
import { useAuthStore } from '../store/authStore';
import { useNotificationStore } from '../store/notificationStore';

const QUICK_LINKS = [
  { to: '/account/orders', label: 'My orders', description: 'Track and manage purchases', icon: Package },
  { to: '/account/addresses', label: 'Addresses', description: 'Add or edit delivery places', icon: MapPin },
  { to: '/account/messages', label: 'Messages', description: 'Chat with salespeople', icon: MessageCircle },
  { to: '/account/notifications', label: 'Notifications', description: 'Order and payment updates', icon: Bell },
  { to: '/cart', label: 'Cart', description: 'Review items before checkout', icon: ShoppingCart },
  { to: '/wishlist', label: 'Wishlist', description: 'Saved items you love', icon: Heart },
];

function StatCard({ icon: Icon, label, value, hint, accent = 'brand' }) {
  const tone =
    accent === 'emerald'
      ? 'bg-emerald-50 text-emerald-700'
      : accent === 'amber'
        ? 'bg-amber-50 text-amber-700'
        : accent === 'sky'
          ? 'bg-sky-50 text-sky-700'
          : 'bg-brand-50 text-brand-700';
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading dashboard" className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="mt-3 h-4 w-72 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-4 h-7 w-28" />
            <Skeleton className="mt-2 h-3 w-20" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
        <div className="space-y-3">
          <Skeleton className="h-5 w-36" />
          {Array.from({ length: 2 }).map((_, index) => (
            <div key={index} className="h-36 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="mt-4 h-3 w-56" />
            </div>
          ))}
        </div>
        <div className="space-y-3">
          <Skeleton className="h-5 w-36" />
          <div className="h-56 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="mt-3 h-3 w-full" />
          </div>
        </div>
      </div>
      <span className="sr-only">Loading your dashboard…</span>
    </div>
  );
}

export default function CustomerDashboardPage() {
  const toast = useToast();
  const user = useAuthStore((state) => state.user);

  const notifications = useNotificationStore((state) => state.items);
  const notificationsLoading = useNotificationStore((state) => state.loading);
  const notificationsError = useNotificationStore((state) => state.error);
  const loadNotifications = useNotificationStore((state) => state.load);
  const markNotificationRead = useNotificationStore((state) => state.markRead);

  const [orders, setOrders] = useState([]);
  const [ordersMeta, setOrdersMeta] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [markingId, setMarkingId] = useState(null);
  const requestRef = useRef(0);

  const fetchOrders = useCallback(async ({ silent = false } = {}) => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    if (!silent) {
      setStatus('loading');
      setLoadError(null);
    }
    try {
      const { items, meta } = await customerService.getOrders({ limit: 100 });
      if (requestRef.current !== requestId) return;
      setOrders(items);
      setOrdersMeta(meta);
      setStatus('ready');
    } catch (error) {
      if (requestRef.current !== requestId) return;
      if (silent) {
        toast.error(getApiError(error).message);
      } else {
        setLoadError(getApiError(error));
        setStatus('error');
      }
    }
  }, [toast]);

  useEffect(() => {
    fetchOrders();
    loadNotifications({ force: true });
  }, [fetchOrders, loadNotifications]);

  useRealtimeEvent('order:status-updated', () => fetchOrders({ silent: true }));
  useRealtimeEvent('order:payment-updated', () => fetchOrders({ silent: true }));
  useRealtimeEvent('realtime:connected', () => {
    fetchOrders({ silent: true });
    loadNotifications({ force: true });
  });

  const stats = useMemo(() => {
    const list = Array.isArray(orders) ? orders : [];
    const totalOrders = Number(ordersMeta?.total) || list.length;
    const pendingOrders = list.filter((order) => ACTIVE_ORDER_STATUSES.includes(order.status)).length;
    const deliveredOrders = list.filter((order) => order.status === 'DELIVERED').length;
    const countable = list.filter(
      (order) => !['CANCELLED', 'RETURNED', 'REFUNDED'].includes(order.status),
    );
    const totalPurchases = countable.reduce((sum, order) => sum + (Number(order.total) || 0), 0);
    return { totalOrders, pendingOrders, deliveredOrders, totalPurchases, countedOrders: countable.length };
  }, [orders, ordersMeta]);

  const recentOrders = useMemo(() => (Array.isArray(orders) ? orders.slice(0, 4) : []), [orders]);
  const recentNotifications = useMemo(
    () => (Array.isArray(notifications) ? notifications.slice(0, 5) : []),
    [notifications],
  );

  const handleMarkRead = async (notification) => {
    if (markingId) return;
    setMarkingId(notification.id);
    try {
      await markNotificationRead(notification.id);
    } catch (error) {
      toast.error(getApiError(error).message);
    } finally {
      setMarkingId(null);
    }
  };

  if (status === 'loading') {
    return <DashboardSkeleton />;
  }

  if (status === 'error') {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
        <h1 className="text-xl font-bold text-slate-900">We couldn&apos;t load your dashboard</h1>
        <p className="mt-2 text-sm text-slate-600">{loadError?.message || 'Please try again.'}</p>
        <Button variant="secondary" className="mt-5" onClick={() => fetchOrders()}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-brand-950 p-6 text-white shadow-lift sm:p-7">
        <div
          className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-brand-500/25 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar
              size="lg"
              name={user?.fullName}
              src={user?.avatarUrl}
              className="ring-4 ring-white/15"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-300">
                Customer dashboard
              </p>
              <h1 className="mt-1 break-words text-2xl font-extrabold tracking-tight sm:text-3xl">
                Welcome back, {user?.fullName?.split(' ')[0] || 'there'}
              </h1>
              <p className="mt-1 break-all text-sm text-brand-100/75">{user?.email}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/account/profile"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-brand-800 shadow-sm transition-colors hover:bg-brand-50"
            >
              Edit profile
            </Link>
            <Link
              to="/products"
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              Start shopping
            </Link>
          </div>
        </div>
      </section>

      <section aria-label="Purchase overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Wallet}
          label="Total purchases"
          value={formatPrice(stats.totalPurchases)}
          hint={`${stats.countedOrders} active or completed order${stats.countedOrders === 1 ? '' : 's'}`}
        />
        <StatCard
          icon={Clock}
          label="Pending orders"
          value={stats.pendingOrders}
          hint="Orders still in progress"
          accent="amber"
        />
        <StatCard
          icon={CheckCircle2}
          label="Delivered orders"
          value={stats.deliveredOrders}
          hint="Completed purchases"
          accent="emerald"
        />
        <StatCard
          icon={ShoppingBag}
          label="All orders"
          value={stats.totalOrders}
          hint="Placed with your account"
          accent="sky"
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)] lg:items-start">
        <div className="space-y-6">
          <section aria-labelledby="recent-orders-heading">
            <div className="flex items-center justify-between gap-3">
              <h2 id="recent-orders-heading" className="text-lg font-extrabold tracking-tight text-slate-900">
                Recent orders
              </h2>
              <Link
                to="/account/orders"
                className="inline-flex items-center gap-1 text-sm font-bold text-brand-700 hover:text-brand-900"
              >
                View all orders
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            {recentOrders.length === 0 ? (
              <EmptyState
                className="mt-4"
                icon={Package}
                title="No orders yet"
                description="When you place an order, you can track its delivery here."
                action={
                  <Link
                    to="/products"
                    className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
                  >
                    <Store className="h-4 w-4" aria-hidden="true" />
                    Browse products
                  </Link>
                }
              />
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {recentOrders.map((order) => (
                  <OrderCard key={order.id} order={order} compact />
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="quick-nav-heading">
            <h2 id="quick-nav-heading" className="text-lg font-extrabold tracking-tight text-slate-900">
              Quick navigation
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {QUICK_LINKS.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card transition-colors hover:border-brand-200 hover:bg-brand-50/40"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 group-hover:bg-brand-100">
                    <item.icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-slate-900">{item.label}</span>
                    <span className="block text-xs text-slate-500">{item.description}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 group-hover:text-brand-700" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <section aria-labelledby="profile-summary-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex items-center justify-between gap-3">
              <h2 id="profile-summary-heading" className="text-base font-extrabold tracking-tight text-slate-900">
                Profile information
              </h2>
              <Link to="/account/profile" className="text-xs font-bold text-brand-700 hover:text-brand-900">
                Manage
              </Link>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">Full name</dt>
                <dd className="mt-0.5 break-words font-semibold text-slate-900">{user?.fullName || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">Email</dt>
                <dd className="mt-0.5 break-all font-medium text-slate-700">{user?.email || '—'}</dd>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">Phone</dt>
                  <dd className="mt-0.5 font-medium text-slate-700">{user?.phone || 'Not added'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">Member since</dt>
                  <dd className="mt-0.5 font-medium text-slate-700">{formatDate(user?.createdAt)}</dd>
                </div>
              </div>
            </dl>
          </section>

          <section
            aria-labelledby="recent-notifications-heading"
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <h2 id="recent-notifications-heading" className="text-base font-extrabold tracking-tight text-slate-900">
                Recent notifications
              </h2>
              <Link
                to="/account/notifications"
                className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:text-brand-900"
              >
                View all
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            {notificationsLoading && recentNotifications.length === 0 ? (
              <div className="space-y-3 p-5" role="status" aria-label="Loading notifications">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            ) : notificationsError && recentNotifications.length === 0 ? (
              <div className="p-5 text-sm text-slate-600">
                {notificationsError.message || 'Notifications could not be loaded.'}
                <button
                  type="button"
                  onClick={() => loadNotifications({ force: true })}
                  className="ml-2 font-bold text-brand-700 underline underline-offset-2"
                >
                  Retry
                </button>
              </div>
            ) : recentNotifications.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                No notifications yet. Order updates will show up here.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentNotifications.map((notification) => (
                  <NotificationRow
                    key={notification.id}
                    notification={notification}
                    onMarkRead={handleMarkRead}
                    busy={markingId === notification.id}
                  />
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
