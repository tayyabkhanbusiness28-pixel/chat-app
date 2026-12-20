import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import {
  ensureParticipant,
  getConversationMediaAndDocs,
  getPopulatedConversation,
} from '@/services/chatService';

export async function GET(request, context) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  if (searchParams.get('include') === 'assets') {
    const assets = await getConversationMediaAndDocs(id, me._id);
    if (!assets) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    return NextResponse.json({ ok: true, ...assets });
  }

  const conv = await ensureParticipant(id, me._id);
  if (!conv) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const populated = await getPopulatedConversation(id, me._id);
  return NextResponse.json({ ok: true, conversation: populated });
}

export async function PATCH(request, context) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await context.params;
  const conv = await ensureParticipant(id, me._id);
  if (!conv) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const body = await request.json();
  const action = body.action;

  const fieldMap = {
    pin: 'pinnedBy',
    archive: 'archivedBy',
    mute: 'mutedBy',
  };

  const field = fieldMap[action];
  if (!field) {
    return NextResponse.json({ error: 'Invalid conversation action.' }, { status: 400 });
  }

  const exists = conv[field].some((uid) => String(uid) === me._id);
  if (exists) {
    conv[field] = conv[field].filter((uid) => String(uid) !== me._id);
  } else {
    conv[field].push(me._id);
  }

  await conv.save();
  const updated = await getPopulatedConversation(conv._id, me._id);
  return NextResponse.json({ ok: true, conversation: updated });
}
