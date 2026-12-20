import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import Group from '@/models/Group';
import Conversation from '@/models/Conversation';
import Message from '@/models/Message';
import { sanitizeText, sanitizeUrl } from '@/lib/sanitize';
import { isValidObjectId } from '@/lib/utils';
import {
  createAndPersistMessage,
  emitSocketEvent,
  getGroupForAdmin,
  getPopulatedConversation,
} from '@/services/chatService';

export async function PATCH(request, context) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await context.params;
  const group = await getGroupForAdmin(id, me._id);
  if (!group) {
    return NextResponse.json({ error: 'Only group admins can manage this group.' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const conv = await Conversation.findById(group.conversation);
    if (!conv) return NextResponse.json({ error: 'Group conversation missing.' }, { status: 404 });

    const changes = [];

    if (typeof body.name === 'string') {
      const nextName = sanitizeText(body.name, 80);
      if (nextName.length >= 2 && nextName !== group.name) {
        group.name = nextName;
        changes.push(`${me.name} renamed the group to "${nextName}"`);
      }
    }

    if (typeof body.description === 'string') {
      group.description = sanitizeText(body.description, 300);
    }

    if (typeof body.avatar === 'string') {
      group.avatar = sanitizeUrl(body.avatar);
    }

    if (Array.isArray(body.addMemberIds)) {
      for (const uid of body.addMemberIds) {
        const sid = String(uid);
        if (!isValidObjectId(sid)) continue;
        if (!group.members.some((m) => String(m) === sid)) {
          group.members.push(sid);
          conv.participants.push(sid);
        }
      }
      if (body.addMemberIds.length > 0) {
        changes.push(`${me.name} added member(s) to the group`);
      }
    }

    if (body.removeMemberId && isValidObjectId(String(body.removeMemberId))) {
      const targetId = String(body.removeMemberId);
      if (targetId !== String(group.creator)) {
        group.members = group.members.filter((m) => String(m) !== targetId);
        group.admins = group.admins.filter((a) => String(a) !== targetId);
        conv.participants = conv.participants.filter((p) => String(p) !== targetId);
        changes.push(`${me.name} removed a member`);
        emitSocketEvent(`user:${targetId}`, 'group:removed', {
          conversationId: String(conv._id),
          groupId: String(group._id),
        });
      }
    }

    if (body.toggleAdminId && isValidObjectId(String(body.toggleAdminId))) {
      const targetId = String(body.toggleAdminId);
      if (group.members.some((m) => String(m) === targetId)) {
        const isAlreadyAdmin = group.admins.some((a) => String(a) === targetId);
        if (isAlreadyAdmin && targetId !== String(group.creator)) {
          group.admins = group.admins.filter((a) => String(a) !== targetId);
        } else if (!isAlreadyAdmin) {
          group.admins.push(targetId);
        }
      }
    }

    await group.save();
    await conv.save();

    if (changes.length > 0) {
      await createAndPersistMessage({
        conversationId: String(conv._id),
        senderId: me._id,
        type: 'system',
        content: changes.join(' · '),
      });
    }

    const populated = await getPopulatedConversation(conv._id, me._id);
    emitSocketEvent(
      conv.participants.map((p) => `user:${String(p)}`),
      'conversation:updated',
      { conversationId: String(conv._id) }
    );

    return NextResponse.json({ ok: true, conversation: populated });
  } catch (err) {
    console.error('[PATCH /api/groups/[id]]', err);
    return NextResponse.json({ error: 'Failed to update group.' }, { status: 500 });
  }
}

export async function DELETE(request, context) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await context.params;
  const group = await getGroupForAdmin(id, me._id);
  if (!group) {
    return NextResponse.json({ error: 'Only group admins can delete this group.' }, { status: 403 });
  }

  await connectDB();
  const convId = String(group.conversation);
  const participantRooms = group.members.map((m) => `user:${String(m)}`);

  await Message.deleteMany({ conversation: convId });
  await Conversation.findByIdAndDelete(convId);
  await Group.findByIdAndDelete(group._id);

  emitSocketEvent(participantRooms, 'conversation:deleted', { conversationId: convId });

  return NextResponse.json({ ok: true, deletedConversationId: convId });
}
