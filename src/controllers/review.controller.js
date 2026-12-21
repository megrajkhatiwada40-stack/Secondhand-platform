import * as reviewService from '../services/review.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess, sendCreated } from '../utils/response.js';

export const createReview = asyncHandler(async (req, res) => {
  const review = await reviewService.createReview(req.user.id, req.validated.body);
  return sendCreated(res, {
    message: 'Review submitted. It will appear after moderation.',
    data: review,
  });
});

export const listProductReviews = asyncHandler(async (req, res) => {
  const { items, meta, summary } = await reviewService.listProductReviews(
    req.params.id,
    req.validated.query
  );
  return sendSuccess(res, {
    message: 'Reviews retrieved',
    data: items,
    meta: { ...meta, ...summary },
  });
});

export const adminListReviews = asyncHandler(async (req, res) => {
  const { items, meta } = await reviewService.listAdminReviews(req.validated.query);
  return sendSuccess(res, { message: 'Reviews retrieved', data: items, meta });
});

export const moderateReview = asyncHandler(async (req, res) => {
  const review = await reviewService.moderateReview(
    req.user.id,
    req.validated.params.id,
    req.validated.body,
    req
  );
  return sendSuccess(res, {
    message: `Review ${req.validated.body.status.toLowerCase()}`,
    data: review,
  });
});
