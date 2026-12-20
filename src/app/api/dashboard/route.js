import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { format, subDays, subMonths, startOfDay, startOfMonth } from 'date-fns';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import User from '@/models/User';
import Conversation from '@/models/Conversation';
import Message from '@/models/Message';
import Group from '@/models/Group';
import Call from '@/models/Call';

export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await connectDB();
  const userConvIds = await Conversation.find({ participants: me._id }).distinct('_id');
  const myConvSet = new Set(userConvIds.map(String));

  const now = new Date();
  const elevenDaysAgo = startOfDay(subDays(now, 10));
  const sixMonthsAgo = startOfMonth(subMonths(now, 5));

  const [
    totalUsers,
    onlineUsersCount,
    totalConversations,
    totalGroups,
    myMessagesCount,
    readMessagesCount,
    myCalls,
    onlineList,
    recentMessages,
    dailyAgg,
    monthlyAgg,
  ] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments({ isOnline: true }),
    Conversation.countDocuments({ participants: me._id }),
    Group.countDocuments({ members: me._id }),
    Message.countDocuments({ conversation: { $in: userConvIds }, deletedForEveryone: false }),
    Message.countDocuments({
      conversation: { $in: userConvIds },
      deletedForEveryone: false,
      'readBy.1': { $exists: true },
    }),
    Call.find({
      $or: [{ callerId: me._id }, { receiverId: me._id }, { participants: me._id }],
    })
      .select('callType callStatus duration missedCall')
      .lean(),
    User.find({ isOnline: true })
      .sort({ lastSeen: -1 })
      .limit(10)
      .select('name username avatar bio isOnline lastSeen')
      .lean(),
    Message.find({ conversation: { $in: userConvIds }, deletedForEveryone: false })
      .sort({ createdAt: -1 })
      .limit(15)
      .populate('sender', 'name username avatar')
      .populate({
        path: 'conversation',
        select: 'isGroup group participants',
        populate: { path: 'group', select: 'name' },
      })
      .lean(),
    Message.aggregate([
      {
        $match: {
          conversation: { $in: userConvIds },
          deletedForEveryone: false,
          createdAt: { $gte: elevenDaysAgo },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
    ]),
    Message.aggregate([
      {
        $match: {
          conversation: { $in: userConvIds },
          deletedForEveryone: false,
          createdAt: { $gte: sixMonthsAgo },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const dailyMap = new Map(dailyAgg.map((d) => [d._id, d.count]));
  const dailySeries = [];
  for (let i = 10; i >= 0; i -= 1) {
    const d = subDays(now, i);
    const key = format(d, 'yyyy-MM-dd');
    dailySeries.push({
      key,
      label: format(d, 'EEE'),
      fullDate: format(d, 'd MMMM'),
      count: dailyMap.get(key) || 0,
    });
  }

  const monthlyMap = new Map(monthlyAgg.map((m) => [m._id, m.count]));
  const monthlySeries = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = subMonths(now, i);
    const key = format(d, 'yyyy-MM');
    monthlySeries.push({
      key,
      label: format(d, 'MMM'),
      fullDate: format(d, 'MMMM yyyy'),
      count: monthlyMap.get(key) || 0,
    });
  }

  const totalCalls = myCalls.length;
  const videoCalls = myCalls.filter((c) => c.callType === 'video').length;
  const audioCalls = myCalls.filter((c) => c.callType === 'audio').length;
  const missedCalls = myCalls.filter((c) => c.missedCall || c.callStatus === 'missed').length;
  const totalCallSeconds = myCalls.reduce((sum, c) => sum + Number(c.duration || 0), 0);
  const totalCallMinutes = Math.round((totalCallSeconds / 60) * 10) / 10;

  const readRatePercent =
    myMessagesCount > 0 ? Math.min(100, Math.round((readMessagesCount / myMessagesCount) * 100)) : 100;
  const onlineSharePercent =
    totalUsers > 0 ? Math.min(100, Math.round((onlineUsersCount / totalUsers) * 100)) : 0;

  const recentActivity = recentMessages
    .filter((m) => m.conversation && myConvSet.has(String(m.conversation._id)))
    .map((m) => ({
      _id: String(m._id),
      type: m.type,
      content: m.content || `[${m.type}]`,
      createdAt: m.createdAt,
      sender: m.sender,
      status:
        m.type === 'call'
          ? 'Call'
          : (m.readBy || []).length > 1
          ? 'Read'
          : 'Delivered',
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
      totalMessages: myMessagesCount,
      totalCalls,
      videoCalls,
      audioCalls,
      missedCalls,
      totalCallMinutes,
      readRatePercent,
      onlineSharePercent,
    },
    dailySeries,
    monthlySeries,
    onlineList,
    recentActivity,
  });
}
