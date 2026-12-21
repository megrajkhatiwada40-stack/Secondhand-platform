export function toMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function calculateDeliveryFee(subtotal, settings) {
  const amount = Number(subtotal);
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (amount >= Number(settings.free_delivery_threshold)) return 0;
  return toMoney(settings.delivery_fee);
}

export function calculateCommission(subtotal, rate) {
  return toMoney(Number(subtotal) * Number(rate));
}
