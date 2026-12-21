import * as uploadService from '../services/upload.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendCreated } from '../utils/response.js';

export const uploadProductImages = asyncHandler(async (req, res) => {
  const images = await uploadService.uploadImages(req.files || []);
  return sendCreated(res, { message: 'Images uploaded', data: images });
});
