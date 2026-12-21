import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { getApiError } from '../../lib/errors';
import { cx } from '../../lib/cx';
import { buttonClasses } from '../ui/Button';
import { useToast } from '../ui/ToastProvider';
import { useAuthStore } from '../../store/authStore';
import { useMarketplaceStore } from '../../store/marketplaceStore';

export default function WishlistButton({
  productId,
  productTitle = 'this product',
  withLabel = false,
  disabled = false,
  disabledReason = 'This product is currently unavailable.',
  size = 'md',
  className = '',
}) {
  const user = useAuthStore((state) => state.user);
  const savedIds = useMarketplaceStore((state) => state.wishlistProductIds);
  const addToWishlist = useMarketplaceStore((state) => state.addToWishlist);
  const removeFromWishlist = useMarketplaceStore((state) => state.removeFromWishlist);
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const isSaved = savedIds.includes(productId);

  const handleClick = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (busy) return;

    if (disabled) {
      toast.info(disabledReason);
      return;
    }

    if (!user) {
      navigate('/login', {
        state: {
          from: { pathname: location.pathname, search: location.search, hash: location.hash },
          notice: 'Sign in with a customer account to save items to your wishlist.',
        },
      });
      return;
    }

    if (user.role !== 'USER') {
      toast.info('Only customer accounts can manage a wishlist.');
      return;
    }

    setBusy(true);
    try {
      if (isSaved) {
        await removeFromWishlist(productId);
        toast.success(`Removed ${productTitle} from your wishlist.`);
      } else {
        await addToWishlist(productId);
        toast.success(`Saved ${productTitle} to your wishlist.`);
      }
    } catch (error) {
      toast.error(getApiError(error).message);
    } finally {
      setBusy(false);
    }
  };

  const label = isSaved ? `Remove ${productTitle} from wishlist` : `Save ${productTitle} to wishlist`;

  if (withLabel) {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        aria-pressed={isSaved}
        aria-disabled={disabled || undefined}
        title={disabled ? disabledReason : undefined}
        className={buttonClasses({
          variant: 'secondary',
          size,
          className: cx(
            isSaved ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100' : '',
            disabled ? 'cursor-not-allowed opacity-50' : '',
            className,
          ),
        })}
      >
        <Heart className={cx('h-4 w-4', isSaved ? 'fill-rose-500 text-rose-500' : '')} aria-hidden="true" />
        {busy ? 'Updating…' : isSaved ? 'Saved to wishlist' : 'Add to wishlist'}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      aria-label={label}
      aria-pressed={isSaved}
      aria-disabled={disabled || undefined}
      title={disabled ? disabledReason : label}
      className={cx(
        'inline-flex h-9 w-9 items-center justify-center rounded-full border bg-white/95 shadow-sm backdrop-blur transition-all hover:scale-105 disabled:cursor-wait disabled:opacity-60',
        isSaved
          ? 'border-rose-200 text-rose-600'
          : 'border-slate-200 text-slate-500 hover:border-rose-200 hover:text-rose-600',
        disabled ? 'cursor-not-allowed opacity-60' : '',
        className,
      )}
    >
      <Heart className={cx('h-4 w-4', isSaved ? 'fill-rose-500 text-rose-500' : '')} aria-hidden="true" />
    </button>
  );
}
