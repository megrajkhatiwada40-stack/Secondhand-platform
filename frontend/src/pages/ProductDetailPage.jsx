import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  BadgeCheck,
  ClipboardList,
  Eye,
  FileText,
  MapPin,
  Minus,
  MessageSquare,
  Package,
  PackageSearch,
  Plus,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react';
import Alert from '../components/ui/Alert';
import Avatar from '../components/ui/Avatar';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import Button, { buttonClasses } from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { PageLoader, ProductGridSkeleton, Skeleton } from '../components/ui/Loading';
import Pagination from '../components/ui/Pagination';
import RatingStars from '../components/ui/RatingStars';
import AddToCartButton from '../components/marketplace/AddToCartButton';
import ContactSellerButton from '../components/marketplace/ContactSellerButton';
import ProductCard from '../components/marketplace/ProductCard';
import ProductGallery from '../components/marketplace/ProductGallery';
import ReportProductButton from '../components/marketplace/ReportProductButton';
import WishlistButton from '../components/marketplace/WishlistButton';
import { getApiError } from '../lib/errors';
import {
  formatPrice,
  getConditionLabel,
  getDiscountPercent,
  getSellerName,
  getSellerPath,
  isProductPurchasable,
  isProductWishlistable,
} from '../lib/marketplace';
import { marketplaceService } from '../services/marketplaceService';
import { useAuthStore } from '../store/authStore';

const REVIEWS_PER_PAGE = 5;
const RELATED_LIMIT = 4;
const EMPTY_LIST = Object.freeze([]);

function formatReviewDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

function unavailableMessage(product) {
  if (product.availability === false) return 'The seller has marked this listing as currently unavailable.';
  if (Number(product.stock) <= 0) return 'This item is out of stock right now.';
  if (product.status && product.status !== 'APPROVED') return 'This listing is not available for public purchase.';
  if (product.isHidden) return 'This listing is currently hidden.';
  return 'This product cannot be purchased right now.';
}

function DetailRow({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="min-w-0 text-right font-medium text-slate-800">{children}</dd>
    </div>
  );
}

function ReviewSkeleton() {
  return (
    <div role="status" aria-label="Loading reviews" className="space-y-4">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="rounded-2xl border border-slate-200 bg-white p-5" aria-hidden="true">
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-1/3" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-3 w-20" />
          </div>
          <div className="mt-4 space-y-2">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        </div>
      ))}
      <span className="sr-only">Loading reviews…</span>
    </div>
  );
}

