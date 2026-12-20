import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { reactToStatus } from '@/services/statusService';

export async function POST(request, context) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { id } = await context.params;
    const body = await request.json();
    const status = await reactToStatus(id, me._id, body.emoji);
    if (!status) {
      return NextResponse.json({ error: 'Status not found or forbidden.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, status });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Reaction failed.' }, { status: 400 });
  }
}
