import { connectDB } from '../lib/db.js';
import { escapeRegex } from '../lib/sanitize.js';
import { isValidObjectId } from '../lib/utils.js';
import Call from '../models/Call.js';
import CallHistory from '../models/CallHistory.js';
import Conversation from '../models/Conversation.js';
import Group from '../models/Group.js';
import User from '../models/User.js';

const USER_SELECT = 'name username avatar isOnline lastSeen';
const ALLOWED_STATUSES = ['initiated', 'ringing', 'connected', 'ended', 'missed', 'rejected', 'busy'];

/**
 * Normalize Call or CallHistory payload fields into a canonical CallHistory document shape.
 */
function buildHistoryFields(callDoc) {
  const status = ALLOWED_STATUSES.includes(callDoc.callStatus) ? callDoc.callStatus : 'initiated';
  const duration = Math.max(0, Number(callDoc.duration) || 0);
  const participants = Array.isArray(callDoc.participants) && callDoc.participants.length > 0
    ? callDoc.participants
    : [callDoc.callerId, callDoc.receiverId].filter(Boolean);

  return {
    callId: callDoc.callId || callDoc._id || null,
    callerId: callDoc.callerId,
    receiverId: callDoc.receiverId || null,
    conversationId: callDoc.conversationId,
    participants,
    isGroupCall: Boolean(callDoc.isGroupCall),
    callType: callDoc.callType === 'video' ? 'video' : 'audio',
    callStatus: status,
    duration,
    missedCall: Boolean(callDoc.missedCall || status === 'missed' || status === 'busy'),
    startedAt: callDoc.startedAt || callDoc.createdAt || new Date(),
    endedAt: callDoc.endedAt || null,
  };
}

/**
 * Idempotently upsert a Call document into CallHistory without resetting deletedBy.
 */
