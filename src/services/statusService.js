import { connectDB } from '../lib/db.js';
import { sanitizeText, sanitizeUrl } from '../lib/sanitize.js';
import { isValidObjectId } from '../lib/utils.js';
import Contact from '../models/Contact.js';
import Conversation from '../models/Conversation.js';
import Notification from '../models/Notification.js';
import Status from '../models/Status.js';
import {
  createAndPersistMessage,
  emitSocketEvent,
} from './chatService.js';
import { syncContactPair } from './contactService.js';

const USER_SELECT = 'name username avatar bio isOnline lastSeen';
const DEFAULT_BG = 'linear-gradient(135deg, #6366F1 0%, #8B5CF6 55%, #06B6D4 100%)';

/**
 * Evaluate per-status privacy rules and mutual block relationships.
 */
export function canViewStatus(statusDoc, viewerId, blockedOwners = new Set()) {
  const vid = String(viewerId);
  const ownerId = String(statusDoc.userId?._id || statusDoc.userId);
  if (ownerId === vid) return true;
  if (blockedOwners.has(ownerId)) return false;

  const privacy = statusDoc.privacy || 'all';
  if (privacy === 'only') {
    const allowed = (statusDoc.allowedUsers || []).map(String);
    return allowed.includes(vid);
  }
  if (privacy === 'except') {
    const excluded = (statusDoc.excludedUsers || []).map(String);
    return !excluded.includes(vid);
  }
  return true;
}

function formatStatusItem(doc, viewerId) {
  const vid = String(viewerId);
  const ownerId = String(doc.userId?._id || doc.userId);
  const isMine = ownerId === vid;

  const rawViews = doc.views || [];
  const rawReactions = doc.reactions || [];
  const hasViewed = rawViews.some((v) => String(v.userId?._id || v.userId) === vid);
  const myReactionObj = rawReactions.find((r) => String(r.userId?._id || r.userId) === vid);

  return {
    _id: String(doc._id),
    userId: doc.userId,
    type: doc.type,
    mediaUrl: doc.mediaUrl || '',
    mediaType: doc.mediaType || '',
    text: doc.text || '',
    caption: doc.caption || '',
    backgroundColor: doc.backgroundColor || DEFAULT_BG,
    emoji: doc.emoji || '',
    privacy: doc.privacy || 'all',
    isMine,
    hasViewed,
    viewCount: rawViews.length,
    viewers: isMine
      ? rawViews.map((v) => ({
          user: v.userId,
          viewedAt: v.viewedAt,
        }))
      : [],
    reactions: rawReactions.map((r) => ({
      user: r.userId,
      emoji: r.emoji,
      createdAt: r.createdAt,
    })),
    myReaction: myReactionObj?.emoji || '',
    createdAt: doc.createdAt,
    expiresAt: doc.expiresAt,
  };
}

/**
 * Return visible non-expired statuses grouped into My Status, Unseen, Viewed, and Recent Updates.
 */
