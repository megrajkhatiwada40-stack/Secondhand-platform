import { rateLimit } from 'express-rate-limit';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';

function limitHandler(message) {
  return (req, res, next) => {
    next(
      new ApiError(429, message, {
        code: 'RATE_LIMITED',
      })
    );
  };
}

export const apiLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.RATE_LIMIT_MAX,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => env.isTest,
  handler: limitHandler('Too many requests. Please try again later.'),
});

export const authLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => env.isTest,
  handler: limitHandler('Too many authentication attempts. Please try again later.'),
});
