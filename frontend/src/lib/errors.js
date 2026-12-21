import axios from 'axios';

function normalizeFieldErrors(details) {
  const fieldErrors = {};
  if (Array.isArray(details)) {
    for (const item of details) {
      if (!item?.path || !item?.message) continue;
      const path = String(item.path).replace(/^body\./, '');
      if (!fieldErrors[path]) fieldErrors[path] = item.message;
    }
  }
  return fieldErrors;
}

export function getApiError(error) {
  const response = error?.response;

  if (!response) {
    if (error?.code === 'ECONNABORTED') {
      return {
        status: 0,
        code: 'REQUEST_TIMEOUT',
        message: 'The request timed out. Please check your connection and try again.',
        details: undefined,
        fieldErrors: {},
        requestId: null,
      };
    }
    if (error instanceof Error && !axios.isAxiosError(error)) {
      return {
        status: 0,
        code: 'CLIENT_ERROR',
        message: error.message || 'Something went wrong. Please try again.',
        details: undefined,
        fieldErrors: {},
        requestId: null,
      };
    }
    return {
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the server. Check your internet connection and try again.',
      details: undefined,
      fieldErrors: {},
      requestId: null,
    };
  }

  const data = response.data ?? {};
  const status = response.status;
  const fallbackMessage =
    status >= 500
      ? 'Something went wrong on our side. Please try again in a moment.'
      : 'The request could not be completed. Please try again.';

  return {
    status,
    code: data.code || 'REQUEST_FAILED',
    message: data.message || fallbackMessage,
    details: data.details,
    fieldErrors: normalizeFieldErrors(data.details),
    requestId: data.requestId ?? response.headers?.['x-request-id'] ?? null,
  };
}

export function applyServerFieldErrors(fieldErrors, setError, allowedFields = null) {
  if (!fieldErrors) return 0;
  const seen = new Set();
  for (const [path, message] of Object.entries(fieldErrors)) {
    const field = path.split('.')[0];
    if (!field || seen.has(field)) continue;
    if (allowedFields && !allowedFields.includes(field)) continue;
    seen.add(field);
    setError(field, { type: 'server', message });
  }
  return seen.size;
}
