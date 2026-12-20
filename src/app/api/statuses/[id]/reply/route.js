import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { replyToStatus } from '@/services/statusService';

export async function POST(request, context) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { id } = await context.params;
    const body = await request.json();
    const result = await replyToStatus(id, me._id, body.content);
    if (!result) {
      return NextResponse.json({ error: 'Status not found or forbidden.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Reply failed.' }, { status: 400 });
  }
}
