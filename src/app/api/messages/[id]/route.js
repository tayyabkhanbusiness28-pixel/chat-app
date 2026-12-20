import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import Message from '@/models/Message';
import { sanitizeText } from '@/lib/sanitize';
import { isValidObjectId } from '@/lib/utils';
import {
  createAndPersistMessage,
  emitSocketEvent,
  ensureParticipant,
  getPopulatedMessage,
} from '@/services/chatService';

export async function PATCH(request, context) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid message ID.' }, { status: 400 });
  }

  await connectDB();
  const msg = await Message.findById(id);
  if (!msg) return NextResponse.json({ error: 'Message not found.' }, { status: 404 });

  const conv = await ensureParticipant(String(msg.conversation), me._id);
  if (!conv) return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });

  const body = await request.json();
  const action = body.action;

  if (action === 'edit') {
    if (String(msg.sender) !== me._id || msg.deletedForEveryone) {
      return NextResponse.json({ error: 'Only the sender can edit this message.' }, { status: 403 });
    }
    const nextContent = sanitizeText(body.content, 4000);
    if (!nextContent) {
      return NextResponse.json({ error: 'Message content cannot be empty.' }, { status: 400 });
    }
    msg.content = nextContent;
    msg.isEdited = true;
    msg.editedAt = new Date();
    await msg.save();

    const populated = await getPopulatedMessage(msg._id);
    emitSocketEvent(`conv:${msg.conversation}`, 'message:updated', {
      conversationId: String(msg.conversation),
      message: populated,
    });
    return NextResponse.json({ ok: true, message: populated });
  }

  if (action === 'deleteForEveryone') {
    if (String(msg.sender) !== me._id) {
      return NextResponse.json({ error: 'Only the sender can delete for everyone.' }, { status: 403 });
    }
    msg.deletedForEveryone = true;
    msg.content = 'This message was deleted';
    msg.attachments = [];
    await msg.save();

    const populated = await getPopulatedMessage(msg._id);
    emitSocketEvent(`conv:${msg.conversation}`, 'message:updated', {
      conversationId: String(msg.conversation),
      message: populated,
    });
    return NextResponse.json({ ok: true, message: populated });
  }

  if (action === 'deleteForMe') {
    await Message.findByIdAndUpdate(msg._id, { $addToSet: { deletedBy: me._id } });
    return NextResponse.json({ ok: true, deletedId: String(msg._id) });
  }

  if (action === 'react') {
    const emoji = sanitizeText(body.emoji, 16);
    if (!emoji) return NextResponse.json({ error: 'Emoji is required.' }, { status: 400 });

    const existingIdx = msg.reactions.findIndex(
      (r) => String(r.user) === me._id && r.emoji === emoji
    );
    if (existingIdx >= 0) {
      msg.reactions.splice(existingIdx, 1);
    } else {
      msg.reactions.push({ emoji, user: me._id });
    }
    await msg.save();

    const populated = await getPopulatedMessage(msg._id);
    emitSocketEvent(`conv:${msg.conversation}`, 'message:updated', {
      conversationId: String(msg.conversation),
      message: populated,
    });
    return NextResponse.json({ ok: true, message: populated });
  }

  if (action === 'forward') {
    const targetConversationId = String(body.targetConversationId || '');
    const forwarded = await createAndPersistMessage({
      conversationId: targetConversationId,
      senderId: me._id,
      type: msg.type === 'system' ? 'text' : msg.type,
      content: msg.content,
      attachments: msg.attachments,
      forwardedFromId: msg.sender,
    });
    return NextResponse.json({ ok: true, message: forwarded });
  }

  return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
}
