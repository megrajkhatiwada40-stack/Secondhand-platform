export const PRODUCT_CONDITIONS = Object.freeze([
  { value: 'LIKE_NEW', label: 'Like new' },
  { value: 'EXCELLENT', label: 'Excellent' },
  { value: 'GOOD', label: 'Good' },
  { value: 'FAIR', label: 'Fair' },
]);

export const CONDITION_LABELS = Object.freeze(
  Object.fromEntries(PRODUCT_CONDITIONS.map((item) => [item.value, item.label])),
);

export const PRODUCT_SORTS = Object.freeze([
  { value: 'newest', label: 'Newest first' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'popular', label: 'Most popular' },
  { value: 'rating-desc', label: 'Top rated' },
  { value: 'oldest', label: 'Oldest first' },
]);

export const SORT_VALUES = Object.freeze(PRODUCT_SORTS.map((item) => item.value));
export const CONDITION_VALUES = Object.freeze(PRODUCT_CONDITIONS.map((item) => item.value));

const PRICE_FORMATTER = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
});

export function formatPrice(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'NPR —';
  const formatted = PRICE_FORMATTER.format(amount);
  return `NPR ${formatted}`;
}

export function getDiscountPercent(price, originalPrice) {
  const selling = Number(price);
  const original = Number(originalPrice);
  if (!Number.isFinite(selling) || !Number.isFinite(original) || original <= selling) return 0;
  return Math.round(((original - selling) / original) * 100);
}

export function getConditionLabel(condition) {
  return CONDITION_LABELS[condition] || condition || 'Unknown';
}

export function getPrimaryImage(product) {
  const images = product?.images || [];
  return images.find((image) => image.isPrimary) || images[0] || null;
}

export function getProductPath(productOrId) {
  const id = typeof productOrId === 'string' ? productOrId : productOrId?.id;
  return id ? `/products/${id}` : '/products';
}

export function getSellerName(product) {
  return product?.seller?.salespersonProfile?.businessName || product?.seller?.fullName || 'Local seller';
}

export function getSellerPath(sellerId) {
  return sellerId ? `/salespeople/${sellerId}` : '/products';
}

export function getCategoryListingCount(category) {
  if (!category) return 0;
  const direct = Number(category.productCount) || 0;
  const children = Array.isArray(category.children) ? category.children : [];
  return (
    direct +
    children.reduce((total, child) => total + getCategoryListingCount(child), 0)
  );
}

export function formatRating(value) {
  const rating = Number(value);
  if (!Number.isFinite(rating) || rating <= 0) return 'No ratings yet';
  return `${rating.toFixed(1)} / 5`;
}

export function isProductPurchasable(product) {
  if (!product) return false;
  if (product.availability === false) return false;
  if (Number(product.stock) <= 0) return false;
  if (product.status && product.status !== 'APPROVED') return false;
  if (product.isHidden) return false;
  return true;
}

export function isProductWishlistable(product) {
  if (!product) return false;
  if (product.deletedAt) return false;
  if (product.availability === false) return false;
  if (product.status && product.status !== 'APPROVED') return false;
  if (product.isHidden) return false;
  return true;
}
