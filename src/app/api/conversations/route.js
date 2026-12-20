import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import Conversation from '@/models/Conversation';
import User from '@/models/User';
import { isValidObjectId } from '@/lib/utils';
import {
  emitSocketEvent,
  formatConversationForUser,
  getPopulatedConversation,
} from '@/services/chatService';
import { syncContactPair } from '@/services/contactService';

export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await connectDB();
  const conversations = await Conversation.find({ participants: me._id })
    .sort({ lastMessageAt: -1 })
    .populate('participants', 'name username email avatar bio isOnline lastSeen')
    .populate({
      path: 'group',
      populate: [
        { path: 'members', select: 'name username avatar isOnline lastSeen' },
        { path: 'admins', select: 'name username avatar' },
      ],
    })
    .populate({
      path: 'lastMessage',
      populate: { path: 'sender', select: 'name username avatar' },
    })
    .lean();

  const formatted = conversations
    .map((c) => formatConversationForUser(c, me._id))
    .sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return new Date(b.lastMessageAt) - new Date(a.lastMessageAt);
    });

  return NextResponse.json({ ok: true, conversations: formatted });
}

export async function POST(request) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await request.json();
    const participantId = String(body.participantId || '');

    if (!isValidObjectId(participantId) || participantId === me._id) {
      return NextResponse.json({ error: 'Valid participantId is required.' }, { status: 400 });
    }

    await connectDB();
    const targetUser = await User.findById(participantId).select('_id').lean();
    if (!targetUser) {
      return NextResponse.json({ error: 'Recipient user not found.' }, { status: 404 });
    }

    let conv = await Conversation.findOne({
      isGroup: false,
      participants: { $all: [me._id, participantId], $size: 2 },
    });

    let created = false;
    if (!conv) {
      conv = await Conversation.create({
        isGroup: false,
        participants: [me._id, participantId],
        lastMessageAt: new Date(),
      });
      created = true;
    }

    await syncContactPair(me._id, participantId);
    const populated = await getPopulatedConversation(conv._id, me._id);

    if (created) {
      emitSocketEvent([`user:${me._id}`, `user:${participantId}`], 'conversation:new', {
        conversationId: String(conv._id),
      });
    }

    return NextResponse.json({ ok: true, conversation: populated }, { status: created ? 201 : 200 });
  } catch (err) {
    console.error('[POST /api/conversations]', err);
    return NextResponse.json({ error: 'Failed to create conversation.' }, { status: 500 });
  }
}
