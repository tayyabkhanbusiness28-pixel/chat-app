import { NextResponse, connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { statusCreateSchema } from '@/lib/validators';
import { createStatusRecord, listGroupedStatuses } from '@/services/statusService';

export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const grouped = await listGroupedStatuses(me._id);
    return NextResponse.json({ ok: true, ...grouped });
  } catch (err) {
    console.error('[GET /api/statuses]', err);
    return NextResponse.json({ error: 'Failed to load statuses.' }, { status: 500 });
  }
}

export async function POST(request) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const raw = await request.json();
    const parsed = statusCreateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid status payload.' },
        { status: 400 }
      );
    }

    const status = await createStatusRecord(me._id, parsed.data);
    return NextResponse.json({ ok: true, status }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to publish status.' }, { status: 400 });
  }
}
