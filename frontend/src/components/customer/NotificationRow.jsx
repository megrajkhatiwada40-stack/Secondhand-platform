import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Check,
  CreditCard,
  MessageCircle,
  Package,
  RotateCcw,
  ShieldCheck,
  Star,
} from 'lucide-react';
import Button from '../ui/Button';
import { cx } from '../../lib/cx';
import { formatDateTime } from '../../lib/format';

function iconForType(type) {
  switch (type) {
    case 'ORDER_CREATED':
    case 'ORDER_STATUS_CHANGED':
    case 'ORDER_CANCELLED':
    case 'RETURN_UPDATED':
      return Package;
    case 'PAYMENT_RECEIVED':
    case 'PAYMENT_FAILED':
    case 'REFUND_UPDATED':
      return CreditCard;
    case 'MESSAGE_RECEIVED':
      return MessageCircle;
    case 'REVIEW_MODERATED':
      return Star;
    case 'ACCOUNT_APPROVED':
    case 'ACCOUNT_REJECTED':
    case 'ACCOUNT_SUSPENDED':
    case 'ACCOUNT_REACTIVATED':
      return ShieldCheck;
    default:
      return Bell;
  }
}

export function getNotificationLink(notification, basePath = '/account') {
  const data = notification?.data || {};
  if (basePath === '/admin') {
    if (data.orderId) return { to: `/admin/orders/${data.orderId}`, label: 'View order' };
    if (data.productId) return { to: `/admin/products/${data.productId}`, label: 'View product' };
    if (data.salespersonProfileId) {
      return { to: `/admin/sellers/${data.salespersonProfileId}`, label: 'View seller' };
    }
    if (data.reportId) return { to: '/admin/reports', label: 'View reports' };
    if (data.userId) return { to: `/admin/users/${data.userId}`, label: 'View user' };
    return null;
  }
  if (data.orderId) return { to: `${basePath}/orders/${data.orderId}`, label: 'View order' };
  if (data.conversationId) {
    return { to: `${basePath}/messages/${data.conversationId}`, label: 'Open conversation' };
  }
  if (data.productId) return { to: `/products/${data.productId}`, label: 'View product' };
  return null;
}

export default function NotificationRow({
  notification,
  onMarkRead,
  busy = false,
  className = '',
  basePath = '/account',
}) {
  const Icon = iconForType(notification.type);
  const link = getNotificationLink(notification, basePath);
  const unread = !notification.isRead;

  return (
    <li
      className={cx(
        'flex items-start gap-3 px-4 py-3.5 sm:px-5',
        unread ? 'bg-brand-50/40' : '',
        className,
      )}
    >
      <span
        className={cx(
          'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
          unread ? 'bg-brand-100 text-brand-800' : 'bg-slate-100 text-slate-500',
        )}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <p className={cx('text-sm', unread ? 'font-bold text-slate-900' : 'font-semibold text-slate-700')}>
            {notification.title}
            {unread ? (
              <span className="ml-2 inline-block h-2 w-2 rounded-full bg-accent-500 align-middle" aria-label="Unread" />
            ) : null}
          </p>
          <time
            dateTime={notification.createdAt}
            className="shrink-0 text-[11px] font-medium text-slate-400"
          >
            {formatDateTime(notification.createdAt)}
          </time>
        </div>
        {notification.body ? (
          <p className="mt-1 text-sm leading-relaxed text-slate-600">{notification.body}</p>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {link ? (
            <Link
              to={link.to}
              className="inline-flex items-center gap-1 rounded-lg text-xs font-bold text-brand-700 hover:text-brand-900"
            >
              {link.label}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
          {unread && onMarkRead ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onMarkRead(notification)}
              loading={busy}
              loadingText="Marking…"
              aria-label={`Mark "${notification.title}" as read`}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Mark as read
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  );
}
