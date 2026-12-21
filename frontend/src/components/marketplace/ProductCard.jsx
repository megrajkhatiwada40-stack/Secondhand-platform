import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import SafeImage from '../ui/SafeImage';
import RatingStars from '../ui/RatingStars';
import WishlistButton from './WishlistButton';
import {
  formatPrice,
  getConditionLabel,
  getDiscountPercent,
  getPrimaryImage,
  getProductPath,
  getSellerName,
  getSellerPath,
  isProductPurchasable,
  isProductWishlistable,
} from '../../lib/marketplace';

export default function ProductCard({ product, className = '' }) {
  const image = getPrimaryImage(product);
  const path = getProductPath(product);
  const discount = getDiscountPercent(product.price, product.originalPrice);
  const purchasable = isProductPurchasable(product);
  const wishlistable = isProductWishlistable(product);
  const sellerName = getSellerName(product);

  return (
    <article
      className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift ${className}`}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
        <Link to={path} className="block h-full w-full" tabIndex={-1} aria-hidden="true">
          <SafeImage
            src={image?.url}
            alt={image?.alt || product.title}
            className="transition-transform duration-500 group-hover:scale-105"
          />
        </Link>
        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-slate-700 shadow-sm backdrop-blur">
            {getConditionLabel(product.condition)}
          </span>
          {!purchasable ? (
            <span className="rounded-full bg-slate-900/85 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
              Unavailable
            </span>
          ) : null}
          {discount > 0 && purchasable ? (
            <span className="rounded-full bg-accent-500 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
              -{discount}%
            </span>
          ) : null}
        </div>
        <div className="absolute right-3 top-3">
          <WishlistButton
            productId={product.id}
            productTitle={product.title}
            disabled={!wishlistable}
            disabledReason="This product is not available to save right now."
          />
        </div>
        {product.negotiable ? (
          <span className="absolute bottom-3 left-3 rounded-full bg-brand-700/90 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
            Negotiable
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{product.location || 'Location not specified'}</span>
          {product.category?.name ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{product.category.name}</span>
            </>
          ) : null}
        </div>

        <h3 className="mt-2 line-clamp-2 text-[15px] font-bold leading-snug text-slate-900">
          <Link to={path} className="transition-colors hover:text-brand-700">
            {product.title}
          </Link>
        </h3>

        <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-lg font-extrabold tracking-tight text-brand-800">
            {formatPrice(product.price)}
          </span>
          {product.originalPrice != null && Number(product.originalPrice) > Number(product.price) ? (
            <span className="text-xs font-medium text-slate-400 line-through">
              {formatPrice(product.originalPrice)}
            </span>
          ) : null}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <RatingStars rating={product.ratingAvg} />
          {Number(product.reviewCount) > 0 ? (
            <span className="text-[11px] text-slate-400">{product.reviewCount} reviews</span>
          ) : null}
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <Link
            to={getSellerPath(product.sellerId)}
            className="min-w-0 truncate text-xs font-semibold text-slate-600 transition-colors hover:text-brand-700"
          >
            {sellerName}
          </Link>
          <Link
            to={path}
            className="shrink-0 text-xs font-bold text-brand-700 transition-colors hover:text-brand-900"
          >
            View details
          </Link>
        </div>
      </div>
    </article>
  );
}
