import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { connectDB } from '@/lib/db';
import MediaAsset from '@/models/MediaAsset';
import { isValidObjectId } from '@/lib/utils';

export async function GET(_request, context) {
  await connection();
  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid media ID' }, { status: 400 });
  }

  await connectDB();
  const asset = await MediaAsset.findById(id).lean();
  if (!asset || !asset.data) {
    return NextResponse.json({ error: 'Media not found' }, { status: 404 });
  }

  const raw = asset.data.buffer ? Buffer.from(asset.data.buffer) : Buffer.from(asset.data);
  const body = new Uint8Array(raw);

  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': asset.mimeType || 'application/octet-stream',
      'Content-Length': String(body.byteLength),
      'Content-Disposition': `inline; filename="${String(asset.name || 'file').replace(/"/g, '')}"`,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
