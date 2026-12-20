import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { recordStatusView } from '@/services/statusService';

export async function POST(request, context) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await context.params;
  const status = await recordStatusView(id, me._id);
  if (!status) {
    return NextResponse.json({ error: 'Status not found or forbidden.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, status });
}
