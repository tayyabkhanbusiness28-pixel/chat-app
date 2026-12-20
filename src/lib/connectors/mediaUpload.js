import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { connectDB } from '../db.js';
import MediaAsset from '../../models/MediaAsset.js';

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_MONGO_FALLBACK_BYTES = 10 * 1024 * 1024; // Safe under 16 MB BSON limit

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

function cleanEnv(val) {
  return typeof val === 'string' ? val.trim().replace(/^["']|["']$/g, '') : '';
}

function getCloudinaryConfig() {
  const cloudName = cleanEnv(process.env.CLOUDINARY_CLOUD_NAME);
  const apiKey = cleanEnv(process.env.CLOUDINARY_API_KEY);
  const apiSecret = cleanEnv(process.env.CLOUDINARY_API_SECRET);
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

/**
 * Uploads media via fallback chain:
 * 1) Cloudinary (primary)
 * 2) Local writable disk in public/uploads/ (when not on read-only serverless FS)
 * 3) MongoDB MediaAsset storage served via /api/media/:id (works on Vercel EROFS)
 */
export async function uploadMediaWithFallback({
  buffer,
  mimeType,
  originalName,
  folder = 'chatwave',
  uploadedBy = null,
}) {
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

  // 1. Primary: Cloudinary
  const cloudCfg = getCloudinaryConfig();
  if (cloudCfg) {
    try {
      const { v2: cloudinary } = await import('cloudinary');
      cloudinary.config({
        cloud_name: cloudCfg.cloudName,
        api_key: cloudCfg.apiKey,
        api_secret: cloudCfg.apiSecret,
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
      console.warn('[mediaUpload] Cloudinary upload failed, falling back:', err?.message);
    }
  }

  // 2. Secondary: UploadThing v7 API when UPLOADTHING_TOKEN is configured
  const utToken = cleanEnv(process.env.UPLOADTHING_TOKEN);
  if (utToken) {
    try {
      const prepRes = await fetch('https://api.uploadthing.com/v7/prepareUpload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-uploadthing-api-key': utToken,
        },
        body: JSON.stringify({
          fileName: safeOriginalName,
          fileSize: buffer.length,
          fileType: cleanMime,
        }),
      });
      if (prepRes.ok) {
        const prep = await prepRes.json();
        if (prep?.url && prep?.key) {
          const fd = new FormData();
          fd.append('file', new Blob([buffer], { type: cleanMime }), safeOriginalName);
          const putRes = await fetch(prep.url, { method: 'PUT', body: fd });
          if (putRes.ok) {
            return {
              ok: true,
              provider: 'uploadthing-upload',
              usedFallback: true,
              url: prep.fileUrl || `https://utfs.io/f/${prep.key}`,
              publicId: prep.key,
              kind: rule.kind,
              mimeType: cleanMime,
              size: buffer.length,
              name: safeOriginalName,
            };
          }
        }
      }
    } catch (utErr) {
      console.warn('[mediaUpload] UploadThing fallback skipped:', utErr?.message);
    }
  }

  // 3. Tertiary: Writable local disk (skip directly on Vercel read-only filesystem)
  if (!process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
    try {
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
    } catch (fsErr) {
      const code = fsErr?.code || '';
      if (code !== 'EROFS' && code !== 'EACCES' && code !== 'EPERM') {
        console.warn('[mediaUpload] Local disk fallback failed, trying MongoDB:', fsErr?.message);
      }
    }
  }

  // 3. Serverless / Read-Only FS Fallback: MongoDB MediaAsset
  if (buffer.length > MAX_MONGO_FALLBACK_BYTES) {
    throw new Error(
      'File exceeds 10 MB serverless fallback limit. Configure Cloudinary env vars for larger files.'
    );
  }

  await connectDB();
  const asset = await MediaAsset.create({
    name: safeOriginalName,
    mimeType: cleanMime,
    kind: rule.kind,
    size: buffer.length,
    data: buffer,
    uploadedBy: uploadedBy || null,
  });

  const assetId = String(asset._id);
  return {
    ok: true,
    provider: 'mongodb-media-fallback',
    usedFallback: true,
    url: `/api/media/${assetId}`,
    publicId: assetId,
    kind: rule.kind,
    mimeType: cleanMime,
    size: buffer.length,
    name: safeOriginalName,
  };
}
