import * as paymentService from '../services/payment.service.js';
import * as refundService from '../services/refund.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess, sendCreated } from '../utils/response.js';

export const initiateOnlinePayment = asyncHandler(async (req, res) => {
  const result = await paymentService.initiateOnlinePayment(
    req.user.id,
    req.validated.params.id
  );
  return sendSuccess(res, {
    status: result.reused ? 200 : 201,
    message: result.reused ? 'Existing payment session returned' : 'Payment initiated',
    data: result,
  });
});

export const listOrderPayments = asyncHandler(async (req, res) => {
  const payments = await paymentService.listOrderPayments(req.user, req.validated.params.id);
  return sendSuccess(res, { message: 'Payments retrieved', data: payments });
});

export const paymentWebhook = asyncHandler(async (req, res) => {
  const provider = req.params.provider;
  const outcome = await paymentService.handlePaymentWebhook(provider, {
    rawBody: req.rawBody,
    headers: req.headers,
    body: req.body,
  });
  return sendSuccess(res, { message: 'Webhook processed', data: outcome });
});

export const createRefund = asyncHandler(async (req, res) => {
  const refund = await refundService.createRefundByAdmin({
    orderId: req.validated.params.id,
    amount: req.validated.body.amount,
    reason: req.validated.body.reason,
    adminId: req.user.id,
    req,
  });
  return sendCreated(res, { message: 'Refund request created', data: refund });
});

export const listRefunds = asyncHandler(async (req, res) => {
  const { items, meta } = await refundService.listRefundsAdmin(req.validated.query);
  return sendSuccess(res, { message: 'Refunds retrieved', data: items, meta });
});

export const updateRefund = asyncHandler(async (req, res) => {
  const refund = await refundService.processRefundAction({
    refundId: req.validated.params.id,
    status: req.validated.body.status,
    note: req.validated.body.note,
    adminId: req.user.id,
    req,
  });
  return sendSuccess(res, { message: 'Refund updated', data: refund });
});
