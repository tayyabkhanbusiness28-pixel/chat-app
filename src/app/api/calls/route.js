import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import Call from '@/models/Call';
import Conversation from '@/models/Conversation';
import Group from '@/models/Group';
import User from '@/models/User';
import { escapeRegex, sanitizeText } from '@/lib/sanitize';
import { isValidObjectId } from '@/lib/utils';

export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const typeFilter = searchParams.get('type');
  const missedOnly = searchParams.get('missed') === 'true';
  const qRaw = sanitizeText(searchParams.get('q') || '', 80);
  const page = Math.max(1, Number(searchParams.get('page') || 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 15) || 15));

  await connectDB();

  const andClauses = [
    { $or: [{ callerId: me._id }, { receiverId: me._id }, { participants: me._id }] },
    { deletedBy: { $ne: me._id } },
  ];

  if (typeFilter === 'audio' || typeFilter === 'video') {
    andClauses.push({ callType: typeFilter });
  }
  if (missedOnly) {
    andClauses.push({ missedCall: true });
  }

  if (qRaw) {
    const rx = new RegExp(escapeRegex(qRaw), 'i');
    const [matchingUserIds, matchingGroupIds] = await Promise.all([
      User.find({ _id: { $ne: me._id }, $or: [{ name: rx }, { username: rx }] }).distinct('_id'),
      Group.find({ name: rx }).distinct('_id'),
    ]);

    const matchingConvIds = matchingGroupIds.length
      ? await Conversation.find({ group: { $in: matchingGroupIds } }).distinct('_id')
      : [];

    andClauses.push({
      $or: [
        { callerId: { $in: matchingUserIds } },
        { receiverId: { $in: matchingUserIds } },
        { isGroupCall: true, participants: { $in: matchingUserIds } },
        { conversationId: { $in: matchingConvIds } },
      ],
    });
  }

  const query = { $and: andClauses };

  const [total, calls] = await Promise.all([
    Call.countDocuments(query),
    Call.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('callerId', 'name username avatar isOnline lastSeen')
      .populate('receiverId', 'name username avatar isOnline lastSeen')
      .populate({
        path: 'conversationId',
        select: 'isGroup group',
        populate: { path: 'group', select: 'name avatar' },
      })
      .lean(),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return NextResponse.json({
    ok: true,
    calls,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  });
}

export async function POST(request) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await request.json();
    const conversationId = String(body.conversationId || '');
    const callType = body.callType === 'video' ? 'video' : 'audio';

    if (!isValidObjectId(conversationId)) {
      return NextResponse.json({ error: 'Valid conversationId is required.' }, { status: 400 });
    }

    await connectDB();
    const conv = await Conversation.findOne({ _id: conversationId, participants: me._id }).lean();
    if (!conv) {
      return NextResponse.json({ error: 'Forbidden conversation access.' }, { status: 403 });
    }

    const participants = conv.participants.map(String);
    const receiverId = !conv.isGroup
      ? participants.find((pid) => pid !== me._id) || null
      : null;

    const call = await Call.create({
      callerId: me._id,
      receiverId,
      conversationId,
      participants,
      isGroupCall: Boolean(conv.isGroup),
      sfuRoomId: conv.isGroup ? `sfu-conv-${conversationId}` : '',
      callType,
      callStatus: 'initiated',
      startedAt: new Date(),
    });

    return NextResponse.json({ ok: true, call }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/calls]', err);
    return NextResponse.json({ error: 'Failed to create call record.' }, { status: 500 });
  }
}
