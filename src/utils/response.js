export function sendSuccess(res, { status = 200, message = 'OK', data = null, meta } = {}) {
  const payload = { success: true, message };
  if (data !== undefined) payload.data = data;
  if (meta !== undefined) payload.meta = meta;
  return res.status(status).json(payload);
}

export function sendCreated(res, { message = 'Created', data, meta } = {}) {
  return sendSuccess(res, { status: 201, message, data, meta });
}

export function sendNoContent(res) {
  return res.status(204).send();
}
