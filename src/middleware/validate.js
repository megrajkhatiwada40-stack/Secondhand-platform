import ApiError from '../utils/ApiError.js';

/**
 * Validates params, query and body with Zod. Only the parsed (and therefore
 * whitelisted) values are exposed to controllers via `req.validated`.
 */
export function validate(schemas = {}) {
  return function validateRequest(req, res, next) {
    const input = {};
    if (schemas.params) input.params = req.params;
    if (schemas.query) input.query = req.query;
    if (schemas.body) input.body = req.body;

    const results = {};
    const errors = [];

    for (const key of Object.keys(schemas)) {
      const parsed = schemas[key].safeParse(input[key]);
      if (parsed.success) {
        results[key] = parsed.data;
      } else {
        for (const issue of parsed.error.issues) {
          errors.push({
            path: [key, ...issue.path].join('.'),
            message: issue.message,
          });
        }
      }
    }

    if (errors.length > 0) {
      return next(
        new ApiError(422, 'Validation failed', {
          code: 'VALIDATION_ERROR',
          details: errors,
        })
      );
    }

    req.validated = results;
    return next();
  };
}

export default validate;
