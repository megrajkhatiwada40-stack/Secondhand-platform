import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';

export function notFoundHandler(req, res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`, { code: 'ROUTE_NOT_FOUND' }));
}

function formatZodIssues(error) {
  return error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  let statusCode = 500;
  let code = 'INTERNAL_SERVER_ERROR';
  let message = 'An unexpected error occurred';
  let details;

  if (err instanceof ZodError) {
    statusCode = 422;
    code = 'VALIDATION_ERROR';
    message = 'Validation failed';
    details = formatZodIssues(err);
  } else if (err instanceof ApiError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    details = err.details;
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002':
        statusCode = 409;
        code = 'DUPLICATE_RESOURCE';
        message = 'A record with these details already exists';
        details = err.meta?.target ? { fields: err.meta.target } : undefined;
        break;
      case 'P2025':
        statusCode = 404;
        code = 'NOT_FOUND';
        message = 'The requested record was not found';
        break;
      case 'P2003':
        statusCode = 409;
        code = 'RELATION_CONFLICT';
        message = 'This operation conflicts with related records';
        break;
      case 'P2034':
        statusCode = 409;
        code = 'TRANSACTION_CONFLICT';
        message = 'The request conflicted with another operation. Please retry.';
        break;
      default:
        statusCode = 400;
        code = 'DATABASE_ERROR';
        message = 'The database rejected the request';
    }
  } else if (err instanceof Prisma.PrismaClientValidationError) {
    statusCode = 400;
    code = 'DATABASE_VALIDATION_ERROR';
    message = 'Invalid data supplied to the database';
  } else if (err?.name === 'TokenExpiredError') {
    statusCode = 401;
    code = 'TOKEN_EXPIRED';
    message = 'Token has expired';
  } else if (err?.name === 'JsonWebTokenError' || err?.name === 'NotBeforeError') {
    statusCode = 401;
    code = 'INVALID_TOKEN';
    message = 'Invalid authentication token';
  } else if (err?.name === 'MulterError') {
    statusCode = 400;
    code = 'UPLOAD_ERROR';
    message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file is too large'
        : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE'
          ? 'Too many files uploaded'
          : 'File upload failed';
  } else if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Request body contains invalid JSON';
  } else if (err?.type === 'entity.too.large') {
    statusCode = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Request body is too large';
  }

  if (statusCode >= 500 && !env.isTest) {
    // eslint-disable-next-line no-console
    console.error(`[${req.id || 'no-request-id'}] ${req.method} ${req.originalUrl}`, err);
  }

  if (statusCode >= 500 && env.isProduction) {
    message = 'An unexpected error occurred';
    details = undefined;
  }

  const payload = {
    success: false,
    message,
    code,
    ...(details !== undefined ? { details } : {}),
    ...(req.id ? { requestId: req.id } : {}),
  };

  return res.status(statusCode).json(payload);
}
