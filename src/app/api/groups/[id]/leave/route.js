import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import Group from '@/models/Group';
import Conversation from '@/models/Conversation';
import { isValidObjectId } from '@/lib/utils';
import { createAndPersistMessage, emitSocketEvent } from '@/services/chatService';

export async function POST(request, context) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await context.params;
  if (!isValidObjectId(id)) return NextResponse.json({ error: 'Invalid group ID.' }, { status: 400 });

  await connectDB();
  const group = await Group.findById(id);
  if (!group || !group.members.some((m) => String(m) === me._id)) {
    return NextResponse.json({ error: 'Not a member of this group.' }, { status: 403 });
  }

  const conv = await Conversation.findById(group.conversation);
  if (!conv) return NextResponse.json({ error: 'Conversation missing.' }, { status: 404 });

  group.members = group.members.filter((m) => String(m) !== me._id);
  group.admins = group.admins.filter((a) => String(a) !== me._id);
  conv.participants = conv.participants.filter((p) => String(p) !== me._id);

  if (group.members.length > 0 && group.admins.length === 0) {
    group.admins.push(group.members[0]);
  }

  await group.save();
  await conv.save();

  if (conv.participants.length > 0) {
    await createAndPersistMessage({
      conversationId: String(conv._id),
      senderId: conv.participants[0],
      type: 'system',
      content: `${me.name} left the group`,
    });
  }

  emitSocketEvent(`user:${me._id}`, 'conversation:deleted', { conversationId: String(conv._id) });
  emitSocketEvent(
    conv.participants.map((p) => `user:${String(p)}`),
    'conversation:updated',
    { conversationId: String(conv._id) }
  );

  return NextResponse.json({ ok: true, leftConversationId: String(conv._id) });
}
