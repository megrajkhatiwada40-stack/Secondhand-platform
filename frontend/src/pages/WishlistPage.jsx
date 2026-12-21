import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, RefreshCw, Trash2 } from 'lucide-react';
import Alert from '../components/ui/Alert';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { ProductGridSkeleton } from '../components/ui/Loading';
import SafeImage from '../components/ui/SafeImage';
import { useToast } from '../components/ui/ToastProvider';
import AddToCartButton from '../components/marketplace/AddToCartButton';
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

export default function WishlistPage() {
  const toast = useToast();
  const items = useMarketplaceStore((state) => state.wishlistItems);
  const loading = useMarketplaceStore((state) => state.wishlistLoading);
  const error = useMarketplaceStore((state) => state.wishlistError);
  const loadWishlist = useMarketplaceStore((state) => state.loadWishlist);
  const removeFromWishlist = useMarketplaceStore((state) => state.removeFromWishlist);
  const [removingId, setRemovingId] = useState(null);

  useEffect(() => {
    loadWishlist({ force: true });
  }, [loadWishlist]);

  const handleRemove = async (item) => {
    if (removingId) return;
    setRemovingId(item.productId);
    try {
      await removeFromWishlist(item.productId);
      toast.success(`${item.product.title} removed from your wishlist.`);
    } catch (removeError) {
      toast.error(getApiError(removeError).message);
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 lg:px-8 lg:py-10">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Wishlist' }]} />
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Saved for later</p>
          <h1 className="mt-1 flex items-center gap-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Your wishlist
            {items.length > 0 ? (
              <span className="rounded-full bg-brand-50 px-2.5 py-1 text-sm font-bold text-brand-700">
                {items.length}
              </span>
            ) : null}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Keep track of products you love and come back when you are ready.
          </p>
        </div>
        <Link
          to="/products"
          className="inline-flex shrink-0 items-center gap-1.5 text-sm font-bold text-brand-700 transition-colors hover:text-brand-900"
        >
          Continue shopping
        </Link>
      </div>

      <div className="mt-7">
        {loading && items.length === 0 ? (
          <ProductGridSkeleton count={6} />
        ) : error && items.length === 0 ? (
          <Alert variant="error" title="We couldn't load your wishlist">
            {error.message || 'Please try again.'}
            <div className="mt-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => loadWishlist({ force: true })}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </Button>
            </div>
          </Alert>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Heart}
            title="Your wishlist is empty"
            description="Tap the heart on any product to save it here for later."
            action={
              <Link
                to="/products"
                className="inline-flex items-center justify-center rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
              >
                Explore products
              </Link>
            }
          />
        ) : (
          <>
            {error ? (
              <Alert variant="error" className="mb-5">
                {error.message || 'Some wishlist details may be out of date.'}
              </Alert>
            ) : null}
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((item) => {
                const product = item.product;
                const image = getPrimaryImage(product);
                const productPath = getProductPath(product);
                const busy = removingId === item.productId;

                return (
                  <article
                    key={item.id}
                    className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card"
                  >
                    <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
                      <Link to={productPath} aria-label={`View ${product.title}`}>
                        <SafeImage
                          src={image?.url}
                          alt={image?.alt || product.title}
                          className="transition-transform duration-300 hover:scale-105"
                        />
                      </Link>
                      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
                        <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-slate-700 shadow-sm">
                          {getConditionLabel(product.condition)}
                        </span>
                        {!item.available ? (
                          <span className="rounded-full bg-slate-900/85 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
                            Unavailable
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col p-4">
                      <h2 className="line-clamp-2 text-base font-bold leading-snug text-slate-900">
                        <Link to={productPath} className="hover:text-brand-700">
                          {product.title}
                        </Link>
                      </h2>
                      <p className="mt-1.5 text-sm font-bold text-brand-700">
                        {formatPrice(product.price)}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <Link
                          to={getSellerPath(product.sellerId)}
                          className="font-semibold text-slate-600 hover:text-brand-700"
                        >
                          {getSellerName(product)}
                        </Link>
                        {product.location ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{product.location}</span>
                          </>
                        ) : null}
                      </div>

                      {!item.available ? (
                        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
                          This item is no longer available to purchase. It may be sold out, hidden, or
                          from a seller who is currently unavailable.
                        </p>
                      ) : (
                        <p className="mt-3 text-xs text-slate-500">
                          {Number(product.stock) > 0
                            ? `${product.stock} unit${Number(product.stock) === 1 ? '' : 's'} available`
                            : 'Out of stock'}
                        </p>
                      )}

                      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                        <Link
                          to={productPath}
                          className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                        >
                          View product
                        </Link>
                        {item.available ? (
                          <AddToCartButton product={product} size="sm" className="flex-1" />
                        ) : null}
                        <Button
                          variant="outlineDanger"
                          size="sm"
                          loading={busy}
                          loadingText="Removing…"
                          onClick={() => handleRemove(item)}
                          aria-label={`Remove ${product.title} from wishlist`}
                        >
                          {busy ? null : <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                          Remove
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
