import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';
import codProvider from './cod.provider.js';
import sandboxProvider from './sandbox.provider.js';

const PROVIDERS = Object.freeze({
  COD: codProvider,
  SANDBOX: sandboxProvider,
});

/**
 * Returns the provider implementation for a stored `PaymentProvider` enum
 * value. eSewa/Khalti are reserved enum values until a real integration is
 * registered here.
 */
export function getPaymentProvider(providerName) {
  const provider = PROVIDERS[String(providerName || '').toUpperCase()];
  if (!provider) {
    throw new ApiError(503, `Payment provider "${providerName}" is not configured`, {
      code: 'PAYMENT_PROVIDER_UNAVAILABLE',
    });
  }
  return provider;
}

/**
 * Resolves which online provider should be used for new ONLINE payments based
 * on configuration.
 */
export function getConfiguredOnlineProvider() {
  switch (env.PAYMENT_PROVIDER) {
    case 'sandbox':
      return sandboxProvider;
    case 'cod':
      throw new ApiError(503, 'Online payments are not enabled. Please choose Cash on Delivery.', {
        code: 'ONLINE_PAYMENTS_DISABLED',
      });
    default:
      throw new ApiError(503, `Online payment provider "${env.PAYMENT_PROVIDER}" is not configured`, {
        code: 'PAYMENT_PROVIDER_UNAVAILABLE',
      });
  }
}

export { codProvider, sandboxProvider };
export default { getPaymentProvider, getConfiguredOnlineProvider };
