import { Link } from 'react-router-dom';
import { ArrowRight, CreditCard, Package, Store } from 'lucide-react';
import SafeImage from '../ui/SafeImage';
import { formatDate, formatDateTime } from '../../lib/format';
import { formatPrice } from '../../lib/marketplace';
import { getOrderItemCount, getOrderSellerName } from '../../lib/orders';
import { OrderStatusBadge, PaymentStatusBadge } from './StatusBadges';

export default function OrderCard({ order, compact = false }) {
  const items = Array.isArray(order.items) ? order.items : [];
  const previewItems = compact ? items.slice(0, 1) : items.slice(0, 2);
  const extraItems = items.length - previewItems.length;
  const itemCount = getOrderItemCount(order);

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Order</p>
          <h3 className="truncate text-sm font-extrabold text-slate-900 sm:text-base">
            <Link
              to={`/account/orders/${order.id}`}
              className="hover:text-brand-700 focus-visible:text-brand-700"
            >
              {order.orderNumber}
            </Link>
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Placed {compact ? formatDate(order.createdAt) : formatDateTime(order.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge status={order.paymentStatus} />
        </div>
      </div>

      <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
        <Store className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">Sold by {getOrderSellerName(order)}</span>
      </div>

      <ul className="mt-3 space-y-2">
        {previewItems.map((item) => {
          const image = item.imageSnapshot || item.product?.image || null;
          return (
            <li key={item.id} className="flex items-center gap-3">
              <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                {image ? (
                  <SafeImage src={image} alt={item.titleSnapshot} />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-slate-300">
                    <Package className="h-5 w-5" aria-hidden="true" />
                  </span>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-800">{item.titleSnapshot}</p>
                <p className="text-xs text-slate-500">
                  {formatPrice(item.priceSnapshot)} × {item.quantity}
                </p>
              </div>
              <p className="shrink-0 text-sm font-bold text-slate-900">
                {formatPrice(item.subtotal)}
              </p>
            </li>
          );
        })}
      </ul>
      {extraItems > 0 ? (
        <p className="mt-2 text-xs font-medium text-slate-500">
          + {extraItems} more item{extraItems === 1 ? '' : 's'}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <div className="text-sm">
          <p className="text-xs text-slate-500">
            {itemCount} item{itemCount === 1 ? '' : 's'}
            {order.paymentMethod ? ` · ${order.paymentMethod === 'COD' ? 'Cash on Delivery' : 'Online payment'}` : ''}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-base font-extrabold text-slate-900">
            <CreditCard className="h-4 w-4 text-slate-400" aria-hidden="true" />
            {formatPrice(order.total)}
          </p>
        </div>
        <Link
          to={`/account/orders/${order.id}`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          View order
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
