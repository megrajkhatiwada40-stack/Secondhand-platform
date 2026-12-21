import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ExternalLink,
  Package,
  RefreshCw,
  ShieldAlert,
  Store,
  Trash2,
} from 'lucide-react';
import Button, { buttonClasses } from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import { PageLoader } from '../components/ui/Loading';
import SafeImage from '../components/ui/SafeImage';
import { useToast } from '../components/ui/ToastProvider';
import {
  AdminDetailGrid,
  AdminDetailItem,
  AdminErrorState,
  AdminPageHeader,
  AdminStatusBadge,
} from '../components/admin/AdminUI';
import { ProductStatusBadge } from '../components/seller/SellerUI';
import { getApiError } from '../lib/errors';
import { formatDate, formatDateTime } from '../lib/format';
import { formatPrice, getConditionLabel } from '../lib/marketplace';
import { moderationReasonSchema } from '../lib/schemas/adminSchemas';
import { adminService } from '../services/adminService';

const ACTION_CONFIG = {
  approve: {
    title: 'Approve this listing?',
    description: 'The product becomes publicly visible once approved, provided its stock, images and category are eligible.',
    confirmLabel: 'Approve product',
    variant: 'primary',
    requireReason: false,
  },
  reject: {
    title: 'Reject this listing?',
    description: 'The seller will see your reason and can edit and resubmit the product.',
    confirmLabel: 'Reject product',
    variant: 'danger',
    requireReason: true,
    reasonLabel: 'Rejection reason',
    placeholder: 'Explain what the seller needs to fix.',
  },
  hide: {
    title: 'Hide this listing?',
    description: 'Hiding removes an approved product from public browsing without deleting it.',
    confirmLabel: 'Hide product',
    variant: 'danger',
    requireReason: true,
    reasonLabel: 'Reason for hiding',
    placeholder: 'Explain why this listing is temporarily hidden.',
  },
  unhide: {
    title: 'Restore this listing?',
    description: 'The product will be publicly visible again if it is still approved and in stock.',
    confirmLabel: 'Restore product',
    variant: 'primary',
    requireReason: false,
    reasonOptional: true,
    reasonLabel: 'Restore note',
    placeholder: 'Optional note for the moderation history.',
  },
  delete: {
    title: 'Remove this listing?',
    description: 'The product is archived, hidden and removed from carts and wishlists. This cannot be undone from the admin workspace.',
    confirmLabel: 'Remove product',
    variant: 'danger',
    requireReason: true,
    reasonLabel: 'Removal reason',
    placeholder: 'Explain why this listing is being removed.',
  },
};

