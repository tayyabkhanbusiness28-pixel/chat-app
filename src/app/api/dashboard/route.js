import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import User from '@/models/User';
import Conversation from '@/models/Conversation';
import Message from '@/models/Message';
import Group from '@/models/Group';

export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await connectDB();
  const [totalUsers, onlineUsersCount, totalConversations, totalGroups, totalMessages, onlineList, recentMessages] =
    await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ isOnline: true }),
      Conversation.countDocuments({ participants: me._id }),
      Group.countDocuments({ members: me._id }),
      Message.countDocuments({ deletedForEveryone: false }),
      User.find({ isOnline: true })
        .sort({ lastSeen: -1 })
        .limit(12)
        .select('name username avatar bio isOnline lastSeen')
        .lean(),
      Message.find({ deletedForEveryone: false })
        .sort({ createdAt: -1 })
        .limit(12)
        .populate('sender', 'name username avatar')
        .populate({
          path: 'conversation',
          select: 'isGroup group participants',
          populate: { path: 'group', select: 'name' },
        })
        .lean(),
    ]);

  const userConvIds = await Conversation.find({ participants: me._id }).distinct('_id');
  const myConvSet = new Set(userConvIds.map(String));

  const recentActivity = recentMessages
    .filter((m) => m.conversation && myConvSet.has(String(m.conversation._id)))
    .map((m) => ({
      _id: String(m._id),
      type: m.type,
      content: m.content || `[${m.type}]`,
      createdAt: m.createdAt,
      sender: m.sender,
      conversationName: m.conversation.isGroup
        ? m.conversation.group?.name || 'Group Chat'
        : 'Direct Message',
    }));

  return NextResponse.json({
    ok: true,
    stats: {
      totalUsers,
      onlineUsers: onlineUsersCount,
      totalConversations,
      totalGroups,
      totalMessages,
    },
    onlineList,
    recentActivity,
  });
}
