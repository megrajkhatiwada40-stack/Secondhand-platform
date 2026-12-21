import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Loading';
import { useToast } from '../components/ui/ToastProvider';
import NotificationRow from '../components/customer/NotificationRow';
import { getApiError } from '../lib/errors';
import { useNotificationStore } from '../store/notificationStore';

function NotificationsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading notifications"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card"
    >
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="flex items-start gap-3 border-b border-slate-100 px-5 py-4 last:border-b-0">
          <Skeleton className="h-9 w-9 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="mt-2 h-3 w-4/5" />
          </div>
        </div>
      ))}
      <span className="sr-only">Loading your notifications…</span>
    </div>
  );
}

export default function NotificationsPage() {
  const toast = useToast();
  const location = useLocation();
  const basePath = location.pathname.startsWith('/seller')
    ? '/seller'
    : location.pathname.startsWith('/admin')
      ? '/admin'
      : '/account';
  const isAdmin = basePath === '/admin';
  const items = useNotificationStore((state) => state.items);
  const unreadCount = useNotificationStore((state) => state.unreadCount);
  const loading = useNotificationStore((state) => state.loading);
  const error = useNotificationStore((state) => state.error);
  const load = useNotificationStore((state) => state.load);
  const markRead = useNotificationStore((state) => state.markRead);
  const markAllRead = useNotificationStore((state) => state.markAllRead);

  const [filter, setFilter] = useState('all');
  const [markingId, setMarkingId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  useEffect(() => {
    load({ force: true, limit: 50 });
  }, [load]);

  const visible = useMemo(
    () => (filter === 'unread' ? items.filter((item) => !item.isRead) : items),
    [items, filter],
  );

  const handleMarkRead = async (notification) => {
    if (markingId) return;
    setMarkingId(notification.id);
    try {
      await markRead(notification.id);
    } catch (markError) {
      toast.error(getApiError(markError).message);
    } finally {
      setMarkingId(null);
    }
  };

  const handleMarkAll = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await markAllRead();
      toast.success('All notifications marked as read.');
    } catch (markError) {
      toast.error(getApiError(markError).message);
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Inbox</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Notifications
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
            {isAdmin
              ? 'Admin announcements and account updates appear here in real time.'
              : 'Order updates, payment results, refund progress, reviews and messages appear here in real time.'}
            {unreadCount > 0
              ? ` You have ${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}.`
              : ' You are all caught up.'}
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={handleMarkAll}
          loading={markingAll}
          loadingText="Marking…"
          disabled={unreadCount === 0 || markingAll}
          className="shrink-0 self-start sm:self-auto"
        >
          <CheckCheck className="h-4 w-4" aria-hidden="true" />
          Mark all as read
        </Button>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm" role="tablist" aria-label="Notification filter">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            onClick={() => setFilter('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              filter === 'all' ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            All ({items.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'unread'}
            onClick={() => setFilter('unread')}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              filter === 'unread' ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Unread ({unreadCount})
          </button>
        </div>
        <button
          type="button"
          onClick={() => load({ force: true, limit: 50 })}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      <div className="mt-4">
        {loading && items.length === 0 ? <NotificationsSkeleton /> : null}

        {error && items.length === 0 && !loading ? (
          <Alert variant="error" title="We couldn't load your notifications">
            {error.message || 'Please try again.'}
            <div className="mt-3">
              <Button variant="secondary" size="sm" onClick={() => load({ force: true, limit: 50 })}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </Button>
            </div>
          </Alert>
        ) : null}

        {!loading && !error && items.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="No notifications yet"
            description={
              isAdmin
                ? 'Admin announcements and account updates will appear here.'
                : 'When your orders, payments or messages change, we will let you know here.'
            }
          />
        ) : null}

        {items.length > 0 && visible.length === 0 ? (
          <EmptyState
            icon={CheckCheck}
            title="No unread notifications"
            description="You have read all of your notifications."
            action={
              <Button variant="secondary" onClick={() => setFilter('all')}>
                View all notifications
              </Button>
            }
          />
        ) : null}

        {visible.length > 0 ? (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
            {visible.map((notification) => (
              <NotificationRow
                key={notification.id}
                notification={notification}
                onMarkRead={handleMarkRead}
                busy={markingId === notification.id}
                basePath={basePath}
              />
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
