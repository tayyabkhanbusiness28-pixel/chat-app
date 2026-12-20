import { connectDB } from '../lib/db.js';
import Contact from '../models/Contact.js';
import Conversation from '../models/Conversation.js';
import User from '../models/User.js';
import { sanitizeText } from '../lib/sanitize.js';
import { isValidObjectId } from '../lib/utils.js';

/**
 * Ensure bidirectional Contact records exist between two users (idempotent).
 */
export async function syncContactPair(userA, userB) {
  if (!isValidObjectId(userA) || !isValidObjectId(userB) || String(userA) === String(userB)) {
    return;
  }
  await connectDB();
  await Contact.bulkWrite(
    [
      {
        updateOne: {
          filter: { ownerId: userA, contactUserId: userB },
          update: { $setOnInsert: { ownerId: userA, contactUserId: userB } },
          upsert: true,
        },
      },
      {
        updateOne: {
          filter: { ownerId: userB, contactUserId: userA },
          update: { $setOnInsert: { ownerId: userB, contactUserId: userA } },
          upsert: true,
        },
      },
    ],
    { ordered: false }
  ).catch(() => {});
}

/**
 * List saved contacts for a user (auto-seeding from direct conversations on first load).
 */
export async function listUserContacts(userId) {
  await connectDB();

  // Auto-sync any direct chat partners into Contact collection
  const directConvs = await Conversation.find({
    isGroup: false,
    participants: userId,
  })
    .select('participants')
    .lean();

  const partnerIds = [];
  for (const conv of directConvs) {
    for (const pid of conv.participants || []) {
      if (String(pid) !== String(userId)) partnerIds.push(String(pid));
    }
  }

  if (partnerIds.length > 0) {
    await Contact.bulkWrite(
      partnerIds.map((pid) => ({
        updateOne: {
          filter: { ownerId: userId, contactUserId: pid },
          update: { $setOnInsert: { ownerId: userId, contactUserId: pid } },
          upsert: true,
        },
      })),
      { ordered: false }
    ).catch(() => {});
  }

  const contacts = await Contact.find({ ownerId: userId })
    .populate('contactUserId', 'name username email avatar bio isOnline lastSeen')
    .sort({ updatedAt: -1 })
    .lean();

  return contacts.filter((c) => c.contactUserId);
}

export async function upsertUserContact(ownerId, { contactUserId, nickname, blocked, muted }) {
  if (!isValidObjectId(contactUserId) || String(contactUserId) === String(ownerId)) {
    throw new Error('Valid contactUserId is required.');
  }
  await connectDB();
  const target = await User.findById(contactUserId).select('_id').lean();
  if (!target) throw new Error('Target user not found.');

  const update = {};
  if (typeof nickname === 'string') update.nickname = sanitizeText(nickname, 80);
  if (typeof blocked === 'boolean') update.blocked = blocked;
  if (typeof muted === 'boolean') update.muted = muted;

  const doc = await Contact.findOneAndUpdate(
    { ownerId, contactUserId },
    { $set: update, $setOnInsert: { ownerId, contactUserId } },
    { upsert: true, new: true }
  ).populate('contactUserId', 'name username email avatar bio isOnline lastSeen');

  return doc;
}
