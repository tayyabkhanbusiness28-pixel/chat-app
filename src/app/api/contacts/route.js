import { NextResponse, connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { listUserContacts, upsertUserContact } from '@/services/contactService';

export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const contacts = await listUserContacts(me._id);
    return NextResponse.json({ ok: true, contacts });
  } catch (err) {
    console.error('[GET /api/contacts]', err);
    return NextResponse.json({ error: 'Failed to load contacts.' }, { status: 500 });
  }
}

export async function POST(request) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await request.json();
    const contact = await upsertUserContact(me._id, {
      contactUserId: body.contactUserId,
      nickname: body.nickname,
      blocked: body.blocked,
      muted: body.muted,
    });
    return NextResponse.json({ ok: true, contact }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to save contact.' }, { status: 400 });
  }
}

export async function PATCH(request) {
  return POST(request);
}
