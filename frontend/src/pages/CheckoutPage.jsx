import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Store,
  Truck,
  Wallet,
} from 'lucide-react';
import AddressFormModal from '../components/customer/AddressFormModal';
import Alert from '../components/ui/Alert';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { PageLoader } from '../components/ui/Loading';
import SafeImage from '../components/ui/SafeImage';
import { useToast } from '../components/ui/ToastProvider';
import { cx } from '../lib/cx';
import { getApiError } from '../lib/errors';
import { formatPrice, getConditionLabel, getPrimaryImage, getSellerName, getSellerPath } from '../lib/marketplace';
import { getOrderSellerName } from '../lib/orders';
import { CHECKOUT_NOTES_MAX } from '../lib/schemas/customerSchemas';
import { customerService } from '../services/customerService';
import { useMarketplaceStore } from '../store/marketplaceStore';

function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `checkout-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function AddressOption({ address, checked, onChange, disabled }) {
  const lines = [
    address.line1,
    address.line2,
    [address.city, address.state, address.postalCode].filter(Boolean).join(', '),
    address.country,
  ].filter(Boolean);

  return (
    <label
      className={cx(
        'flex cursor-pointer gap-3 rounded-xl border p-4 transition-colors',
        checked
          ? 'border-brand-500 bg-brand-50/50 ring-1 ring-brand-500'
          : 'border-slate-200 hover:border-slate-300',
        disabled ? 'cursor-not-allowed opacity-70' : '',
      )}
    >
      <input
        type="radio"
        name="delivery-address"
        value={address.id}
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        className="mt-1 h-4 w-4 shrink-0 text-brand-700 focus:ring-brand-500"
      />
      <span className="min-w-0 flex-1 text-sm">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-slate-900">{address.label || 'Address'}</span>
          {address.isDefault ? (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
              Default
            </span>
          ) : null}
        </span>
        <span className="mt-1 block font-semibold text-slate-800">{address.fullName}</span>
        <span className="block text-xs text-slate-500">{address.phone}</span>
        <span className="mt-1 block text-xs leading-relaxed text-slate-600">
          {lines.join(', ')}
        </span>
      </span>
    </label>
  );
}

export default function CheckoutPage() {
  const navigate = useNavigate();
  const toast = useToast();

  const cart = useMarketplaceStore((state) => state.cart);
  const cartLoading = useMarketplaceStore((state) => state.cartLoading);
  const cartError = useMarketplaceStore((state) => state.cartError);
  const loadCart = useMarketplaceStore((state) => state.loadCart);

  const [addresses, setAddresses] = useState([]);
  const [addressesStatus, setAddressesStatus] = useState('loading');
  const [addressesError, setAddressesError] = useState(null);
  const [selectedAddressId, setSelectedAddressId] = useState('');

  const [settings, setSettings] = useState(null);
  const [settingsStatus, setSettingsStatus] = useState('loading');

  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const [addressModalOpen, setAddressModalOpen] = useState(false);

  const idempotencyKeyRef = useRef(createIdempotencyKey());
  const submittingRef = useRef(false);

  const fetchAddresses = useCallback(async () => {
    setAddressesStatus('loading');
    setAddressesError(null);
    try {
      const list = await customerService.getAddresses();
      const safeList = Array.isArray(list) ? list : [];
      setAddresses(safeList);
      setAddressesStatus('ready');
      setSelectedAddressId((current) => {
        if (current && safeList.some((address) => address.id === current)) return current;
        const preferred = safeList.find((address) => address.isDefault) || safeList[0];
        return preferred?.id || '';
      });
    } catch (error) {
      setAddressesError(getApiError(error));
      setAddressesStatus('error');
    }
  }, []);

  const fetchSettings = useCallback(async () => {
    setSettingsStatus('loading');
    try {
      const data = await customerService.getPublicSettings();
      setSettings(data);
      setSettingsStatus('ready');
    } catch {
      setSettings(null);
      setSettingsStatus('error');
    }
  }, []);

  const loadAll = useCallback(() => {
    loadCart({ force: true });
    fetchAddresses();
    fetchSettings();
  }, [loadCart, fetchAddresses, fetchSettings]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // A new idempotency key is used whenever the order request changes so a
  // retry of the same request is replay-safe while a different order is not
  // blocked by a key used for a previous request.
  useEffect(() => {
    if (!submittingRef.current) {
      idempotencyKeyRef.current = createIdempotencyKey();
    }
  }, [selectedAddressId, paymentMethod, notes]);

  const items = useMemo(() => (Array.isArray(cart?.items) ? cart.items : []), [cart]);
  const availableItems = useMemo(() => items.filter((item) => item.available), [items]);
  const unavailableItems = useMemo(() => items.filter((item) => !item.available), [items]);

  const groups = useMemo(() => {
    const map = new Map();
    availableItems.forEach((item) => {
      const sellerId = item.product?.sellerId || 'unknown';
      if (!map.has(sellerId)) {
        map.set(sellerId, {
          sellerId,
          sellerName: getSellerName(item.product),
          items: [],
          subtotal: 0,
        });
      }
      const group = map.get(sellerId);
      group.items.push(item);
      group.subtotal += Number(item.lineTotal) || 0;
    });
    return Array.from(map.values());
  }, [availableItems]);

  const summary = {
    itemCount: Number(cart?.summary?.itemCount) || 0,
    lineItemCount: Number(cart?.summary?.lineItemCount) || 0,
    unavailableCount: Number(cart?.summary?.unavailableCount ?? unavailableItems.length) || 0,
    subtotal: Number(cart?.summary?.subtotal) || 0,
    estimatedDeliveryFee: Number(cart?.summary?.estimatedDeliveryFee) || 0,
    estimatedTotal: Number(cart?.summary?.estimatedTotal) || 0,
  };

  const hasUnavailable = summary.unavailableCount > 0 || unavailableItems.length > 0;
  const onlineEnabled = settings?.onlinePaymentsEnabled === true;

  const handleAddressSaved = async (saved) => {
    setAddressModalOpen(false);
    toast.success('Delivery address added.');
    await fetchAddresses();
    if (saved?.id) setSelectedAddressId(saved.id);
  };

  const handlePlaceOrder = async (event) => {
    event?.preventDefault?.();
    if (submittingRef.current) return;
    setSubmitError(null);

    if (availableItems.length === 0) {
      setSubmitError({ message: 'Your cart has no available items to check out.' });
      return;
    }
    if (hasUnavailable) {
      setSubmitError({
        message: 'Remove or adjust unavailable items in your cart before placing your order.',
      });
      return;
    }
    if (!selectedAddressId) {
      setSubmitError({ message: 'Select or add a delivery address before placing your order.' });
      return;
    }
    if (paymentMethod === 'ONLINE' && !onlineEnabled) {
      setSubmitError({
        message: 'Online payment is not enabled right now. Choose Cash on Delivery instead.',
      });
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const result = await customerService.submitCheckout({
        addressId: selectedAddressId,
        paymentMethod,
        notes: notes.trim() || undefined,
        idempotencyKey: idempotencyKeyRef.current,
      });
      const orders = Array.isArray(result?.orders) ? result.orders : [];
      if (orders.length === 0) {
        throw new Error('The server did not return any orders. Please check your order history.');
      }

      // The server clears the cart; refresh the local cart in the background.
      loadCart({ force: true }).catch(() => {});

      if (orders.length === 1) {
        const order = orders[0];
        navigate(`/account/orders/${order.id}`, {
          replace: true,
          state: { justPlaced: true, paymentDue: order.paymentMethod === 'ONLINE' },
        });
      } else {
        navigate('/account/orders', {
          replace: true,
          state: {
            placedOrders: orders.map((order) => ({
              id: order.id,
              orderNumber: order.orderNumber,
              total: order.total,
              sellerName: getOrderSellerName(order),
            })),
            paymentMethod: result.summary?.paymentMethod || paymentMethod,
          },
        });
      }
    } catch (error) {
      const apiError = getApiError(error);
      if (apiError.code === 'IDEMPOTENCY_KEY_REUSED' || apiError.code === 'CHECKOUT_IN_PROGRESS') {
        idempotencyKeyRef.current = createIdempotencyKey();
      }
      setSubmitError(apiError);
      if (
        apiError.status === 409 ||
        apiError.status === 422 ||
        ['INSUFFICIENT_STOCK', 'PRODUCT_UNAVAILABLE'].includes(apiError.code)
      ) {
        loadCart({ force: true }).catch(() => {});
      }
      if (apiError.code === 'ADDRESS_NOT_FOUND') fetchAddresses();
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (cartLoading && !cart) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <PageLoader label="Preparing your checkout…" />
      </div>
    );
  }

  if (cartError && !cart) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <Breadcrumbs
          items={[{ label: 'Home', to: '/' }, { label: 'Cart', to: '/cart' }, { label: 'Checkout' }]}
        />
        <Alert variant="error" title="We couldn't load your cart" className="mt-6">
          {cartError.message || 'Please try again.'}
          <div className="mt-3">
            <Button variant="secondary" size="sm" onClick={loadAll}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </Button>
          </div>
        </Alert>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <Breadcrumbs
          items={[{ label: 'Home', to: '/' }, { label: 'Cart', to: '/cart' }, { label: 'Checkout' }]}
        />
        <EmptyState
          className="mt-6"
          icon={ShoppingCart}
          title="Your cart is empty"
          description="Add some products to your cart before you check out."
          action={
            <Link
              to="/products"
              className="inline-flex items-center justify-center rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
            >
              Start shopping
            </Link>
          }
        />
      </div>
    );
  }

  const submitDisabled =
    submitting || availableItems.length === 0 || hasUnavailable || !selectedAddressId;
  const deliveryIsFree = summary.estimatedDeliveryFee === 0 && summary.subtotal > 0;
  const threshold = settings ? Number(settings.freeDeliveryThreshold) : null;
  const deliveryFeeSetting = settings ? Number(settings.deliveryFee) : null;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-9">
      <Breadcrumbs
        items={[{ label: 'Home', to: '/' }, { label: 'Cart', to: '/cart' }, { label: 'Checkout' }]}
      />
      <div className="mt-4">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Secure checkout</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          Checkout
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
          Review your items, choose a delivery address and select how you want to pay. Final prices
          are always confirmed by the server when you place the order.
        </p>
      </div>

      <form onSubmit={handlePlaceOrder} noValidate className="mt-7">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-6">
            {!cartLoading && cart && summary.unavailableCount > 0 && (
              <Alert variant="warning" title="Some items in your cart are unavailable">
                Your cart changed since it was last updated. Remove or adjust the items below in your{' '}
                <Link to="/cart" className="font-bold underline underline-offset-2">
                  cart
                </Link>{' '}
                before placing your order.
              </Alert>
            )}

            {cartError ? (
              <Alert variant="error">
                {cartError.message || 'We could not refresh your cart.'}
                <button
                  type="button"
                  onClick={() => loadCart({ force: true })}
                  className="ml-2 font-bold underline underline-offset-2"
                >
                  Retry
                </button>
              </Alert>
            ) : null}

            <section
              aria-labelledby="checkout-items-heading"
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 id="checkout-items-heading" className="text-lg font-extrabold tracking-tight text-slate-900">
                    Review your items
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Grouped by salesperson. Each salesperson creates a separate order.
                  </p>
                </div>
                <Link to="/cart" className="text-sm font-bold text-brand-700 hover:text-brand-900">
                  Edit cart
                </Link>
              </div>

              {groups.length === 0 ? (
                <p className="px-5 py-6 text-sm text-slate-600">
                  No available items to check out. Update your cart to continue.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {groups.map((group) => (
                    <div
                      key={group.sellerId}
                      className="p-4 sm:p-5"
                      aria-label={`Items from ${group.sellerName}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700 ring-1 ring-brand-100">
                            <Store className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                              Order from
                            </p>
                            <Link
                              to={getSellerPath(group.sellerId)}
                              className="block truncate text-sm font-bold text-slate-900 hover:text-brand-700"
                            >
                              {group.sellerName}
                            </Link>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                            Items subtotal
                          </p>
                          <p className="text-sm font-extrabold text-slate-900">
                            {formatPrice(group.subtotal)}
                          </p>
                        </div>
                      </div>

                      <ul className="mt-3 space-y-3">
                        {group.items.map((item) => {
                          const product = item.product;
                          const image = getPrimaryImage(product);
                          return (
                            <li key={item.id} className="flex items-center gap-3">
                              <Link
                                to={`/products/${product.id}`}
                                className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-slate-100"
                                aria-label={`View ${product.title}`}
                              >
                                <SafeImage src={image?.url} alt={image?.alt || product.title} />
                              </Link>
                              <div className="min-w-0 flex-1">
                                <p className="line-clamp-2 text-sm font-semibold text-slate-900">
                                  {product.title}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {getConditionLabel(product.condition)} · Qty {item.quantity} ·{' '}
                                  {formatPrice(item.unitPrice)} each
                                </p>
                              </div>
                              <p className="shrink-0 text-sm font-bold text-slate-900">
                                {formatPrice(item.lineTotal)}
                              </p>
                            </li>
                          );
                        })}
                      </ul>

                      <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
                        <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        Delivery for this order is calculated by the server from this seller&apos;s
                        subtotal when you place the order.
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {unavailableItems.length > 0 ? (
              <section
                aria-labelledby="unavailable-items-heading"
                className="rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5"
              >
                <h2
                  id="unavailable-items-heading"
                  className="flex items-center gap-2 text-sm font-bold text-amber-950"
                >
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  Unavailable items (excluded from your total)
                </h2>
                <ul className="mt-2 space-y-1.5 text-sm text-amber-900">
                  {unavailableItems.map((item) => (
                    <li key={item.id}>
                      <span className="font-semibold">{item.product?.title}</span>
                      {' — '}
                      {item.issue?.message || 'This item is no longer available.'}
                    </li>
                  ))}
                </ul>
                <Link
                  to="/cart"
                  className="mt-3 inline-flex items-center justify-center rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100"
                >
                  Update my cart
                </Link>
              </section>
            ) : null}

            <section
              aria-labelledby="checkout-address-heading"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2
                    id="checkout-address-heading"
                    className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900"
                  >
                    <MapPin className="h-5 w-5 text-brand-700" aria-hidden="true" />
                    1. Delivery address
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Choose where this order should be delivered.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setAddressModalOpen(true)}
                    disabled={submitting}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add address
                  </Button>
                  <Link
                    to="/account/addresses"
                    className="inline-flex items-center rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                  >
                    Manage addresses
                  </Link>
                </div>
              </div>

              <div className="mt-4">
                {addressesStatus === 'loading' ? (
                  <p className="text-sm text-slate-500" role="status">
                    Loading your delivery addresses…
                  </p>
                ) : null}

                {addressesStatus === 'error' ? (
                  <Alert variant="error">
                    {addressesError?.message || 'We could not load your delivery addresses.'}
                    <button
                      type="button"
                      onClick={fetchAddresses}
                      className="ml-2 font-bold underline underline-offset-2"
                    >
                      Try again
                    </button>
                  </Alert>
                ) : null}

                {addressesStatus === 'ready' && addresses.length === 0 ? (
                  <Alert variant="warning" title="No delivery address yet">
                    Add a delivery address to continue with your order.
                    <div className="mt-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setAddressModalOpen(true)}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add a delivery address
                      </Button>
                    </div>
                  </Alert>
                ) : null}

                {addressesStatus === 'ready' && addresses.length > 0 ? (
                  <fieldset className="grid gap-3 sm:grid-cols-2" disabled={submitting}>
                    <legend className="sr-only">Choose a delivery address</legend>
                    {addresses.map((address) => (
                      <AddressOption
                        key={address.id}
                        address={address}
                        checked={selectedAddressId === address.id}
                        onChange={() => setSelectedAddressId(address.id)}
                        disabled={submitting}
                      />
                    ))}
                  </fieldset>
                ) : null}
              </div>
            </section>

            <section
              aria-labelledby="checkout-payment-heading"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
            >
              <h2
                id="checkout-payment-heading"
                className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900"
              >
                <CreditCard className="h-5 w-5 text-brand-700" aria-hidden="true" />
                2. Payment method
              </h2>
              <p className="mt-1 text-sm text-slate-600">Select how you want to pay for this order.</p>

              <fieldset className="mt-4 grid gap-3 sm:grid-cols-2" disabled={submitting}>
                <legend className="sr-only">Choose a payment method</legend>
                <label
                  className={cx(
                    'flex cursor-pointer gap-3 rounded-xl border p-4 transition-colors',
                    paymentMethod === 'COD'
                      ? 'border-brand-500 bg-brand-50/50 ring-1 ring-brand-500'
                      : 'border-slate-200 hover:border-slate-300',
                    submitting ? 'cursor-not-allowed opacity-70' : '',
                  )}
                >
                  <input
                    type="radio"
                    name="payment-method"
                    value="COD"
                    checked={paymentMethod === 'COD'}
                    onChange={() => setPaymentMethod('COD')}
                    disabled={submitting}
                    className="mt-1 h-4 w-4 shrink-0 text-brand-700 focus:ring-brand-500"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <Wallet className="h-4 w-4 text-brand-700" aria-hidden="true" />
                      Cash on Delivery
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-slate-600">
                      Pay in cash when the order is delivered to you.
                    </span>
                  </span>
                </label>

                <label
                  className={cx(
                    'flex cursor-pointer gap-3 rounded-xl border p-4 transition-colors',
                    paymentMethod === 'ONLINE'
                      ? 'border-brand-500 bg-brand-50/50 ring-1 ring-brand-500'
                      : 'border-slate-200 hover:border-slate-300',
                    !onlineEnabled || submitting ? 'cursor-not-allowed opacity-70' : '',
                  )}
                >
                  <input
                    type="radio"
                    name="payment-method"
                    value="ONLINE"
                    checked={paymentMethod === 'ONLINE'}
                    onChange={() => setPaymentMethod('ONLINE')}
                    disabled={!onlineEnabled || submitting}
                    className="mt-1 h-4 w-4 shrink-0 text-brand-700 focus:ring-brand-500"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <CreditCard className="h-4 w-4 text-brand-700" aria-hidden="true" />
                      Online payment
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-slate-600">
                      {onlineEnabled
                        ? 'Pay through the sandbox gateway after placing the order. No real money is charged.'
                        : 'Online payment is not available right now.'}
                    </span>
                  </span>
                </label>
              </fieldset>

              {paymentMethod === 'ONLINE' && onlineEnabled ? (
                <p className="mt-3 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs leading-relaxed text-sky-900">
                  After you place the order, you will see a <strong>Pay now</strong> button on the
                  order page. Your payment is confirmed only after the server verifies it, never by
                  this page alone.
                </p>
              ) : null}
            </section>

            <section
              aria-labelledby="checkout-notes-heading"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
            >
              <h2
                id="checkout-notes-heading"
                className="text-lg font-extrabold tracking-tight text-slate-900"
              >
                3. Order notes <span className="text-sm font-normal text-slate-400">(optional)</span>
              </h2>
              <label htmlFor="checkout-notes" className="sr-only">
                Order notes
              </label>
              <textarea
                id="checkout-notes"
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={CHECKOUT_NOTES_MAX}
                disabled={submitting}
                placeholder="Delivery instructions or anything the seller should know."
                className="mt-3 block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
                aria-describedby="checkout-notes-count"
              />
              <p id="checkout-notes-count" className="mt-1.5 text-right text-[11px] text-slate-500">
                {notes.length} / {CHECKOUT_NOTES_MAX}
              </p>
            </section>
          </div>

          <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:sticky lg:top-24">
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900">Order summary</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {summary.itemCount} item{summary.itemCount === 1 ? '' : 's'} from {groups.length} seller
              {groups.length === 1 ? '' : 's'}
            </p>

            {submitError ? (
              <Alert variant="error" className="mt-4">
                {submitError.message || 'Your order could not be placed. Please try again.'}
              </Alert>
            ) : null}

            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-600">Products subtotal</dt>
                <dd className="font-bold text-slate-900">{formatPrice(summary.subtotal)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-1.5 text-slate-600">
                  <Truck className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  Delivery (estimated)
                </dt>
                <dd className={cx('font-bold', deliveryIsFree ? 'text-emerald-700' : 'text-slate-900')}>
                  {deliveryIsFree ? 'Free' : formatPrice(summary.estimatedDeliveryFee)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-3 text-base">
                <dt className="font-extrabold text-slate-900">Total payable</dt>
                <dd className="font-extrabold text-brand-800">
                  {formatPrice(summary.estimatedTotal)}
                </dd>
              </div>
            </dl>

            <div className="mt-4 rounded-xl border border-brand-100 bg-brand-50/70 px-3.5 py-3 text-xs leading-relaxed text-brand-900">
              {threshold != null && deliveryFeeSetting != null ? (
                <>
                  Delivery is {formatPrice(deliveryFeeSetting)} per seller order. An order of{' '}
                  <strong>{formatPrice(threshold)}</strong> or more from one seller gets free delivery.
                </>
              ) : settingsStatus === 'loading' ? (
                'Loading delivery rules…'
              ) : (
                'Delivery is calculated per seller order. Final charges are confirmed by the server.'
              )}
            </div>

            <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
              Totals above are the server&apos;s latest estimate. The final payable amount, delivery fee
              and stock reservation are confirmed by the server when you place the order.
            </p>

            <Button
              type="submit"
              size="lg"
              className="mt-5 w-full"
              loading={submitting}
              loadingText="Placing order…"
              disabled={submitDisabled}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {paymentMethod === 'ONLINE' ? 'Place order and pay' : 'Place order'}
            </Button>

            {hasUnavailable ? (
              <p className="mt-2 text-center text-[11px] font-medium text-amber-700">
                Remove unavailable items in your cart to place this order.
              </p>
            ) : null}

            <Link
              to="/cart"
              className="mt-3 inline-flex w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Back to cart
            </Link>
          </aside>
        </div>
      </form>

      <AddressFormModal
        open={addressModalOpen}
        onClose={() => setAddressModalOpen(false)}
        onSaved={handleAddressSaved}
      />
    </div>
  );
}
