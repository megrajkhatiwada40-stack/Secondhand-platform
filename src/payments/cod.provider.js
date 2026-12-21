import ApiError from '../utils/ApiError.js';
import { randomReference } from '../utils/slug.js';

/**
 * Cash on Delivery. Money is collected by the seller/courier at delivery;
 * the order service marks the payment PAID when the order is delivered.
 */
export const codProvider = {
  name: 'COD',

  async initiatePayment() {
    throw ApiError.badRequest('Cash on Delivery does not require online payment initiation', {
      code: 'COD_NO_INITIATION',
    });
  },

  verifyWebhook() {
    throw ApiError.badRequest('Cash on Delivery does not support webhooks', {
      code: 'COD_NO_WEBHOOK',
    });
  },

  parseWebhook() {
    throw ApiError.badRequest('Cash on Delivery does not support webhooks', {
      code: 'COD_NO_WEBHOOK',
    });
  },

  /**
   * For COD, an admin recording a refund represents handing cash back to the
   * customer (or an offline transfer). We record it as processed with a
   * traceable offline reference.
   */
  async refund({ refund }) {
    return {
      success: true,
      status: 'PROCESSED',
      providerReference: randomReference('CODR'),
      raw: { mode: 'offline', refundId: refund.id },
    };
  },
};

export default codProvider;
