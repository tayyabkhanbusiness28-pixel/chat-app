import { NextResponse, connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { uploadMediaWithFallback } from '@/lib/connectors/mediaUpload';

export async function GET() {
  await connection();
  return NextResponse.json({
    ok: true,
    endpoint: '/api/uploadthing',
    configured: Boolean(process.env.UPLOADTHING_TOKEN),
    fallbackChain: ['cloudinary-upload', 'uploadthing-upload', 'local-upload-fallback', 'mongodb-media-fallback'],
  });
}

export async function POST(request) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const ip = getClientIp(request);
  const limit = checkRateLimit(`uploadthing:${me._id}:${ip}`, 25, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Upload limit reached. Retry in ${limit.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'File field is required.' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadMediaWithFallback({
      buffer,
      mimeType: file.type,
      originalName: file.name,
      folder: 'chatwave/files',
      uploadedBy: me._id,
    });

    return NextResponse.json({ ok: true, file: uploaded }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Upload failed.' }, { status: 400 });
  }
}
