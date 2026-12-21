import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Store,
  Trash2,
  Truck,
} from 'lucide-react';
import Alert from '../components/ui/Alert';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import Button from '../components/ui/Button';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import { PageLoader } from '../components/ui/Loading';
import SafeImage from '../components/ui/SafeImage';
import { useToast } from '../components/ui/ToastProvider';
import { getApiError } from '../lib/errors';
import {
  formatPrice,
  getConditionLabel,
  getPrimaryImage,
  getProductPath,
  getSellerName,
  getSellerPath,
} from '../lib/marketplace';
import { useMarketplaceStore } from '../store/marketplaceStore';

export default function CartPage() {
  const toast = useToast();
  const cart = useMarketplaceStore((state) => state.cart);
  const loading = useMarketplaceStore((state) => state.cartLoading);
  const error = useMarketplaceStore((state) => state.cartError);
  const loadCart = useMarketplaceStore((state) => state.loadCart);
  const updateCartItem = useMarketplaceStore((state) => state.updateCartItem);
  const removeCartItem = useMarketplaceStore((state) => state.removeCartItem);
  const clearCart = useMarketplaceStore((state) => state.clearCart);

  const [busyKey, setBusyKey] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    loadCart({ force: true });
  }, [loadCart]);

  const items = useMemo(
    () => (Array.isArray(cart?.items) ? cart.items : []),
    [cart],
  );

  const groups = useMemo(() => {
    const map = new Map();
    items.forEach((item) => {
      const sellerId = item.product?.sellerId || 'unknown';
      if (!map.has(sellerId)) {
        map.set(sellerId, {
          sellerId,
          sellerName: getSellerName(item.product),
          items: [],
        });
      }
      map.get(sellerId).items.push(item);
    });
    return Array.from(map.values());
  }, [items]);

  const summary = cart?.summary || {
    itemCount: 0,
    lineItemCount: 0,
    availableLineCount: 0,
    unavailableCount: 0,
    subtotal: 0,
    estimatedDeliveryFee: 0,
    estimatedTotal: 0,
  };

  const subtotal = Number(summary.subtotal) || 0;
  const deliveryFee = Number(summary.estimatedDeliveryFee) || 0;
  const unavailableCount = Number(summary.unavailableCount) || 0;
  const itemCount = Number(summary.itemCount) || 0;

  const handleQuantity = async (item, nextQuantity) => {
    if (busyKey) return;
    if (nextQuantity < 1 || nextQuantity > 99) return;
    setBusyKey(`qty-${item.id}`);
    try {
      await updateCartItem(item.id, nextQuantity);
    } catch (updateError) {
      toast.error(getApiError(updateError).message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemove = async (item) => {
    if (busyKey) return;
    setBusyKey(`remove-${item.id}`);
    try {
      await removeCartItem(item.id);
      toast.success(`${item.product.title} removed from your cart.`);
    } catch (removeError) {
      toast.error(getApiError(removeError).message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleClear = async () => {
    if (clearing) return;
    setClearing(true);
    try {
      await clearCart();
      setConfirmClear(false);
      toast.success('Your cart is now empty.');
    } catch (clearError) {
      toast.error(getApiError(clearError).message);
    } finally {
      setClearing(false);
    }
  };

  if (loading && !cart) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <PageLoader label="Loading your cart…" />
      </div>
    );
  }

  if (error && !cart) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Cart' }]} />
        <Alert variant="error" title="We couldn't load your cart" className="mt-6">
          {error.message || 'Please try again.'}
          <div className="mt-3">
            <Button variant="secondary" size="sm" onClick={() => loadCart({ force: true })}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </Button>
          </div>
        </Alert>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 lg:px-8 lg:py-10">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Cart' }]} />
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Almost yours</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Your cart
          </h1>
          {items.length > 0 ? (
            <p className="mt-2 text-sm text-slate-600">
              {itemCount} item{itemCount === 1 ? '' : 's'} from {groups.length} seller
              {groups.length === 1 ? '' : 's'}
            </p>
          ) : null}
        </div>
        {items.length > 0 ? (
          <Button
            variant="outlineDanger"
            size="sm"
            onClick={() => setConfirmClear(true)}
            disabled={Boolean(busyKey) || clearing}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Clear cart
          </Button>
        ) : null}
      </div>

      <div className="mt-7">
        {error ? (
          <Alert variant="error" className="mb-5">
            {error.message || 'We could not refresh your cart.'}
            <button
              type="button"
              onClick={() => loadCart({ force: true })}
              className="ml-2 font-bold underline underline-offset-2"
            >
              Retry
            </button>
          </Alert>
        ) : null}
        {loading && cart ? (
          <p className="mb-4 inline-flex items-center gap-2 text-xs font-medium text-slate-500" role="status">
            <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Refreshing prices and availability…
          </p>
        ) : null}

        {items.length === 0 ? (
          <EmptyState
            icon={ShoppingCart}
            title="Your cart is empty"
            description="Find something you love and add it to your cart to see it here."
            action={
              <Link
                to="/products"
                className="inline-flex items-center justify-center rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
              >
                Start shopping
              </Link>
            }
          />
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-5">
              {groups.map((group) => (
                <section
                  key={group.sellerId}
                  aria-label={`Items from ${group.sellerName}`}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3 sm:px-5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-brand-700 shadow-sm ring-1 ring-slate-200">
                        <Store className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Sold by
                        </p>
                        <Link
                          to={getSellerPath(group.sellerId)}
                          className="block truncate text-sm font-bold text-slate-900 hover:text-brand-700"
                        >
                          {group.sellerName}
                        </Link>
                      </div>
                    </div>
                  </div>

                  <ul className="divide-y divide-slate-100">
                    {group.items.map((item) => {
                      const product = item.product;
                      const image = getPrimaryImage(product);
                      const productPath = getProductPath(product);
                      const stock = Math.max(0, Number(product.stock) || 0);
                      const updating = busyKey === `qty-${item.id}`;
                      const removing = busyKey === `remove-${item.id}`;
                      const locked = Boolean(busyKey);
                      const canDecrease = item.quantity > 1 && !locked;
                      const canIncrease = item.available && item.quantity < Math.min(stock, 99) && !locked;

                      return (
                        <li
                          key={item.id}
                          className={`flex flex-col gap-4 p-4 sm:flex-row sm:p-5 ${
                            item.available ? '' : 'bg-amber-50/40'
                          }`}
                        >
                          <Link
                            to={productPath}
                            className="h-28 w-full shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:h-24 sm:w-28"
                            aria-label={`View ${product.title}`}
                          >
                            <SafeImage
                              src={image?.url}
                              alt={image?.alt || product.title}
                              className="transition-transform duration-300 hover:scale-105"
                            />
                          </Link>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                              <div className="min-w-0">
                                <h2 className="line-clamp-2 text-sm font-bold leading-snug text-slate-900 sm:text-base">
                                  <Link to={productPath} className="hover:text-brand-700">
                                    {product.title}
                                  </Link>
                                </h2>
                                <p className="mt-1 text-xs text-slate-500">
                                  {getConditionLabel(product.condition)}
                                  {product.location ? ` · ${product.location}` : ''}
                                </p>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="shrink-0 text-slate-500 hover:text-red-600"
                                loading={removing}
                                disabled={locked}
                                onClick={() => handleRemove(item)}
                                aria-label={`Remove ${product.title} from cart`}
                              >
                                {removing ? null : <Trash2 className="h-4 w-4" aria-hidden="true" />}
                                Remove
                              </Button>
                            </div>

                            <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
                              <span className="font-bold text-slate-900">
                                {formatPrice(item.unitPrice)}
                              </span>
                              <span className="text-xs text-slate-500">each</span>
                              {item.available ? (
                                <span className="text-xs text-emerald-700">
                                  · {stock} in stock
                                </span>
                              ) : null}
                            </div>

                            {!item.available ? (
                              <div
                                role="alert"
                                className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900"
                              >
                                {item.issue?.message ||
                                  'This item is no longer available and is excluded from your total.'}
                                {item.issue?.code === 'INSUFFICIENT_STOCK' && item.quantity > 1 ? (
                                  <span className="mt-1 block">
                                    Reduce the quantity to match available stock to add it back to your total.
                                  </span>
                                ) : null}
                              </div>
                            ) : null}

                            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                              <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white shadow-sm">
                                <button
                                  type="button"
                                  onClick={() => handleQuantity(item, item.quantity - 1)}
                                  disabled={!canDecrease}
                                  aria-label={`Decrease quantity for ${product.title}`}
                                  className="flex h-9 w-9 items-center justify-center rounded-l-xl text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300"
                                >
                                  <Minus className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <span
                                  className="flex h-9 min-w-10 items-center justify-center border-x border-slate-200 px-2 text-sm font-bold text-slate-900"
                                  aria-live="polite"
                                  aria-label={`Quantity for ${product.title}`}
                                >
                                  {updating ? (
                                    <RefreshCw
                                      className="h-3.5 w-3.5 animate-spin text-slate-400"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    item.quantity
                                  )}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleQuantity(item, item.quantity + 1)}
                                  disabled={!canIncrease}
                                  aria-label={`Increase quantity for ${product.title}`}
                                  title={
                                    !item.available
                                      ? 'Unavailable items cannot be increased.'
                                      : item.quantity >= stock
                                        ? 'No more units available.'
                                        : undefined
                                  }
                                  className="flex h-9 w-9 items-center justify-center rounded-r-xl text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300"
                                >
                                  <Plus className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>

                              <div className="text-right">
                                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                                  Line total
                                </p>
                                <p
                                  className={`text-sm font-extrabold ${
                                    item.available
                                      ? 'text-slate-900'
                                      : 'text-slate-400 line-through'
                                  }`}
                                >
                                  {formatPrice(item.lineTotal)}
                                </p>
                                {!item.available ? (
                                  <p className="text-[11px] font-medium text-amber-700">
                                    Excluded from total
                                  </p>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>

            <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:sticky lg:top-24">
              <h2 className="text-lg font-extrabold tracking-tight text-slate-900">Order summary</h2>

              {unavailableCount > 0 ? (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-900"
                >
                  {unavailableCount} item{unavailableCount === 1 ? ' is' : 's are'} unavailable and
                  excluded from the total. Remove or adjust {unavailableCount === 1 ? 'it' : 'them'} before
                  checkout.
                </div>
              ) : null}

              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-600">Subtotal (available items)</dt>
                  <dd className="font-bold text-slate-900">{formatPrice(subtotal)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-1.5 text-slate-600">
                    <Truck className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    Estimated delivery
                  </dt>
                  <dd
                    className={`font-bold ${
                      deliveryFee === 0 && subtotal > 0 ? 'text-emerald-700' : 'text-slate-900'
                    }`}
                  >
                    {deliveryFee === 0 && subtotal > 0 ? 'Free' : formatPrice(deliveryFee)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-3 text-base">
                  <dt className="font-extrabold text-slate-900">Estimated total</dt>
                  <dd className="font-extrabold text-brand-800">
                    {formatPrice(summary.estimatedTotal)}
                  </dd>
                </div>
              </dl>

              <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                Delivery is recalculated from each seller&apos;s eligible subtotal. Free delivery is
                applied automatically when a seller subtotal qualifies.
              </p>

              {unavailableCount > 0 ? (
                <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900">
                  Remove or adjust unavailable items above to continue to checkout.
                </p>
              ) : null}

              <Link
                to="/checkout"
                aria-disabled={unavailableCount > 0}
                onClick={(event) => {
                  if (unavailableCount > 0) event.preventDefault();
                }}
                className={
                  unavailableCount > 0
                    ? 'mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700/60 px-4 py-2.5 text-sm font-semibold text-white transition-colors'
                    : 'mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800'
                }
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Proceed to checkout
              </Link>

              <Link
                to="/products"
                className="mt-2 inline-flex w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Continue shopping
              </Link>
            </aside>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="Clear your cart?"
        description="This removes every item from your cart. You can add products again at any time."
        confirmLabel="Clear cart"
        onConfirm={handleClear}
        onClose={() => {
          if (!clearing) setConfirmClear(false);
        }}
        loading={clearing}
      />
    </div>
  );
}
