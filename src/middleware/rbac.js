import ApiError from '../utils/ApiError.js';

/**
 * Role-based access control. Must be used after `authenticate`.
 */
export function authorize(...allowedRoles) {
  return function authorizeRoles(req, res, next) {
    if (!req.user) {
      return next(ApiError.unauthorized('Authentication is required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        ApiError.forbidden('You do not have permission to perform this action', {
          code: 'INSUFFICIENT_ROLE',
        })
      );
    }
    return next();
  };
}

export const requireAdmin = authorize('ADMIN');
export const requireCustomer = authorize('USER');
export const requireSalesperson = authorize('SALESPERSON');