export default function ProductDetailPage() {
  const { id } = useParams();
  const user = useAuthStore((state) => state.user);

  const [product, setProduct] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [quantity, setQuantity] = useState(1);

  const [related, setRelated] = useState([]);
  const [relatedStatus, setRelatedStatus] = useState('loading');
  const [relatedError, setRelatedError] = useState(null);
  const [relatedReloadKey, setRelatedReloadKey] = useState(0);

  const [reviews, setReviews] = useState([]);
  const [reviewMeta, setReviewMeta] = useState(null);
  const [reviewsStatus, setReviewsStatus] = useState('loading');
  const [reviewsError, setReviewsError] = useState(null);
  const [reviewPage, setReviewPage] = useState(1);
  const [reviewsReloadKey, setReviewsReloadKey] = useState(0);

  useEffect(() => {
    setQuantity(1);
    setReviewPage(1);
  }, [id]);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    setError(null);
    setProduct(null);
    setRelated([]);
    setRelatedStatus('loading');
    setRelatedError(null);
    setReviews([]);
    setReviewMeta(null);
    setReviewsStatus('loading');
    setReviewsError(null);

    marketplaceService
      .getProduct(id)
      .then((result) => {
        if (!active) return;
        setProduct(result);
        setStatus('ready');
      })
      .catch((fetchError) => {
        if (!active) return;
        setError(getApiError(fetchError));
        setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [id, reloadKey]);

  useEffect(() => {
    if (status !== 'ready' || !product?.category?.slug) return undefined;
    let active = true;
    setRelatedStatus('loading');
    setRelatedError(null);
    marketplaceService
      .getProducts({
        category: product.category.slug,
        sort: 'popular',
        page: 1,
        limit: RELATED_LIMIT + 1,
      })
      .then(({ items }) => {
        if (!active) return;
        setRelated(items.filter((item) => item.id !== product.id).slice(0, RELATED_LIMIT));
        setRelatedStatus('ready');
      })
      .catch((fetchError) => {
        if (!active) return;
        setRelatedError(getApiError(fetchError));
        setRelatedStatus('error');
      });
    return () => {
      active = false;
    };
  }, [status, product?.id, product?.category?.slug, relatedReloadKey]);

  useEffect(() => {
    if (status !== 'ready' || !product?.id) return undefined;
    let active = true;
    setReviewsStatus('loading');
    setReviewsError(null);
    marketplaceService
      .getProductReviews(product.id, { page: reviewPage, limit: REVIEWS_PER_PAGE })
      .then(({ items, meta, summary }) => {
        if (!active) return;
        setReviews(items);
        setReviewMeta({ ...meta, ...(summary || {}) });
        setReviewsStatus('ready');
      })
      .catch((fetchError) => {
        if (!active) return;
        setReviewsError(getApiError(fetchError));
        setReviewsStatus('error');
      });
    return () => {
      active = false;
    };
  }, [status, product?.id, reviewPage, reviewsReloadKey]);

  if (status === 'loading') {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Products', to: '/products' }]} />
        <PageLoader label="Loading product details…" />
      </div>
    );
  }

  if (status === 'error') {
    const notFound = error?.status === 404;
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-7 sm:px-6 lg:px-8">
        <Breadcrumbs
          items={[
            { label: 'Home', to: '/' },
            { label: 'Products', to: '/products' },
            { label: notFound ? 'Not found' : 'Product' },
          ]}
        />
        {notFound ? (
          <EmptyState
            className="mt-7"
            icon={PackageSearch}
            title="This product is no longer available"
            description="It may have been sold, hidden, removed, or belong to a category or seller that is currently unavailable."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link to="/products" className={buttonClasses({ variant: 'primary' })}>
                  Browse products
                </Link>
                <Link to="/categories" className={buttonClasses({ variant: 'secondary' })}>
                  Browse categories
                </Link>
              </div>
            }
          />
        ) : (
          <Alert variant="error" title="We couldn't load this product" className="mt-7">
            {error?.message || 'Please try again.'}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => setReloadKey((key) => key + 1)}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </Button>
              <Link to="/products" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
                Back to products
              </Link>
            </div>
          </Alert>
        )}
      </div>
    );
  }

  if (!product) return null;

  const purchasable = isProductPurchasable(product);
  const wishlistable = isProductWishlistable(product);
  const isOwnListing = Boolean(user && user.id === product.sellerId);
  const maxQuantity = Math.max(1, Math.min(Number(product.stock) || 1, 99));
  const discount = getDiscountPercent(product.price, product.originalPrice);
  const hasOriginalPrice =
    product.originalPrice != null && Number(product.originalPrice) > Number(product.price);
  const images = Array.isArray(product.images) ? product.images : EMPTY_LIST;
  const specifications = Array.isArray(product.specifications)
    ? product.specifications
    : EMPTY_LIST;
  const sellerProfile = product.seller?.salespersonProfile;
  const sellerName = getSellerName(product);
  const sellerPath = getSellerPath(product.sellerId);
  const sellerVerified =
    product.seller?.status === 'ACTIVE' && sellerProfile?.status === 'APPROVED';

  const stockTone = !purchasable
    ? 'bg-red-50 text-red-700 ring-red-200'
    : Number(product.stock) <= 5
      ? 'bg-amber-50 text-amber-800 ring-amber-200'
      : 'bg-emerald-50 text-emerald-700 ring-emerald-200';
  const stockLabel = !purchasable
    ? product.availability === false
      ? 'Unavailable'
      : Number(product.stock) <= 0
        ? 'Out of stock'
        : 'Not available'
    : Number(product.stock) <= 5
      ? `Only ${product.stock} left`
      : 'In stock';

  const reviewAverage = Number(
    reviewMeta?.averageRating ?? product.ratingAvg ?? 0,
  ) || 0;
  const reviewTotal = Number(
    reviewMeta?.totalReviews ?? reviewMeta?.total ?? product.reviewCount ?? 0,
  ) || 0;

  const breadcrumbs = [{ label: 'Home', to: '/' }, { label: 'Products', to: '/products' }];
  if (product.category?.slug) {
    breadcrumbs.push({
      label: product.category.name,
      to: `/categories/${product.category.slug}`,
    });
  }
  breadcrumbs.push({ label: product.title });

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-9">
      <Breadcrumbs items={breadcrumbs} />

      <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-start">
        <div>
          <ProductGallery images={images} title={product.title} />
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {product.category ? (
              <Link
                to={`/categories/${product.category.slug}`}
                className="rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700 transition-colors hover:bg-brand-100"
              >
                {product.category.name}
              </Link>
            ) : null}
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
              {getConditionLabel(product.condition)}
            </span>
            {product.negotiable ? (
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                Negotiable
              </span>
            ) : null}
            {discount > 0 ? (
              <span className="rounded-full bg-accent-500 px-2.5 py-1 text-[11px] font-bold text-white">
                {discount}% off
              </span>
            ) : null}
          </div>

          <h1 className="mt-3 text-2xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-3xl lg:text-[2.1rem]">
            {product.title}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-600">
            <RatingStars rating={product.ratingAvg} count={product.reviewCount} showCount />
            <a href="#reviews" className="text-xs font-bold text-brand-700 hover:text-brand-900">
              Read reviews
            </a>
            {Number(product.soldCount) > 0 ? (
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                {product.soldCount} sold
              </span>
            ) : null}
            {Number(product.viewsCount) > 0 ? (
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                {product.viewsCount} views
              </span>
            ) : null}
          </div>

          <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="text-3xl font-extrabold tracking-tight text-brand-800">
              {formatPrice(product.price)}
            </p>
            {hasOriginalPrice ? (
              <p className="text-sm font-medium text-slate-400 line-through">
                {formatPrice(product.originalPrice)}
              </p>
            ) : null}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
            <span className={`inline-flex items-center rounded-full px-2.5 py-1 font-bold ring-1 ${stockTone}`}>
              {stockLabel}
            </span>
            {product.location ? (
              <span className="inline-flex items-center gap-1 text-slate-500">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {product.location}
              </span>
            ) : null}
          </div>

          <div className="mt-5 border-t border-slate-200 pt-5">
            {isOwnListing ? (
              <Alert variant="info" title="This is your listing">
                Customers can browse and purchase this item. Manage details, pricing, and stock from your
                seller workspace.
              </Alert>
            ) : (
              <>
                {purchasable ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-slate-800">Quantity</span>
                    <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white shadow-sm">
                      <button
                        type="button"
                        onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                        disabled={quantity <= 1}
                        className="flex h-10 w-10 items-center justify-center rounded-l-xl text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <span
                        className="flex h-10 min-w-11 items-center justify-center border-x border-slate-200 px-2 text-sm font-bold text-slate-900"
                        aria-live="polite"
                      >
                        {Math.min(quantity, maxQuantity)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setQuantity((current) => Math.min(maxQuantity, current + 1))
                        }
                        disabled={quantity >= maxQuantity}
                        className="flex h-10 w-10 items-center justify-center rounded-r-xl text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <Alert variant="warning" title="Not available for purchase">
                    {unavailableMessage(product)}
                  </Alert>
                )}

                <div className="mt-3 flex flex-col gap-2">
                  {purchasable ? (
                    <AddToCartButton
                      product={product}
                      quantity={Math.min(quantity, maxQuantity)}
                      size="lg"
                      className="w-full"
                    />
                  ) : null}
                  <WishlistButton
                    productId={product.id}
                    productTitle={product.title}
                    withLabel
                    disabled={!wishlistable}
                    disabledReason="This product is no longer available to save."
                    size="lg"
                    className="w-full"
                  />
                </div>
              </>
            )}
          </div>

          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">Sold by</p>
            <div className="mt-2.5 flex items-center gap-3">
              <Avatar
                name={product.seller?.fullName || sellerName}
                src={product.seller?.avatarUrl}
                size="lg"
              />
              <div className="min-w-0">
                <Link
                  to={sellerPath}
                  className="block truncate font-bold text-slate-900 transition-colors hover:text-brand-700"
                >
                  {sellerName}
                </Link>
                {sellerVerified ? (
                  <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                    <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Approved seller
                  </span>
                ) : null}
                {sellerProfile?.city ? (
                  <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {sellerProfile.city}
                  </p>
                ) : null}
              </div>
            </div>
            {isOwnListing ? (
              <Link
                to={sellerPath}
                className={buttonClasses({ variant: 'secondary', size: 'md', className: 'w-full' })}
              >
                Visit your storefront
              </Link>
            ) : (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Link
                  to={sellerPath}
                  className={buttonClasses({ variant: 'secondary', size: 'md', className: 'w-full' })}
                >
                  Visit storefront
                </Link>
                <ContactSellerButton
                  sellerId={product.sellerId}
                  sellerName={sellerName}
                  productId={product.id}
                  productTitle={product.title}
                  className="w-full"
                />
              </div>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="truncate text-[11px] text-slate-400">Listing ID: {product.id}</span>
            {!isOwnListing ? <ReportProductButton product={product} /> : null}
          </div>
        </div>
      </div>

      <div className="mt-10 grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
        <section
          aria-labelledby="product-description-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
        >
          <h2
            id="product-description-heading"
            className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900"
          >
            <FileText className="h-5 w-5 text-brand-700" aria-hidden="true" />
            Description
          </h2>
          <p className="mt-3 whitespace-pre-line break-words text-sm leading-7 text-slate-600">
            {product.description || 'No description was provided for this listing.'}
          </p>
        </section>

        <section
          aria-labelledby="product-specs-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
        >
          <h2
            id="product-specs-heading"
            className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900"
          >
            <ClipboardList className="h-5 w-5 text-brand-700" aria-hidden="true" />
            Specifications
          </h2>
          <dl className="mt-3 divide-y divide-slate-100 text-sm">
            {product.brand ? <DetailRow label="Brand">{product.brand}</DetailRow> : null}
            {product.model ? <DetailRow label="Model">{product.model}</DetailRow> : null}
            <DetailRow label="Condition">{getConditionLabel(product.condition)}</DetailRow>
            {product.category ? (
              <DetailRow label="Category">
                <Link
                  to={`/categories/${product.category.slug}`}
                  className="text-brand-700 hover:underline"
                >
                  {product.category.name}
                </Link>
              </DetailRow>
            ) : null}
            {product.location ? <DetailRow label="Location">{product.location}</DetailRow> : null}
            {specifications.map((spec, index) => (
              <DetailRow key={spec.id || `${spec.name}-${index}`} label={spec.name}>
                {spec.value}
              </DetailRow>
            ))}
          </dl>
        </section>
      </div>

      <section
        id="reviews"
        aria-labelledby="product-reviews-heading"
        className="mt-10 scroll-mt-24"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Community feedback</p>
            <h2
              id="product-reviews-heading"
              className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
            >
              Customer reviews
            </h2>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm">
            <span className="text-2xl font-extrabold tracking-tight text-slate-900">
              {reviewAverage > 0 ? reviewAverage.toFixed(1) : 'New'}
            </span>
            <div>
              <RatingStars rating={reviewAverage} />
              <p className="mt-0.5 text-[11px] text-slate-500">
                {reviewTotal} review{reviewTotal === 1 ? '' : 's'}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5">
          {reviewsStatus === 'loading' ? (
            <ReviewSkeleton />
          ) : reviewsStatus === 'error' ? (
            reviewsError?.status === 404 ? (
              <Alert variant="info" title="Reviews are not available for this listing">
                Reviews are shown only for publicly available listings and approved customer feedback.
              </Alert>
            ) : (
              <Alert variant="error" title="We couldn't load reviews">
                {reviewsError?.message || 'Please try again.'}
                <div className="mt-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setReviewsReloadKey((key) => key + 1)}
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Try again
                  </Button>
                </div>
              </Alert>
            )
          ) : reviews.length === 0 ? (
            <EmptyState
              icon={MessageSquare}
              title="No reviews yet"
              description="Approved reviews from customers who purchased and received this item will appear here."
            />
          ) : (
            <>
              <ul className="space-y-4">
                {reviews.map((review) => {
                  const customerName = review.customer?.fullName || 'Verified customer';
                  return (
                    <li
                      key={review.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar
                            name={customerName}
                            src={review.customer?.avatarUrl}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-bold text-slate-900">{customerName}</p>
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                                Verified buyer
                              </span>
                            </div>
                            <RatingStars rating={review.rating} className="mt-0.5" />
                          </div>
                        </div>
                        <time
                          dateTime={review.createdAt}
                          className="shrink-0 text-xs font-medium text-slate-400"
                        >
                          {formatReviewDate(review.createdAt)}
                        </time>
                      </div>
                      {review.comment ? (
                        <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">
                          {review.comment}
                        </p>
                      ) : (
                        <p className="mt-3 text-xs italic text-slate-400">No written comment.</p>
                      )}
                    </li>
                  );
                })}
              </ul>
              <Pagination
                meta={reviewMeta}
                onPageChange={(nextPage) => {
                  if (nextPage >= 1 && nextPage !== reviewPage) setReviewPage(nextPage);
                }}
                className="mt-6"
                itemLabel="reviews"
                ariaLabel="Review pagination"
              />
            </>
          )}
        </div>
      </section>

      {product.category?.slug && (relatedStatus === 'loading' || relatedStatus === 'error' || related.length > 0) ? (
        <section className="mt-12" aria-labelledby="related-products-heading">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">
                Keep exploring
              </p>
              <h2
                id="related-products-heading"
                className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
              >
                More in {product.category.name}
              </h2>
            </div>
            <Link
              to={`/categories/${product.category.slug}`}
              className="shrink-0 text-sm font-bold text-brand-700 hover:text-brand-900"
            >
              View all {product.category.name}
            </Link>
          </div>
          <div className="mt-6">
            {relatedStatus === 'loading' ? (
              <ProductGridSkeleton count={4} />
            ) : relatedStatus === 'error' ? (
              <Alert variant="error" title="Related products could not be loaded">
                {relatedError?.message || 'Please try again.'}
                <div className="mt-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setRelatedReloadKey((key) => key + 1)}
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Try again
                  </Button>
                </div>
              </Alert>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {related.map((item) => (
                  <ProductCard key={item.id} product={item} />
                ))}
              </div>
            )}
          </div>
        </section>
      ) : null}

      <div className="mt-10 flex items-center justify-center">
        <Link
          to="/products"
          className={buttonClasses({ variant: 'ghost', size: 'md' })}
        >
          <Package className="h-4 w-4" aria-hidden="true" />
          Back to all products
        </Link>
      </div>
    </div>
  );
}
