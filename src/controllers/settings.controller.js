import * as settingsService from '../services/settings.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getPublicSettings = asyncHandler(async (req, res) => {
  const settings = await settingsService.getPublicSettings();
  return sendSuccess(res, { message: 'Settings retrieved', data: settings });
});