export async function listGroupedStatuses(viewerId) {
  await connectDB();
  const now = new Date();

  const [rawStatuses, blockedDocs] = await Promise.all([
    Status.find({ expiresAt: { $gt: now } })
      .populate('userId', USER_SELECT)
      .populate('views.userId', USER_SELECT)
      .populate('reactions.userId', USER_SELECT)
      .sort({ createdAt: 1 })
      .lean(),
    Contact.find({
      $or: [
        { ownerId: viewerId, blocked: true },
        { contactUserId: viewerId, blocked: true },
      ],
    })
      .select('ownerId contactUserId')
      .lean(),
  ]);

  const blockedOwners = new Set();
  for (const b of blockedDocs) {
    if (String(b.ownerId) === String(viewerId)) blockedOwners.add(String(b.contactUserId));
    else blockedOwners.add(String(b.ownerId));
  }

  const myStatuses = [];
  const ownerGroupMap = new Map();

  for (const doc of rawStatuses) {
    if (!doc.userId) continue;
    if (!canViewStatus(doc, viewerId, blockedOwners)) continue;

    const item = formatStatusItem(doc, viewerId);
    if (item.isMine) {
      myStatuses.push(item);
      continue;
    }

    const ownerId = String(doc.userId._id || doc.userId);
    if (!ownerGroupMap.has(ownerId)) {
      ownerGroupMap.set(ownerId, {
        owner: doc.userId,
        statuses: [],
        latestAt: doc.createdAt,
        hasUnseen: false,
        unseenCount: 0,
      });
    }
    const group = ownerGroupMap.get(ownerId);
    group.statuses.push(item);
    if (new Date(doc.createdAt) > new Date(group.latestAt)) {
      group.latestAt = doc.createdAt;
    }
    if (!item.hasViewed) {
      group.hasUnseen = true;
      group.unseenCount += 1;
    }
  }

  const recentUpdates = Array.from(ownerGroupMap.values()).sort(
    (a, b) => new Date(b.latestAt) - new Date(a.latestAt)
  );
  const unseenUpdates = recentUpdates.filter((g) => g.hasUnseen);
  const viewedUpdates = recentUpdates.filter((g) => !g.hasUnseen);

  return {
    myStatuses,
    recentUpdates,
    unseenUpdates,
    viewedUpdates,
    unseenTotal: unseenUpdates.reduce((acc, g) => acc + g.unseenCount, 0),
  };
}

