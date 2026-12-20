import mongoose from 'mongoose';
import { format, subDays } from 'date-fns';
import { connectDB } from '../lib/db.js';
import { escapeRegex, sanitizeText } from '../lib/sanitize.js';
import User from '../models/User.js';
import Conversation from '../models/Conversation.js';
import Group from '../models/Group.js';
import Message from '../models/Message.js';
import Call from '../models/Call.js';
import MediaAsset from '../models/MediaAsset.js';
import Notification from '../models/Notification.js';

export function resolveDateRange(rangeParam = '30d') {
  const map = { '7d': 7, '30d': 30, '90d': 90, all: null };
  const key = Object.prototype.hasOwnProperty.call(map, rangeParam) ? rangeParam : '30d';
  const days = map[key];
  const since = days ? subDays(new Date(), days - 1) : null;
  if (since) since.setHours(0, 0, 0, 0);
  return { range: key, days, since };
}

function buildDateBuckets(days = 14) {
  const count = Math.min(30, days || 14);
  const buckets = [];
  const today = new Date();
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = subDays(today, i);
    buckets.push({
      iso: format(d, 'yyyy-MM-dd'),
      label: format(d, 'MMM d'),
    });
  }
  return buckets;
}

export async function getDashboardAnalytics({
  user,
  range = '30d',
  search = '',
  page = 1,
  limit = 8,
}) {
  await connectDB();
  const isAdmin = user.role === 'admin';
  const { range: cleanRange, days, since } = resolveDateRange(range);
  const createdFilter = since ? { createdAt: { $gte: since } } : {};

  // Ping MongoDB for real latency
  const pingStart = performance.now();
  let dbPingMs = null;
  try {
    await mongoose.connection.db.admin().ping();
    dbPingMs = Number((performance.now() - pingStart).toFixed(2));
  } catch {
    dbPingMs = null;
  }

  // Scope conversations to user unless admin
  const userConvIds = isAdmin
    ? null
    : await Conversation.find({ participants: user._id }).distinct('_id');

  const msgBaseFilter = {
    deletedForEveryone: false,
    ...createdFilter,
    ...(userConvIds ? { conversation: { $in: userConvIds } } : {}),
  };

  const callBaseFilter = {
    ...createdFilter,
    ...(userConvIds
      ? { $or: [{ callerId: user._id }, { receiverId: user._id }, { participants: user._id }] }
      : {}),
  };

  const safeSearch = sanitizeText(search, 80);
  const activityFilter = {
    ...msgBaseFilter,
    ...(safeSearch ? { content: new RegExp(escapeRegex(safeSearch), 'i') } : {}),
  };

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(25, Math.max(5, Number(limit) || 8));
  const skip = (safePage - 1) * safeLimit;

  const [
    totalUsers,
    onlineUsersCount,
    totalConversations,
    totalGroups,
    totalMessages,
    audioCalls,
    videoCalls,
    sharedAttachmentMsgs,
    onlineList,
    activityTotal,
    activityDocs,
    messageAgg,
    signupAgg,
    activeSenderAgg,
    callAgg,
    callTotalsAgg,
    mediaAssetAgg,
    messageAttachmentBytesAgg,
    systemNotifications,
    managedUsers,
  ] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments({ isOnline: true }),
    isAdmin
      ? Conversation.countDocuments(createdFilter)
      : Conversation.countDocuments({ participants: user._id, ...createdFilter }),
    isAdmin
      ? Group.countDocuments(createdFilter)
      : Group.countDocuments({ members: user._id, ...createdFilter }),
    Message.countDocuments(msgBaseFilter),
    Call.countDocuments({ ...callBaseFilter, callType: 'audio' }),
    Call.countDocuments({ ...callBaseFilter, callType: 'video' }),
    Message.countDocuments({ ...msgBaseFilter, 'attachments.0': { $exists: true } }),
    User.find({ isOnline: true })
      .sort({ lastSeen: -1 })
      .limit(16)
      .select('name username avatar bio role isOnline lastSeen')
      .lean(),
    Message.countDocuments(activityFilter),
    Message.find(activityFilter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .populate('sender', 'name username avatar')
      .populate({
        path: 'conversation',
        select: 'isGroup group',
        populate: { path: 'group', select: 'name' },
      })
      .lean(),
    Message.aggregate([
      { $match: msgBaseFilter },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          total: { $sum: 1 },
          text: { $sum: { $cond: [{ $eq: ['$type', 'text'] }, 1, 0] } },
          media: {
            $sum: {
              $cond: [{ $in: ['$type', ['image', 'video', 'document', 'voice']] }, 1, 0],
            },
          },
        },
      },
    ]),
    User.aggregate([
      { $match: createdFilter },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          signups: { $sum: 1 },
        },
      },
    ]),
    Message.aggregate([
      { $match: msgBaseFilter },
      {
        $group: {
          _id: {
            day: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            sender: '$sender',
          },
        },
      },
      { $group: { _id: '$_id.day', activeUsers: { $sum: 1 } } },
    ]),
    Call.aggregate([
      { $match: callBaseFilter },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          audio: { $sum: { $cond: [{ $eq: ['$callType', 'audio'] }, 1, 0] } },
          video: { $sum: { $cond: [{ $eq: ['$callType', 'video'] }, 1, 0] } },
          missed: { $sum: { $cond: ['$missedCall', 1, 0] } },
        },
      },
    ]),
    Call.aggregate([
      { $match: callBaseFilter },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ['$callStatus', 'ended'] }, 1, 0] } },
          missed: { $sum: { $cond: ['$missedCall', 1, 0] } },
          rejected: { $sum: { $cond: [{ $eq: ['$callStatus', 'rejected'] }, 1, 0] } },
          totalDurationSec: { $sum: '$duration' },
        },
      },
    ]),
    MediaAsset.aggregate([
      {
        $match: {
          ...createdFilter,
          ...(isAdmin ? {} : { uploadedBy: user._id }),
        },
      },
      {
        $group: {
          _id: '$kind',
          files: { $sum: 1 },
          bytes: { $sum: '$size' },
        },
      },
    ]),
    Message.aggregate([
      { $match: { ...msgBaseFilter, 'attachments.0': { $exists: true } } },
      { $unwind: '$attachments' },
      {
        $group: {
          _id: '$attachments.kind',
          files: { $sum: 1 },
          bytes: { $sum: '$attachments.size' },
        },
      },
    ]),
    Notification.find(isAdmin ? {} : { recipient: user._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('sender', 'name username avatar')
      .lean(),
    isAdmin
      ? User.find({})
          .sort({ createdAt: -1 })
          .limit(20)
          .select('name username email role isOnline lastSeen createdAt')
          .lean()
      : Promise.resolve([]),
  ]);

  // Build continuous time-series buckets
  const buckets = buildDateBuckets(days || 14);
  const msgMap = new Map(messageAgg.map((r) => [r._id, r]));
  const signupMap = new Map(signupAgg.map((r) => [r._id, r.signups]));
  const activeMap = new Map(activeSenderAgg.map((r) => [r._id, r.activeUsers]));
  const callMap = new Map(callAgg.map((r) => [r._id, r]));

  const messageSeries = buckets.map((b) => {
    const row = msgMap.get(b.iso);
    return {
      date: b.label,
      iso: b.iso,
      total: row?.total || 0,
      text: row?.text || 0,
      media: row?.media || 0,
    };
  });

  const userSeries = buckets.map((b) => ({
    date: b.label,
    iso: b.iso,
    signups: signupMap.get(b.iso) || 0,
    activeUsers: activeMap.get(b.iso) || 0,
  }));

  const callSeries = buckets.map((b) => {
    const row = callMap.get(b.iso);
    return {
      date: b.label,
      iso: b.iso,
      audio: row?.audio || 0,
      video: row?.video || 0,
      missed: row?.missed || 0,
    };
  });

  const callTotals = callTotalsAgg[0] || {
    total: 0,
    completed: 0,
    missed: 0,
    rejected: 0,
    totalDurationSec: 0,
  };

  // Merge storage breakdown across Message attachments and MediaAsset docs
  const storageMap = new Map([
    ['image', { kind: 'image', files: 0, bytes: 0 }],
    ['video', { kind: 'video', files: 0, bytes: 0 }],
    ['voice', { kind: 'voice', files: 0, bytes: 0 }],
    ['document', { kind: 'document', files: 0, bytes: 0 }],
  ]);

  for (const row of messageAttachmentBytesAgg) {
    const entry = storageMap.get(row._id || 'document') || storageMap.get('document');
    entry.files += row.files || 0;
    entry.bytes += row.bytes || 0;
  }
  // Add MediaAsset bytes that aren't duplicated, or report MediaAsset count if higher
  let mediaAssetCount = 0;
  for (const row of mediaAssetAgg) {
    mediaAssetCount += row.files || 0;
    const entry = storageMap.get(row._id || 'document') || storageMap.get('document');
    if (entry.files === 0) {
      entry.files += row.files || 0;
      entry.bytes += row.bytes || 0;
    }
  }

  const byKind = Array.from(storageMap.values());
  const totalStorageBytes = byKind.reduce((acc, item) => acc + item.bytes, 0);
  const totalStorageFiles = Math.max(
    sharedAttachmentMsgs,
    mediaAssetCount,
    byKind.reduce((acc, item) => acc + item.files, 0)
  );

  const io = globalThis.__chatwaveIO;
  const systemStatus = {
    mongodb: {
      connected: mongoose.connection.readyState === 1,
      readyState: mongoose.connection.readyState,
      database: mongoose.connection.name || 'chatwave',
      pingMs: dbPingMs,
    },
    socketIo: {
      active: Boolean(io),
      transport: io ? 'websocket' : 'rest-polling-fallback',
      connections: io?.engine?.clientsCount || 0,
      activeCalls: globalThis.__chatwaveActiveCalls?.size || 0,
    },
  };

  const recentActivity = activityDocs.map((m) => ({
    _id: String(m._id),
    type: m.type,
    content: m.content || `[${m.type}]`,
    createdAt: m.createdAt,
    sender: m.sender,
    conversationName: m.conversation?.isGroup
      ? m.conversation.group?.name || 'Group Chat'
      : 'Direct Message',
  }));

  return {
    ok: true,
    range: cleanRange,
    scope: isAdmin ? 'admin' : 'personal',
    role: user.role || 'user',
    stats: {
      totalUsers,
      onlineUsers: onlineUsersCount,
      totalConversations,
      totalMessages,
      audioCalls,
      videoCalls,
      totalGroups,
      sharedFiles: totalStorageFiles,
    },
    messageSeries,
    userSeries,
    callAnalytics: {
      total: callTotals.total,
      audioCount: audioCalls,
      videoCount: videoCalls,
      completedCount: callTotals.completed,
      missedCount: callTotals.missed,
      rejectedCount: callTotals.rejected,
      avgDurationSec:
        callTotals.completed > 0
          ? Math.round(callTotals.totalDurationSec / callTotals.completed)
          : 0,
      series: callSeries,
    },
    storageAnalytics: {
      totalBytes: totalStorageBytes,
      totalFiles: totalStorageFiles,
      byKind,
    },
    systemStatus,
    onlineList,
    recentActivity,
    activityPagination: {
      page: safePage,
      limit: safeLimit,
      total: activityTotal,
      totalPages: Math.max(1, Math.ceil(activityTotal / safeLimit)),
    },
    systemNotifications,
    managedUsers,
  };
}
