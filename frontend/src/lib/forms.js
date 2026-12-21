export function getFieldErrorMessage(error, depth = 0) {
  if (!error || depth > 3) return undefined;
  if (typeof error.message === 'string' && error.message) return error.message;
  if (Array.isArray(error)) {
    for (const item of error) {
      const message = getFieldErrorMessage(item, depth + 1);
      if (message) return message;
    }
    return undefined;
  }
  if (typeof error === 'object') {
    for (const [key, value] of Object.entries(error)) {
      if (key === 'ref' || key === 'type') continue;
      const message = getFieldErrorMessage(value, depth + 1);
      if (message) return message;
    }
  }
  return undefined;
}
