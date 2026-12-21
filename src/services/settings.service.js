import prisma from '../config/prisma.js';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';
import { recordAudit } from './audit.service.js';

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

export const SETTING_DEFINITIONS = Object.freeze({
  commission_rate: {
    defaultValue: env.COMMISSION_RATE,
    description: 'Platform commission rate applied to product subtotal (0 - 1)',
    validate: (value) => isNumber(value) && value >= 0 && value <= 1,
    hint: 'A number between 0 and 1',
  },
  delivery_fee: {
    defaultValue: env.DELIVERY_FEE,
    description: 'Flat delivery fee charged per seller order',
    validate: (value) => isNumber(value) && value >= 0,
    hint: 'A non-negative number',
  },
  free_delivery_threshold: {
    defaultValue: env.FREE_DELIVERY_THRESHOLD,
    description: 'Subtotal at or above which delivery is free',
    validate: (value) => isNumber(value) && value >= 0,
    hint: 'A non-negative number',
  },
  return_window_days: {
    defaultValue: env.RETURN_WINDOW_DAYS,
    description: 'Days after delivery during which a return can be requested',
    validate: (value) => Number.isInteger(value) && value >= 0 && value <= 365,
    hint: 'An integer between 0 and 365',
  },
  platform_name: {
    defaultValue: 'Hamro Naya Bazar',
    description: 'Public platform name',
    validate: (value) => typeof value === 'string' && value.trim().length >= 1 && value.length <= 100,
    hint: 'A string of 1-100 characters',
  },
  support_email: {
    defaultValue: 'support@hamronayabazar.local',
    description: 'Support contact email',
    validate: (value) => typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    hint: 'A valid email address',
  },
  maintenance_mode: {
    defaultValue: false,
    description: 'When enabled, only admins can access the API',
    validate: (value) => typeof value === 'boolean',
    hint: 'true or false',
  },
});

export function defaultSettings() {
  return Object.fromEntries(
    Object.entries(SETTING_DEFINITIONS).map(([key, def]) => [key, def.defaultValue])
  );
}

export async function getSettings(client = prisma) {
  const rows = await client.platformSetting.findMany();
  const settings = defaultSettings();
  for (const row of rows) {
    if (Object.prototype.hasOwnProperty.call(SETTING_DEFINITIONS, row.key)) {
      const def = SETTING_DEFINITIONS[row.key];
      if (def.validate(row.value)) settings[row.key] = row.value;
    }
  }
  return settings;
}

export async function getPublicSettings(client = prisma) {
  const settings = await getSettings(client);
  return {
    platformName: settings.platform_name,
    supportEmail: settings.support_email,
    deliveryFee: settings.delivery_fee,
    freeDeliveryThreshold: settings.free_delivery_threshold,
    returnWindowDays: settings.return_window_days,
    onlinePaymentsEnabled: env.PAYMENT_PROVIDER === 'sandbox',
  };
}

export async function getSetting(key, client = prisma) {
  const def = SETTING_DEFINITIONS[key];
  if (!def) throw new Error(`Unknown platform setting: ${key}`);
  const row = await client.platformSetting.findUnique({ where: { key } });
  if (row && def.validate(row.value)) return row.value;
  return def.defaultValue;
}

export async function listSettingsAdmin() {
  const settings = await getSettings();
  return Object.entries(SETTING_DEFINITIONS).map(([key, def]) => ({
    key,
    value: settings[key],
    defaultValue: def.defaultValue,
    description: def.description,
    hint: def.hint,
  }));
}

export async function updateSetting({ key, value, description, actorId, req }) {
  const def = SETTING_DEFINITIONS[key];
  if (!def) {
    throw ApiError.badRequest(`Unknown setting "${key}"`, { code: 'UNKNOWN_SETTING' });
  }
  if (!def.validate(value)) {
    throw ApiError.unprocessable(`Invalid value for "${key}". Expected: ${def.hint}`, {
      code: 'INVALID_SETTING_VALUE',
      details: { hint: def.hint },
    });
  }

  const previousRow = await prisma.platformSetting.findUnique({ where: { key } });
  const previousValue = previousRow ? previousRow.value : def.defaultValue;

  const saved = await prisma.platformSetting.upsert({
    where: { key },
    create: { key, value, description: description ?? def.description, updatedById: actorId },
    update: {
      value,
      ...(description !== undefined ? { description } : {}),
      updatedById: actorId,
    },
  });

  await recordAudit(
    {
      actorId,
      action: 'setting.updated',
      entityType: 'PlatformSetting',
      entityId: saved.id,
      metadata: { key, from: previousValue, to: value },
      req,
    }
  );

  return { key: saved.key, value: saved.value, description: saved.description, updatedAt: saved.updatedAt };
}
