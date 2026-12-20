import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import Message from '@/models/Message';
import { escapeRegex, sanitizeText } from '@/lib/sanitize';
import { createAndPersistMessage, ensureParticipant } from '@/services/chatService';

export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const conversationId = searchParams.get('conversationId') || '';
  const q = sanitizeText(searchParams.get('q') || '', 80);
  const limit = Math.min(100, Math.max(10, Number(searchParams.get('limit') || 60)));

  const conv = await ensureParticipant(conversationId, me._id);
  if (!conv) {
    return NextResponse.json({ error: 'Forbidden conversation access.' }, { status: 403 });
  }

  const query = {
    conversation: conversationId,
    deletedBy: { $ne: me._id },
  };

  if (q) {
    query.content = new RegExp(escapeRegex(q), 'i');
    query.deletedForEveryone = false;
  }

  const messages = await Message.find(query)
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('sender', 'name username avatar isOnline')
    .populate('forwardedFrom', 'name username avatar')
    .populate({
      path: 'replyTo',
      select: 'content type sender deletedForEveryone attachments',
      populate: { path: 'sender', select: 'name username' },
    })
    .lean();

  return NextResponse.json({ ok: true, messages: messages.reverse() });
}

export async function POST(request) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await request.json();
    const message = await createAndPersistMessage({
      conversationId: String(body.conversationId || ''),
      senderId: me._id,
      type: body.type || 'text',
      content: body.content || '',
      attachments: body.attachments || [],
      replyToId: body.replyTo || null,
      forwardedFromId: body.forwardedFrom || null,
    });

    return NextResponse.json({ ok: true, message }, { status: 201 });
  } catch (err) {
    const status = err.message === 'Unauthorized conversation access' ? 403 : 400;
    return NextResponse.json({ error: err.message || 'Failed to send message.' }, { status });
  }
}
