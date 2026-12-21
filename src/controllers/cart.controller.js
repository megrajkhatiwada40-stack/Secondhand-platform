import * as cartService from '../services/cart.service.js';
import { checkout } from '../services/order.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getCart = asyncHandler(async (req, res) => {
  const cart = await cartService.getCart(req.user.id);
  return sendSuccess(res, { message: 'Cart retrieved', data: cart });
});

export const addCartItem = asyncHandler(async (req, res) => {
  const cart = await cartService.addToCart(req.user.id, req.validated.body);
  return sendSuccess(res, { message: 'Item added to cart', data: cart });
});

export const updateCartItem = asyncHandler(async (req, res) => {
  const cart = await cartService.updateCartItem(
    req.user.id,
    req.validated.params.id,
    req.validated.body.quantity
  );
  return sendSuccess(res, { message: 'Cart item updated', data: cart });
});

export const removeCartItem = asyncHandler(async (req, res) => {
  const cart = await cartService.removeCartItem(req.user.id, req.validated.params.id);
  return sendSuccess(res, { message: 'Cart item removed', data: cart });
});

export const clearCart = asyncHandler(async (req, res) => {
  const cart = await cartService.clearCart(req.user.id);
  return sendSuccess(res, { message: 'Cart cleared', data: cart });
});

export const submitCheckout = asyncHandler(async (req, res) => {
  const headerKey =
    typeof req.headers['idempotency-key'] === 'string'
      ? req.headers['idempotency-key'].trim().slice(0, 120)
      : undefined;
  const idempotencyKey =
    req.validated.body.idempotencyKey ||
    (headerKey && headerKey.length >= 8 ? headerKey : undefined);

  const { replayed, response } = await checkout(req.user.id, {
    addressId: req.validated.body.addressId,
    paymentMethod: req.validated.body.paymentMethod,
    notes: req.validated.body.notes,
    idempotencyKey,
  });

  return sendSuccess(res, {
    status: replayed ? 200 : 201,
    message: replayed ? 'Checkout already processed' : 'Order placed successfully',
    data: response,
  });
});
