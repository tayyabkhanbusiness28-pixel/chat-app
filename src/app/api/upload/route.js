import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { uploadMediaWithFallback } from '@/lib/connectors/mediaUpload';

export async function POST(request) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const ip = getClientIp(request);
  const limit = checkRateLimit(`upload:${me._id}:${ip}`, 25, 60_000);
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

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const uploaded = await uploadMediaWithFallback({
      buffer,
      mimeType: file.type,
      originalName: file.name,
      folder: 'chatwave',
      uploadedBy: me._id,
    });

    return NextResponse.json({ ok: true, file: uploaded }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Upload failed.' }, { status: 400 });
  }
}
