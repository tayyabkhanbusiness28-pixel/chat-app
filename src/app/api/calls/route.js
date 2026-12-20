import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import Call from '@/models/Call';
import Conversation from '@/models/Conversation';
import { isValidObjectId } from '@/lib/utils';

export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const typeFilter = searchParams.get('type');
  const missedOnly = searchParams.get('missed') === 'true';
  const limit = Math.min(100, Math.max(10, Number(searchParams.get('limit') || 50)));

  await connectDB();
  const query = {
    $or: [{ callerId: me._id }, { receiverId: me._id }, { participants: me._id }],
  };

  if (typeFilter === 'audio' || typeFilter === 'video') {
    query.callType = typeFilter;
  }
  if (missedOnly) {
    query.missedCall = true;
  }

  const calls = await Call.find(query)
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('callerId', 'name username avatar isOnline')
    .populate('receiverId', 'name username avatar isOnline')
    .populate({
      path: 'conversationId',
      select: 'isGroup group',
      populate: { path: 'group', select: 'name avatar' },
    })
    .lean();

  return NextResponse.json({ ok: true, calls });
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
