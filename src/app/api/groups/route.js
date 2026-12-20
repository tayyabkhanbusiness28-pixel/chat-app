import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import Group from '@/models/Group';
import Conversation from '@/models/Conversation';
import Notification from '@/models/Notification';
import { sanitizeText, sanitizeUrl } from '@/lib/sanitize';
import { isValidObjectId } from '@/lib/utils';
import {
  createAndPersistMessage,
  emitSocketEvent,
  getPopulatedConversation,
} from '@/services/chatService';

export async function POST(request) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await request.json();
    const name = sanitizeText(body.name, 80);
    const description = sanitizeText(body.description || '', 300);
    const avatar = sanitizeUrl(body.avatar || '');
    const rawMembers = Array.isArray(body.memberIds) ? body.memberIds : [];

    if (name.length < 2) {
      return NextResponse.json(
        { error: 'Group name must be at least 2 characters.' },
        { status: 400 }
      );
    }

    const memberSet = new Set([me._id]);
    for (const id of rawMembers) {
      if (isValidObjectId(String(id))) memberSet.add(String(id));
    }
    const members = Array.from(memberSet);

    await connectDB();
    const group = await Group.create({
      name,
      description,
      avatar,
      creator: me._id,
      admins: [me._id],
      members,
    });

    const conv = await Conversation.create({
      isGroup: true,
      participants: members,
      group: group._id,
      lastMessageAt: new Date(),
    });

    group.conversation = conv._id;
    await group.save();

    await createAndPersistMessage({
      conversationId: String(conv._id),
      senderId: me._id,
      type: 'system',
      content: `${me.name} created group "${name}"`,
    });

    const invites = members
      .filter((id) => id !== me._id)
      .map((recipient) => ({
        recipient,
        sender: me._id,
        type: 'group_invite',
        title: `Added to ${name}`,
        body: `${me.name} added you to group ${name}`,
        conversation: conv._id,
      }));
    if (invites.length > 0) await Notification.insertMany(invites);

    const populated = await getPopulatedConversation(conv._id, me._id);
    emitSocketEvent(
      members.map((id) => `user:${id}`),
      'conversation:new',
      { conversationId: String(conv._id) }
    );

    return NextResponse.json({ ok: true, conversation: populated, group }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/groups]', err);
    return NextResponse.json({ error: 'Failed to create group.' }, { status: 500 });
  }
}