export async function syncCallToHistory(callDoc) {
  if (!callDoc?._id || !callDoc.callerId || !callDoc.conversationId) return null;
  await connectDB();
  const fields = buildHistoryFields(callDoc);
  return CallHistory.findOneAndUpdate(
    { callId: callDoc._id },
    { $set: fields },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

/**
 * Update both Call and CallHistory atomically for socket/API lifecycle transitions.
 */
export async function updateCallLifecycle(callId, setFields) {
  if (!isValidObjectId(callId)) return null;
  await connectDB();
  const updatedCall = await Call.findByIdAndUpdate(
    callId,
    { $set: setFields },
    { new: true }
  );
  if (updatedCall) {
    await syncCallToHistory(updatedCall);
  }
  return updatedCall;
}

/**
 * Backfill any historical Call records for a user that have not yet been mirrored to CallHistory.
 */
async function backfillUserCallHistory(userId) {
  const existingCallIds = await CallHistory.distinct('callId', {
    participants: userId,
    callId: { $ne: null },
  });

  const missingCalls = await Call.find({
    $or: [{ callerId: userId }, { receiverId: userId }, { participants: userId }],
    _id: { $nin: existingCallIds },
  })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  if (missingCalls.length === 0) return;

  await CallHistory.bulkWrite(
    missingCalls.map((call) => ({
      updateOne: {
        filter: { callId: call._id },
        update: { $setOnInsert: buildHistoryFields(call) },
        upsert: true,
      },
    })),
    { ordered: false }
  ).catch(() => {});
}

/**
 * List paginated, filtered, and searched CallHistory records for an authenticated user.
 */
export async function listCallHistory({
  userId,
  type = 'all',
  status = 'all',
  missed = false,
  q = '',
  page = 1,
  limit = 12,
}) {
  await connectDB();
  await backfillUserCallHistory(userId);

  const safeLimit = Math.min(Math.max(Number(limit) || 12, 1), 50);
  const safePage = Math.max(Number(page) || 1, 1);

  const baseConditions = [
    { $or: [{ callerId: userId }, { receiverId: userId }, { participants: userId }] },
    { deletedBy: { $ne: userId } },
  ];

  if (type === 'audio' || type === 'video') {
    baseConditions.push({ callType: type });
  }

  if (missed === true || missed === 'true' || status === 'missed') {
    baseConditions.push({
      $or: [{ missedCall: true }, { callStatus: 'missed' }],
    });
  } else if (status && status !== 'all' && ALLOWED_STATUSES.includes(status)) {
    baseConditions.push({ callStatus: status });
  }

  const trimmedQuery = String(q || '').trim();
  if (trimmedQuery) {
    const rx = new RegExp(escapeRegex(trimmedQuery), 'i');
    const [matchingUsers, matchingGroups] = await Promise.all([
      User.find({ $or: [{ name: rx }, { username: rx }] })
        .select('_id')
        .limit(50)
        .lean(),
      Group.find({ name: rx }).select('_id').limit(30).lean(),
    ]);

    const otherMatchingIds = matchingUsers
      .map((u) => String(u._id))
      .filter((id) => id !== String(userId));

    const matchingConvs =
      matchingGroups.length > 0
        ? await Conversation.find({ group: { $in: matchingGroups.map((g) => g._id) } })
            .select('_id')
            .lean()
        : [];

    const matchingConvIds = matchingConvs.map((c) => c._id);

    if (otherMatchingIds.length === 0 && matchingConvIds.length === 0) {
      return {
        calls: [],
        pagination: {
          page: safePage,
          limit: safeLimit,
          total: 0,
          totalPages: 1,
          hasPrev: false,
          hasNext: false,
        },
      };
    }

    const searchOr = [];
    if (otherMatchingIds.length > 0) {
      searchOr.push(
        { callerId: { $in: otherMatchingIds } },
        { receiverId: { $in: otherMatchingIds } },
        { participants: { $in: otherMatchingIds } }
      );
    }
    if (matchingConvIds.length > 0) {
      searchOr.push({ conversationId: { $in: matchingConvIds } });
    }
    baseConditions.push({ $or: searchOr });
  }

  const query = { $and: baseConditions };
  const total = await CallHistory.countDocuments(query);
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const clampedPage = Math.min(safePage, totalPages);
  const skip = (clampedPage - 1) * safeLimit;

  const docs = await CallHistory.find(query)
    .populate('callerId', USER_SELECT)
    .populate('receiverId', USER_SELECT)
    .populate('participants', USER_SELECT)
    .populate({
      path: 'conversationId',
      select: 'isGroup group participants',
      populate: { path: 'group', select: 'name avatar' },
    })
    .sort({ startedAt: -1, createdAt: -1 })
    .skip(skip)
    .limit(safeLimit)
    .lean();

  const calls = docs.map((doc) => ({
    ...doc,
    _id: String(doc._id),
    callId: doc.callId ? String(doc.callId) : String(doc._id),
  }));

  return {
    calls,
    pagination: {
      page: clampedPage,
      limit: safeLimit,
      total,
      totalPages,
      hasPrev: clampedPage > 1,
      hasNext: clampedPage < totalPages,
    },
  };
}

/**
 * Resolve an authorized CallHistory record (and matching Call doc if present) by either CallHistory._id or Call._id.
 */
export async function findAuthorizedCallRecord(recordId, userId) {
  if (!isValidObjectId(recordId)) return null;
  await connectDB();

  let history = await CallHistory.findOne({
    $or: [{ _id: recordId }, { callId: recordId }],
  });

  let call = await Call.findById(history?.callId || recordId);

  if (!history && call) {
    history = await syncCallToHistory(call);
  }

  const target = history || call;
  if (!target) return null;

  const uid = String(userId);
  const isParticipant =
    String(target.callerId) === uid ||
    String(target.receiverId) === uid ||
    (Array.isArray(target.participants) && target.participants.some((p) => String(p) === uid));

  if (!isParticipant) return null;
  if (history?.deletedBy?.some((p) => String(p) === uid)) return null;

  return { history, call };
}

/**
 * Soft-delete a call history entry for the requesting user without affecting the other participant.
 */
export async function deleteCallHistoryForUser(recordId, userId) {
  const resolved = await findAuthorizedCallRecord(recordId, userId);
  if (!resolved?.history) return null;

  await CallHistory.findByIdAndUpdate(resolved.history._id, {
    $addToSet: { deletedBy: userId },
  });

  return { ok: true, id: String(resolved.history._id) };
}

/**
 * Clear all visible call history entries for the requesting user.
 */
export async function clearCallHistoryForUser(userId) {
  await connectDB();
  await backfillUserCallHistory(userId);

  const result = await CallHistory.updateMany(
    {
      $or: [{ callerId: userId }, { receiverId: userId }, { participants: userId }],
      deletedBy: { $ne: userId },
    },
    { $addToSet: { deletedBy: userId } }
  );

  return { ok: true, clearedCount: result.modifiedCount || 0 };
}
