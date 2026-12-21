import * as cartService from '../services/cart.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess, sendCreated } from '../utils/response.js';

export const getWishlist = asyncHandler(async (req, res) => {
  const wishlist = await cartService.getWishlist(req.user.id);
  return sendSuccess(res, { message: 'Wishlist retrieved', data: wishlist });
});

export const addWishlistItem = asyncHandler(async (req, res) => {
  const result = await cartService.addWishlistItem(
    req.user.id,
    req.validated.body.productId
  );
  const wishlist = await cartService.getWishlist(req.user.id);
  return sendCreated(res, {
    message: result.added ? 'Product added to wishlist' : 'Product is already in your wishlist',
    data: { ...result, wishlist },
  });
});

export const removeWishlistItem = asyncHandler(async (req, res) => {
  const result = await cartService.removeWishlistItem(
    req.user.id,
    req.validated.params.productId
  );
  return sendSuccess(res, { message: 'Product removed from wishlist', data: result });
});
