import cloudinary, { isCloudinaryConfigured } from '../config/cloudinary.js';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';

function uploadBuffer(buffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: env.CLOUDINARY_FOLDER,
        resource_type: 'image',
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
        transformation: [{ quality: 'auto', fetch_format: 'auto' }],
      },
      (error, result) => {
        if (error) reject(error);
        else resolve(result);
      }
    );
    stream.end(buffer);
  });
}

export async function uploadImages(files = []) {
  if (!files.length) {
    throw ApiError.badRequest('At least one image file is required', { code: 'NO_FILES' });
  }
  if (!isCloudinaryConfigured()) {
    throw new ApiError(
      503,
      'Image uploads are not configured. Set the Cloudinary environment variables.',
      { code: 'UPLOADS_NOT_CONFIGURED' }
    );
  }

  const uploaded = [];
  try {
    for (const file of files) {
      // eslint-disable-next-line no-await-in-loop
      const result = await uploadBuffer(file.buffer);
      uploaded.push({
        url: result.secure_url,
        publicId: result.public_id,
        width: result.width,
        height: result.height,
        format: result.format,
      });
    }
  } catch {
    throw new ApiError(502, 'Image upload failed. Please try again.', {
      code: 'UPLOAD_FAILED',
    });
  }
  return uploaded;
}

export default { uploadImages };