export async function createStatusRecord(userId, input) {
  await connectDB();

  const type = ['image', 'video', 'text'].includes(input.type) ? input.type : 'text';
  const text = sanitizeText(input.text || '', 1000);
  const caption = sanitizeText(input.caption || '', 500);
  const mediaUrl = type === 'text' ? '' : sanitizeUrl(input.mediaUrl || '');
  const mediaType = type === 'text' ? '' : sanitizeText(input.mediaType || '', 80);
  const backgroundColor = sanitizeText(input.backgroundColor || DEFAULT_BG, 200) || DEFAULT_BG;
  const emoji = sanitizeText(input.emoji || '', 32);
  const privacy = ['all', 'except', 'only'].includes(input.privacy) ? input.privacy : 'all';

  if (type === 'text' && !text) {
    throw new Error('Status text is required.');
  }
  if ((type === 'image' || type === 'video') && !mediaUrl) {
    throw new Error('Uploaded media URL is required.');
  }

  const cleanIds = (arr) =>
    Array.isArray(arr) ? arr.map(String).filter((id) => isValidObjectId(id) && id !== String(userId)) : [];

  const created = await Status.create({
    userId,
    type,
    mediaUrl,
    mediaType,
    text,
    caption,
    backgroundColor,
    emoji,
    privacy,
    allowedUsers: privacy === 'only' ? cleanIds(input.allowedUsers) : [],
    excludedUsers: privacy === 'except' ? cleanIds(input.excludedUsers) : [],
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  const populated = await Status.findById(created._id)
    .populate('userId', USER_SELECT)
    .lean();

  const formatted = formatStatusItem(populated, userId);

  // Broadcast safe refresh signal without leaking restricted media URLs
  if (privacy === 'only') {
    const rooms = [
      `user:${userId}`,
      ...created.allowedUsers.map((uid) => `user:${uid}`),
    ];
    emitSocketEvent(rooms, 'status:new', { statusId: String(created._id), userId: String(userId) });
  } else {
    emitSocketEvent('global:presence', 'status:new', {
      statusId: String(created._id),
      userId: String(userId),
    });
  }

  return formatted;
}

export async function getAuthorizedStatus(statusId, viewerId) {
  if (!isValidObjectId(statusId)) return null;
  await connectDB();

  const doc = await Status.findOne({ _id: statusId, expiresAt: { $gt: new Date() } })
    .populate('userId', USER_SELECT)
    .populate('views.userId', USER_SELECT)
    .populate('reactions.userId', USER_SELECT);

  if (!doc) return null;

  const ownerId = String(doc.userId._id || doc.userId);
  const blocked = await Contact.findOne({
    $or: [
      { ownerId: viewerId, contactUserId: ownerId, blocked: true },
      { ownerId, contactUserId: viewerId, blocked: true },
    ],
  }).lean();

  const blockedSet = blocked ? new Set([ownerId]) : new Set();
  if (!canViewStatus(doc, viewerId, blockedSet)) return null;
  return doc;
}

export async function recordStatusView(statusId, viewerId) {
  const doc = await getAuthorizedStatus(statusId, viewerId);
  if (!doc) return null;

  const ownerId = String(doc.userId._id || doc.userId);
  if (ownerId !== String(viewerId)) {
    const updated = await Status.findOneAndUpdate(
      { _id: statusId, 'views.userId': { $ne: viewerId } },
      { $push: { views: { userId: viewerId, viewedAt: new Date() } } },
      { new: true }
    );
    if (updated) {
      emitSocketEvent(`user:${ownerId}`, 'status:viewed', {
        statusId: String(statusId),
        viewerId: String(viewerId),
        viewCount: updated.views.length,
      });
    }
  }

  const fresh = await getAuthorizedStatus(statusId, viewerId);
  return formatStatusItem(fresh.toObject(), viewerId);
}

export async function reactToStatus(statusId, viewerId, rawEmoji) {
  const emoji = sanitizeText(rawEmoji || '', 16);
  if (!emoji) throw new Error('Emoji is required.');

  const doc = await getAuthorizedStatus(statusId, viewerId);
  if (!doc) return null;

  const existingIdx = doc.reactions.findIndex(
    (r) => String(r.userId?._id || r.userId) === String(viewerId)
  );
  if (existingIdx >= 0 && doc.reactions[existingIdx].emoji === emoji) {
    doc.reactions.splice(existingIdx, 1);
  } else if (existingIdx >= 0) {
    doc.reactions[existingIdx].emoji = emoji;
    doc.reactions[existingIdx].createdAt = new Date();
  } else {
    doc.reactions.push({ userId: viewerId, emoji, createdAt: new Date() });
  }
  await doc.save();

  const ownerId = String(doc.userId._id || doc.userId);
  if (ownerId !== String(viewerId)) {
    await Notification.create({
      recipient: ownerId,
      sender: viewerId,
      type: 'reaction',
      title: `Reacted ${emoji} to your status`,
      body: doc.caption || doc.text || `Reacted to your ${doc.type} status`,
    }).catch(() => {});

    emitSocketEvent(`user:${ownerId}`, 'status:reacted', {
      statusId: String(statusId),
      viewerId: String(viewerId),
      emoji,
    });
  }

  const fresh = await getAuthorizedStatus(statusId, viewerId);
  return formatStatusItem(fresh.toObject(), viewerId);
}

export async function replyToStatus(statusId, senderId, rawMessage) {
  const content = sanitizeText(rawMessage || '', 2000);
  if (!content) throw new Error('Reply message cannot be empty.');

  const doc = await getAuthorizedStatus(statusId, senderId);
  if (!doc) return null;

  const ownerId = String(doc.userId._id || doc.userId);
  if (ownerId === String(senderId)) {
    throw new Error('Cannot reply to your own status.');
  }

  let conv = await Conversation.findOne({
    isGroup: false,
    participants: { $all: [senderId, ownerId], $size: 2 },
  });

  if (!conv) {
    conv = await Conversation.create({
      isGroup: false,
      participants: [senderId, ownerId],
      lastMessageAt: new Date(),
    });
  }

  await syncContactPair(senderId, ownerId);

  const snippet = doc.text || doc.caption || `${doc.type} status`;
  const formattedText = `[Status Reply: "${snippet.slice(0, 60)}${snippet.length > 60 ? '...' : ''}"]\n${content}`;

  const message = await createAndPersistMessage({
    conversationId: String(conv._id),
    senderId: String(senderId),
    type: 'text',
    content: formattedText,
  });

  return { message, conversationId: String(conv._id) };
}

export async function deleteStatusRecord(statusId, userId) {
  if (!isValidObjectId(statusId)) return null;
  await connectDB();

  const deleted = await Status.findOneAndDelete({
    _id: statusId,
    userId,
  }).lean();

  if (!deleted) return null;

  emitSocketEvent('global:presence', 'status:deleted', {
    statusId: String(statusId),
    userId: String(userId),
  });

  return { ok: true, deletedId: String(statusId) };
}
