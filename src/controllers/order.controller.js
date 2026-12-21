import * as orderService from '../services/order.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

// Buyer
export const listBuyerOrders = asyncHandler(async (req, res) => {
  const { items, meta } = await orderService.listBuyerOrders(req.user.id, req.validated.query);
  return sendSuccess(res, { message: 'Orders retrieved', data: items, meta });
});

export const getBuyerOrder = asyncHandler(async (req, res) => {
  const order = await orderService.getBuyerOrder(req.user.id, req.validated.params.id);
  return sendSuccess(res, { message: 'Order retrieved', data: order });
});

export const cancelBuyerOrder = asyncHandler(async (req, res) => {
  const order = await orderService.cancelOrderByBuyer(
    req.user.id,
    req.validated.params.id,
    req.validated.body || {}
  );
  return sendSuccess(res, { message: 'Order cancelled', data: order });
});

export const confirmBuyerDelivery = asyncHandler(async (req, res) => {
  const order = await orderService.confirmDeliveryByBuyer(req.user.id, req.validated.params.id);
  return sendSuccess(res, { message: 'Delivery confirmed', data: order });
});

export const requestBuyerReturn = asyncHandler(async (req, res) => {
  const order = await orderService.requestReturnByBuyer(
    req.user.id,
    req.validated.params.id,
    req.validated.body
  );
  return sendSuccess(res, { message: 'Return requested', data: order });
});

export const disputeBuyerOrder = asyncHandler(async (req, res) => {
  const order = await orderService.disputeOrderByBuyer(
    req.user.id,
    req.validated.params.id,
    req.validated.body
  );
  return sendSuccess(res, { message: 'Order marked as disputed', data: order });
});

// Seller
export const listSellerOrders = asyncHandler(async (req, res) => {
  const { items, meta } = await orderService.listSellerOrders(req.user.id, req.validated.query);
  return sendSuccess(res, { message: 'Orders retrieved', data: items, meta });
});

export const getSellerOrder = asyncHandler(async (req, res) => {
  const order = await orderService.getSellerOrder(req.user.id, req.validated.params.id);
  return sendSuccess(res, { message: 'Order retrieved', data: order });
});

export const updateSellerOrderStatus = asyncHandler(async (req, res) => {
  const order = await orderService.updateOrderStatusBySeller(
    req.user.id,
    req.validated.params.id,
    req.validated.body
  );
  return sendSuccess(res, { message: 'Order status updated', data: order });
});

// Admin
export const listAdminOrders = asyncHandler(async (req, res) => {
  const { items, meta } = await orderService.listAdminOrders(req.validated.query);
  return sendSuccess(res, { message: 'Orders retrieved', data: items, meta });
});

export const getAdminOrder = asyncHandler(async (req, res) => {
  const order = await orderService.getAdminOrder(req.validated.params.id);
  return sendSuccess(res, { message: 'Order retrieved', data: order });
});

export const updateAdminOrderStatus = asyncHandler(async (req, res) => {
  const order = await orderService.updateOrderStatusByAdmin(
    req.user.id,
    req.validated.params.id,
    req.validated.body
  );
  return sendSuccess(res, { message: 'Order status updated', data: order });
});
