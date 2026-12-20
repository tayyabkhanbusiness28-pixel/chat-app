import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_MIME_TYPES = new Map([
  ['image/jpeg', { ext: 'jpg', kind: 'image' }],
  ['image/png', { ext: 'png', kind: 'image' }],
  ['image/webp', { ext: 'webp', kind: 'image' }],
  ['image/gif', { ext: 'gif', kind: 'image' }],
  ['video/mp4', { ext: 'mp4', kind: 'video' }],
  ['video/webm', { ext: 'webm', kind: 'video' }],
  ['audio/webm', { ext: 'webm', kind: 'voice' }],
  ['audio/ogg', { ext: 'ogg', kind: 'voice' }],
  ['audio/mpeg', { ext: 'mp3', kind: 'voice' }],
  ['audio/mp4', { ext: 'm4a', kind: 'voice' }],
  ['audio/wav', { ext: 'wav', kind: 'voice' }],
  ['application/pdf', { ext: 'pdf', kind: 'document' }],
  ['text/plain', { ext: 'txt', kind: 'document' }],
  ['application/zip', { ext: 'zip', kind: 'document' }],
  [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    { ext: 'docx', kind: 'document' },
  ],
  [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    { ext: 'xlsx', kind: 'document' },
  ],
]);

function hasCloudinaryConfig() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

/**
 * Validates and uploads media via Cloudinary primary connector, falling back
 * to randomized local storage in public/uploads/ when Cloudinary is unconfigured or unreachable.
 */
export async function uploadMediaWithFallback({ buffer, mimeType, originalName, folder = 'chatwave' }) {
  const cleanMime = String(mimeType || '').split(';')[0].trim().toLowerCase();
  const rule = ALLOWED_MIME_TYPES.get(cleanMime);
  if (!rule) {
    throw new Error(`Unsupported file type: ${cleanMime || 'unknown'}`);
  }
  if (!buffer || buffer.length === 0) {
    throw new Error('Empty file upload');
  }
  if (buffer.length > MAX_FILE_BYTES) {
    throw new Error('File exceeds 15 MB limit');
  }

  const safeOriginalName = path.basename(String(originalName || `file.${rule.ext}`)).slice(0, 120);

  if (hasCloudinaryConfig()) {
    try {
      const { v2: cloudinary } = await import('cloudinary');
      cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET,
        secure: true,
      });

      const resourceType =
        rule.kind === 'image' ? 'image' : rule.kind === 'document' ? 'raw' : 'video';

      const uploaded = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { folder, resource_type: resourceType },
          (err, result) => {
            if (err) reject(err);
            else resolve(result);
          }
        );
        stream.end(buffer);
      });

      return {
        ok: true,
        provider: 'cloudinary-upload',
        usedFallback: false,
        url: uploaded.secure_url,
        publicId: uploaded.public_id,
        kind: rule.kind,
        mimeType: cleanMime,
        size: buffer.length,
        name: safeOriginalName,
      };
    } catch (err) {
      console.warn('[mediaUpload] Cloudinary upload failed, activating local fallback:', err?.message);
    }
  }

  const uploadsDir = path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', 'uploads');
  await fs.mkdir(uploadsDir, { recursive: true });
  const fileId = `${Date.now()}-${crypto.randomUUID()}.${rule.ext}`;
  const dest = path.join(/*turbopackIgnore: true*/ uploadsDir, fileId);
  await fs.writeFile(dest, buffer);

  return {
    ok: true,
    provider: 'local-upload-fallback',
    usedFallback: true,
    url: `/uploads/${fileId}`,
    publicId: fileId,
    kind: rule.kind,
    mimeType: cleanMime,
    size: buffer.length,
    name: safeOriginalName,
  };
}
