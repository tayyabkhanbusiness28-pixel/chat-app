import { connectDB } from '../lib/db.js';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import Notification from '../models/Notification.js';
import Group from '../models/Group.js';
import { sanitizeText, sanitizeUrl } from '../lib/sanitize.js';
import { isValidObjectId } from '../lib/utils.js';

export function emitSocketEvent(rooms, event, payload) {
  const io = globalThis.__chatwaveIO;
  if (!io || !rooms) return;
  const targets = Array.isArray(rooms) ? rooms : [rooms];
  for (const room of targets) {
    if (room) io.to(String(room)).emit(event, payload);
  }
}

export async function ensureParticipant(conversationId, userId) {
  if (!isValidObjectId(conversationId)) return null;
  await connectDB();
  const conv = await Conversation.findOne({
    _id: conversationId,
    participants: userId,
  });
  return conv;
}

export async function getPopulatedConversation(conversationId, userId) {
  await connectDB();
  const conv = await Conversation.findById(conversationId)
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

  if (!conv) return null;
  return formatConversationForUser(conv, userId);
}

export function formatConversationForUser(conv, userId) {
  const uid = String(userId);
  const unreadMap = conv.unreadCounts || {};
  const unreadCount =
    unreadMap instanceof Map ? unreadMap.get(uid) || 0 : Number(unreadMap[uid] || 0);

  return {
    ...conv,
    _id: String(conv._id),
    unreadCount,
    isPinned: (conv.pinnedBy || []).some((id) => String(id) === uid),
    isArchived: (conv.archivedBy || []).some((id) => String(id) === uid),
    isMuted: (conv.mutedBy || []).some((id) => String(id) === uid),
  };
}

export async function getPopulatedMessage(messageId) {
  return Message.findById(messageId)
    .populate('sender', 'name username avatar isOnline')
    .populate('forwardedFrom', 'name username avatar')
    .populate({
      path: 'replyTo',
      select: 'content type sender deletedForEveryone attachments',
      populate: { path: 'sender', select: 'name username' },
    })
    .lean();
}

export async function createAndPersistMessage({
  conversationId,
  senderId,
  type = 'text',
  content = '',
  attachments = [],
  replyToId = null,
  forwardedFromId = null,
}) {
  await connectDB();
  const conv = await ensureParticipant(conversationId, senderId);
  if (!conv) {
    throw new Error('Unauthorized conversation access');
  }

  const cleanContent = sanitizeText(content, 4000);
  const safeAttachments = Array.isArray(attachments)
    ? attachments
        .filter((a) => a && a.url)
        .slice(0, 5)
        .map((a) => ({
          url: sanitizeUrl(a.url),
          publicId: sanitizeText(a.publicId || '', 200),
          name: sanitizeText(a.name || 'attachment', 140),
          mimeType: sanitizeText(a.mimeType || '', 100),
          size: Number(a.size || 0),
          kind: ['image', 'video', 'document', 'voice'].includes(a.kind) ? a.kind : 'document',
          duration: Number(a.duration || 0),
        }))
        .filter((a) => Boolean(a.url))
    : [];

  if (!cleanContent && safeAttachments.length === 0) {
    throw new Error('Message content or attachment is required');
  }

  let validReplyTo = null;
  if (replyToId && isValidObjectId(String(replyToId))) {
    const targetMsg = await Message.findOne({ _id: replyToId, conversation: conversationId }).select(
      '_id'
    );
    if (targetMsg) validReplyTo = targetMsg._id;
  }

  const allowedTypes = ['text', 'image', 'video', 'document', 'voice', 'system', 'call'];
  const finalType = allowedTypes.includes(type) ? type : 'text';

  const msg = await Message.create({
    conversation: conversationId,
    sender: senderId,
    type: finalType,
    content: cleanContent,
    attachments: safeAttachments,
    replyTo: validReplyTo,
    forwardedFrom: isValidObjectId(String(forwardedFromId)) ? forwardedFromId : null,
    deliveredTo: [senderId],
    readBy: [senderId],
  });

  // Increment unread counts for all participants except sender
  for (const participantId of conv.participants) {
    const pid = String(participantId);
    if (pid === String(senderId)) continue;
    const prev = conv.unreadCounts.get(pid) || 0;
    conv.unreadCounts.set(pid, prev + 1);
  }
  conv.lastMessage = msg._id;
  conv.lastMessageAt = msg.createdAt;
  await conv.save();

  const populated = await getPopulatedMessage(msg._id);

  // Create lightweight notifications for offline/other participants (if not muted)
  const mutedSet = new Set((conv.mutedBy || []).map(String));
  const notifDocs = conv.participants
    .map(String)
    .filter((pid) => pid !== String(senderId) && !mutedSet.has(pid))
    .map((pid) => ({
      recipient: pid,
      sender: senderId,
      type: 'message',
      title: populated?.sender?.name || 'New message',
      body: cleanContent || `[${finalType}]`,
      conversation: conversationId,
    }));

  if (notifDocs.length > 0) {
    await Notification.insertMany(notifDocs);
  }

  // Emit real-time events
  const roomTargets = [
    `conv:${conversationId}`,
    ...conv.participants.map((pid) => `user:${String(pid)}`),
  ];
  emitSocketEvent(roomTargets, 'message:new', {
    conversationId: String(conversationId),
    message: populated,
  });

  return populated;
}

export async function markConversationRead(conversationId, userId) {
  await connectDB();
  const conv = await ensureParticipant(conversationId, userId);
  if (!conv) return null;

  await Message.updateMany(
    {
      conversation: conversationId,
      readBy: { $ne: userId },
    },
    {
      $addToSet: { readBy: userId, deliveredTo: userId },
    }
  );

  conv.unreadCounts.set(String(userId), 0);
  await conv.save();

  await Notification.updateMany(
    { recipient: userId, conversation: conversationId, isRead: false },
    { $set: { isRead: true } }
  );

  emitSocketEvent(`conv:${conversationId}`, 'message:read', {
    conversationId: String(conversationId),
    userId: String(userId),
    readAt: new Date().toISOString(),
  });

  return { ok: true };
}

export async function getConversationMediaAndDocs(conversationId, userId) {
  const conv = await ensureParticipant(conversationId, userId);
  if (!conv) return null;

  const messages = await Message.find({
    conversation: conversationId,
    deletedForEveryone: false,
    deletedBy: { $ne: userId },
    'attachments.0': { $exists: true },
  })
    .sort({ createdAt: -1 })
    .limit(60)
    .select('attachments type createdAt sender')
    .populate('sender', 'name username')
    .lean();

  const media = [];
  const documents = [];

  for (const m of messages) {
    for (const att of m.attachments || []) {
      const item = {
        ...att,
        messageId: String(m._id),
        createdAt: m.createdAt,
        senderName: m.sender?.name || 'User',
      };
      if (att.kind === 'image' || att.kind === 'video') {
        media.push(item);
      } else {
        documents.push(item);
      }
    }
  }

  return { media, documents };
}

export async function getGroupForAdmin(groupId, userId) {
  if (!isValidObjectId(groupId)) return null;
  await connectDB();
  const group = await Group.findById(groupId);
  if (!group) return null;
  const isAdmin = group.admins.some((id) => String(id) === String(userId));
  return isAdmin ? group : null;
}
