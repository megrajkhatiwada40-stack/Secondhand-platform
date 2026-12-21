import * as productService from '../services/product.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess, sendCreated } from '../utils/response.js';

// Public
export const listProducts = asyncHandler(async (req, res) => {
  const { items, meta } = await productService.listPublicProducts(req.validated.query);
  return sendSuccess(res, { message: 'Products retrieved', data: items, meta });
});

export const getProduct = asyncHandler(async (req, res) => {
  const product = await productService.getPublicProduct(req.validated.params.id, req.user || null);
  return sendSuccess(res, { message: 'Product retrieved', data: product });
});

// Seller
export const listSellerProducts = asyncHandler(async (req, res) => {
  const { items, meta } = await productService.listSellerProducts(req.user.id, req.validated.query);
  return sendSuccess(res, { message: 'Products retrieved', data: items, meta });
});

export const getSellerProduct = asyncHandler(async (req, res) => {
  const product = await productService.getSellerProduct(req.user.id, req.validated.params.id);
  return sendSuccess(res, { message: 'Product retrieved', data: product });
});

export const createProduct = asyncHandler(async (req, res) => {
  const product = await productService.createProduct(req.user.id, req.validated.body);
  return sendCreated(res, {
    message: 'Product created as a draft. Submit it for moderation when ready.',
    data: product,
  });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const product = await productService.updateProduct(
    req.user.id,
    req.validated.params.id,
    req.validated.body
  );
  return sendSuccess(res, { message: 'Product updated', data: product });
});

export const deleteSellerProduct = asyncHandler(async (req, res) => {
  const result = await productService.deleteSellerProduct(req.user.id, req.validated.params.id);
  return sendSuccess(res, { message: 'Product deleted', data: result });
});

export const submitProduct = asyncHandler(async (req, res) => {
  const product = await productService.submitProduct(req.user.id, req.validated.params.id);
  return sendSuccess(res, { message: 'Product submitted for moderation', data: product });
});

export const updateProductStock = asyncHandler(async (req, res) => {
  const product = await productService.updateProductStock(
    req.user.id,
    req.validated.params.id,
    req.validated.body
  );
  return sendSuccess(res, { message: 'Product stock updated', data: product });
});

export const getSellerProductStats = asyncHandler(async (req, res) => {
  const stats = await productService.getSellerProductStats(req.user.id, req.validated.params.id);
  return sendSuccess(res, { message: 'Product statistics retrieved', data: stats });
});

// Admin moderation
export const adminListProducts = asyncHandler(async (req, res) => {
  const { items, meta } = await productService.listAdminProducts(req.validated.query);
  return sendSuccess(res, { message: 'Products retrieved', data: items, meta });
});

export const adminGetProduct = asyncHandler(async (req, res) => {
  const product = await productService.getAdminProduct(req.validated.params.id);
  return sendSuccess(res, { message: 'Product retrieved', data: product });
});

export const approveProduct = asyncHandler(async (req, res) => {
  const product = await productService.approveProduct({
    productId: req.validated.params.id,
    adminId: req.user.id,
    req,
  });
  return sendSuccess(res, { message: 'Product approved', data: product });
});

export const rejectProduct = asyncHandler(async (req, res) => {
  const product = await productService.rejectProduct({
    productId: req.validated.params.id,
    adminId: req.user.id,
    reason: req.validated.body.reason,
    req,
  });
  return sendSuccess(res, { message: 'Product rejected', data: product });
});

export const hideProduct = asyncHandler(async (req, res) => {
  const product = await productService.hideProduct({
    productId: req.validated.params.id,
    adminId: req.user.id,
    reason: req.validated.body.reason,
    req,
  });
  return sendSuccess(res, { message: 'Product hidden', data: product });
});

export const unhideProduct = asyncHandler(async (req, res) => {
  const product = await productService.unhideProduct({
    productId: req.validated.params.id,
    adminId: req.user.id,
    reason: req.validated.body?.reason,
    req,
  });
  return sendSuccess(res, { message: 'Product restored', data: product });
});

export const adminDeleteProduct = asyncHandler(async (req, res) => {
  const result = await productService.deleteProductAdmin({
    productId: req.validated.params.id,
    adminId: req.user.id,
    reason: req.validated.body.reason,
    req,
  });
  return sendSuccess(res, { message: 'Product deleted', data: result });
});
