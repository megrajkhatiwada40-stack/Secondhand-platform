import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ShoppingCart } from 'lucide-react';
import { getApiError } from '../../lib/errors';
import { isProductPurchasable } from '../../lib/marketplace';
import Button from '../ui/Button';
import { useToast } from '../ui/ToastProvider';
import { useAuthStore } from '../../store/authStore';
import { useMarketplaceStore } from '../../store/marketplaceStore';

export default function AddToCartButton({
  product,
  quantity = 1,
  size = 'lg',
  className = '',
  variant = 'primary',
}) {
  const user = useAuthStore((state) => state.user);
  const addToCart = useMarketplaceStore((state) => state.addToCart);
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  if (!product) return null;

  const purchasable = isProductPurchasable(product);
  let label = 'Add to cart';
  if (!product.availability) label = 'Unavailable';
  else if (Number(product.stock) <= 0) label = 'Out of stock';

  const handleAdd = async () => {
    if (busy || !purchasable) return;

    if (!user) {
      navigate('/login', {
        state: {
          from: { pathname: location.pathname, search: location.search, hash: location.hash },
          notice: 'Sign in with a customer account to add items to your cart.',
        },
      });
      return;
    }

    if (user.role !== 'USER') {
      toast.info('Only customer accounts can add items to the cart.');
      return;
    }

    setBusy(true);
    try {
      await addToCart(product.id, quantity);
      toast.success(`${product.title} added to your cart.`);
    } catch (error) {
      toast.error(getApiError(error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      onClick={handleAdd}
      disabled={!purchasable}
      loading={busy}
      loadingText="Adding…"
      title={!purchasable ? 'This product cannot be purchased right now.' : undefined}
      className={className}
    >
      <ShoppingCart className="h-4 w-4" aria-hidden="true" />
      {label}
    </Button>
  );
}
