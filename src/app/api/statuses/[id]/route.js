import { NextResponse, connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { deleteStatusRecord, getAuthorizedStatus } from '@/services/statusService';

export async function GET(request, context) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await context.params;
  const status = await getAuthorizedStatus(id, me._id);
  if (!status) {
    return NextResponse.json({ error: 'Status not found or expired.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, status });
}

export async function DELETE(request, context) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await context.params;
  const deleted = await deleteStatusRecord(id, me._id);
  if (!deleted) {
    return NextResponse.json({ error: 'Status not found or forbidden.' }, { status: 404 });
  }
  return NextResponse.json(deleted);
}