export default function AdminProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [product, setProduct] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [actionType, setActionType] = useState(null);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else {
        setStatus('loading');
        setLoadError(null);
      }
      try {
        const data = await adminService.getProduct(id);
        setProduct(data);
        setStatus('ready');
      } catch (error) {
        if (!silent) {
          setLoadError(getApiError(error));
          setStatus('error');
        }
      } finally {
        setRefreshing(false);
      }
    },
    [id],
  );

  useEffect(() => {
    setProduct(null);
    load();
  }, [load]);

  const openAction = (type) => {
    setActionType(type);
    setReason('');
    setActionError(null);
  };

  const closeAction = () => {
    if (!busy) setActionType(null);
  };

  const handleAction = async (event) => {
    event.preventDefault();
    if (!product || !actionType || busy) return;
    const config = ACTION_CONFIG[actionType];
    let trimmed = reason.trim();

    if (config?.requireReason) {
      const parsed = moderationReasonSchema.safeParse({ reason });
      if (!parsed.success) {
        setActionError(parsed.error.issues[0]?.message || 'Add a reason.');
        return;
      }
      trimmed = parsed.data.reason;
    }

    setBusy(true);
    setActionError(null);
    try {
      if (actionType === 'approve') await adminService.approveProduct(product.id);
      if (actionType === 'reject') await adminService.rejectProduct(product.id, { reason: trimmed });
      if (actionType === 'hide') await adminService.hideProduct(product.id, { reason: trimmed });
      if (actionType === 'unhide') {
        await adminService.unhideProduct(product.id, trimmed ? { reason: trimmed } : {});
      }
      if (actionType === 'delete') {
        await adminService.deleteProduct(product.id, { reason: trimmed });
        setActionType(null);
        toast.success('Product removed.');
        navigate('/admin/products');
        return;
      }
      setActionType(null);
      toast.success(
        actionType === 'approve'
          ? 'Product approved.'
          : actionType === 'reject'
            ? 'Product rejected.'
            : actionType === 'hide'
              ? 'Product hidden.'
              : 'Product restored.',
      );
      await load({ silent: true });
    } catch (error) {
      const apiError = getApiError(error);
      setActionError(apiError.message || 'This action could not be completed.');
      if ([404, 409, 422].includes(apiError.status) && actionType !== 'delete') {
        load({ silent: true });
      }
    } finally {
      setBusy(false);
    }
  };

  if (status === 'loading') return <PageLoader label="Loading product…" />;

  if (status === 'error') {
    const notFound = loadError?.status === 404;
    return (
      <div>
        <Link
          to="/admin/products"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:text-brand-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          All products
        </Link>
        {notFound ? (
          <EmptyState
            className="mt-5"
            icon={Package}
            title="Product not found"
            description="This listing does not exist or has been removed."
            action={
              <Link to="/admin/products" className={buttonClasses()}>
                Back to products
              </Link>
            }
          />
        ) : (
          <AdminErrorState
            className="mt-5"
            title="We couldn't load this product"
            error={loadError}
            onRetry={() => load()}
          />
        )}
      </div>
    );
  }

  if (!product) return null;

  const config = actionType ? ACTION_CONFIG[actionType] : null;
  const images = Array.isArray(product.images) ? product.images : [];
  const moderationHistory = Array.isArray(product.moderationHistory) ? product.moderationHistory : [];
  const history = Array.isArray(product.history) ? product.history : [];
  const sellerName =
    product.seller?.salespersonProfile?.businessName || product.seller?.fullName || 'Unknown seller';

  return (
    <div className="space-y-5">
      <Link
        to="/admin/products"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:text-brand-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All products
      </Link>

      <AdminPageHeader
        eyebrow="Product moderation"
        title={product.title}
        description={`Listed by ${sellerName} · ${product.category?.name || 'Uncategorised'}`}
        actions={
          <>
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
            {product.status === 'PENDING' ? (
              <>
                <Button size="sm" onClick={() => openAction('approve')}>
                  Approve product
                </Button>
                <Button variant="outlineDanger" size="sm" onClick={() => openAction('reject')}>
                  Reject product
                </Button>
              </>
            ) : null}
            {product.status === 'APPROVED' && !product.isHidden ? (
              <Button variant="outlineDanger" size="sm" onClick={() => openAction('hide')}>
                Hide product
              </Button>
            ) : null}
            {product.status === 'APPROVED' && product.isHidden ? (
              <Button size="sm" onClick={() => openAction('unhide')}>
                Restore product
              </Button>
            ) : null}
            <Button variant="outlineDanger" size="sm" onClick={() => openAction('delete')}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Remove product
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <ProductStatusBadge status={product.status} />
        <AdminStatusBadge
          status={product.isHidden ? 'INACTIVE' : 'ACTIVE'}
          label={product.isHidden ? 'Hidden from marketplace' : 'Visible when approved'}
        />
        {product.deletedAt ? (
          <AdminStatusBadge status="REJECTED" label="Deleted" />
        ) : null}
        {product.status === 'APPROVED' && !product.isHidden && !product.deletedAt ? (
          <a
            href={`/products/${product.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:text-brand-900"
          >
            View public listing
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        ) : null}
      </div>

      {product.rejectionReason ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span className="font-semibold">Rejection reason:</span> {product.rejectionReason}
        </p>
      ) : null}
      {product.deletedAt ? (
        <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          This product was removed on {formatDateTime(product.deletedAt)}.
        </p>
      ) : null}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900">Listing details</h2>
            <AdminDetailGrid className="mt-4">
              <AdminDetailItem label="Price">{formatPrice(product.price)}</AdminDetailItem>
              <AdminDetailItem label="Original price">
                {product.originalPrice == null ? '—' : formatPrice(product.originalPrice)}
              </AdminDetailItem>
              <AdminDetailItem label="Condition">{getConditionLabel(product.condition)}</AdminDetailItem>
              <AdminDetailItem label="Stock">
                {Number(product.stock) || 0} unit{Number(product.stock) === 1 ? '' : 's'}
              </AdminDetailItem>
              <AdminDetailItem label="Availability">
                {product.availability ? 'Available' : 'Unavailable'}
              </AdminDetailItem>
              <AdminDetailItem label="Negotiable">{product.negotiable ? 'Yes' : 'No'}</AdminDetailItem>
              <AdminDetailItem label="Category">{product.category?.name || '—'}</AdminDetailItem>
              <AdminDetailItem label="Location">{product.location || '—'}</AdminDetailItem>
              <AdminDetailItem label="Brand">{product.brand || '—'}</AdminDetailItem>
              <AdminDetailItem label="Model">{product.model || '—'}</AdminDetailItem>
              <AdminDetailItem label="Seller">
                {product.seller ? (
                  <Link
                    to={`/admin/users/${product.seller.id}`}
                    className="text-brand-700 hover:underline"
                  >
                    {sellerName}
                  </Link>
                ) : (
                  sellerName
                )}
              </AdminDetailItem>
              <AdminDetailItem label="Created">{formatDateTime(product.createdAt)}</AdminDetailItem>
              <AdminDetailItem label="Slug">{product.slug}</AdminDetailItem>
              <AdminDetailItem label="Product ID">{product.id}</AdminDetailItem>
              <AdminDetailItem label="Views">{Number(product.viewsCount) || 0}</AdminDetailItem>
              <AdminDetailItem label="Sold count">{Number(product.soldCount) || 0}</AdminDetailItem>
              <AdminDetailItem label="Wishlist saves">{Number(product.wishlistCount) || 0}</AdminDetailItem>
              <AdminDetailItem label="Rating">
                {Number(product.ratingAvg) > 0
                  ? `${Number(product.ratingAvg).toFixed(1)} (${Number(product.reviewCount) || 0} reviews)`
                  : 'No ratings yet'}
              </AdminDetailItem>
            </AdminDetailGrid>
            <div className="mt-4">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Description</h3>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {product.description || 'No description provided.'}
              </p>
            </div>
            {Array.isArray(product.specifications) && product.specifications.length > 0 ? (
              <div className="mt-4">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Specifications
                </h3>
                <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                  {product.specifications.map((spec) => (
                    <div
                      key={spec.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <dt className="text-slate-500">{spec.name}</dt>
                      <dd className="font-semibold text-slate-800">{spec.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
              Images ({images.length})
            </h2>
            {images.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm text-slate-600">
                This listing has no images.
              </p>
            ) : (
              <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {images.map((image) => (
                  <li
                    key={image.id}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                  >
                    <div className="aspect-[4/3]">
                      <SafeImage src={image.url} alt={image.alt || product.title} />
                    </div>
                    {image.isPrimary ? (
                      <p className="bg-white px-2 py-1 text-center text-[11px] font-semibold text-emerald-700">
                        Primary image
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <ShieldAlert className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Moderation history
            </h2>
            {moderationHistory.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                No moderation decisions have been recorded for this listing.
              </p>
            ) : (
              <ol className="mt-3 space-y-3">
                {moderationHistory.map((entry) => (
                  <li key={entry.id} className="border-b border-slate-100 pb-3 last:border-b-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900">
                        {entry.action?.toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase())}
                      </p>
                      <time className="text-[11px] text-slate-400">
                        {formatDateTime(entry.createdAt)}
                      </time>
                    </div>
                    {entry.reason ? (
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{entry.reason}</p>
                    ) : null}
                    <p className="mt-1 text-[11px] text-slate-400">
                      By {entry.admin?.fullName || entry.admin?.email || 'Administrator'}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <Store className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Product activity
            </h2>
            {history.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                No product activity has been recorded yet.
              </p>
            ) : (
              <ol className="mt-3 space-y-3">
                {history.map((entry) => (
                  <li key={entry.id} className="border-b border-slate-100 pb-3 last:border-b-0 last:pb-0">
                    <p className="text-xs font-bold text-slate-900">
                      {entry.action?.toLowerCase().replaceAll('_', ' ').replace(/^\w/, (letter) => letter.toUpperCase())}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {entry.actor?.fullName || 'System'} · {formatDate(entry.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>

      <Modal
        open={Boolean(actionType)}
        title={config?.title || 'Update product'}
        description={config?.description}
        onClose={closeAction}
      >
        <form onSubmit={handleAction} noValidate>
          {actionError ? (
            <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {actionError}
            </p>
          ) : null}
          {config?.requireReason || config?.reasonOptional ? (
            <>
              <label htmlFor="admin-product-reason" className="block text-sm font-semibold text-slate-800">
                {config.reasonLabel || 'Reason'}{' '}
                {config.requireReason ? (
                  <span className="text-red-500">*</span>
                ) : (
                  <span className="text-xs font-normal text-slate-400">Optional</span>
                )}
              </label>
              <textarea
                id="admin-product-reason"
                rows={4}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={1000}
                disabled={busy}
                placeholder={config.placeholder}
                className="mt-1.5 block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
              />
            </>
          ) : (
            <p className="text-sm leading-relaxed text-slate-600">
              Confirm this moderation decision. The decision is logged in the audit trail and the
              seller is notified.
            </p>
          )}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={closeAction} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={config?.variant || 'primary'}
              loading={busy}
              loadingText="Updating…"
            >
              {config?.confirmLabel || 'Confirm'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
