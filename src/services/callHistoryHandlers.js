import { NextResponse, connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import { isValidObjectId } from '@/lib/utils';
import Call from '@/models/Call';
import CallHistory from '@/models/CallHistory';
import Conversation from '@/models/Conversation';
import {
  clearCallHistoryForUser,
  deleteCallHistoryForUser,
  findAuthorizedCallRecord,
  listCallHistory,
  syncCallToHistory,
} from '@/services/callHistoryService';

const ALLOWED_STATUSES = ['initiated', 'ringing', 'connected', 'ended', 'missed', 'rejected', 'busy'];
const USER_SELECT = 'name username avatar isOnline lastSeen';

export async function handleListCallHistory(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { searchParams } = new URL(request.url);
    const result = await listCallHistory({
      userId: me._id,
      type: searchParams.get('type') || 'all',
      status: searchParams.get('status') || 'all',
      missed: searchParams.get('missed') === 'true',
      q: searchParams.get('q') || searchParams.get('search') || '',
      page: Number(searchParams.get('page') || 1),
      limit: Number(searchParams.get('limit') || 12),
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error('[GET call history]', err);
    return NextResponse.json({ error: 'Failed to load call history.' }, { status: 500 });
  }
}

export async function handleCreateCallHistory(request) {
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

    const status = ALLOWED_STATUSES.includes(body.callStatus) ? body.callStatus : 'initiated';
    const duration = typeof body.duration === 'number' && body.duration >= 0 ? Math.floor(body.duration) : 0;
    const missedCall = typeof body.missedCall === 'boolean'
      ? body.missedCall
      : status === 'missed' || status === 'busy';

    const call = await Call.create({
      callerId: me._id,
      receiverId,
      conversationId,
      participants,
      isGroupCall: Boolean(conv.isGroup),
      sfuRoomId: conv.isGroup ? `sfu-conv-${conversationId}` : '',
      callType,
      callStatus: status,
      duration,
      missedCall,
      startedAt: body.startedAt ? new Date(body.startedAt) : new Date(),
      endedAt: body.endedAt ? new Date(body.endedAt) : null,
    });

    const history = await syncCallToHistory(call);

    return NextResponse.json({ ok: true, call, history }, { status: 201 });
  } catch (err) {
    console.error('[POST call history]', err);
    return NextResponse.json({ error: 'Failed to create call record.' }, { status: 500 });
  }
}

export async function handleGetCallRecord(request, context) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await context.params;
  const resolved = await findAuthorizedCallRecord(id, me._id);
  if (!resolved) {
    return NextResponse.json({ error: 'Call not found or forbidden.' }, { status: 404 });
  }

  const populated = await CallHistory.findById(resolved.history._id)
    .populate('callerId', USER_SELECT)
    .populate('receiverId', USER_SELECT)
    .populate('participants', USER_SELECT)
    .populate({
      path: 'conversationId',
      select: 'isGroup group participants',
      populate: { path: 'group', select: 'name avatar' },
    })
    .lean();

  return NextResponse.json({ ok: true, call: populated });
}

export async function handlePatchCallRecord(request, context) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await context.params;
  const resolved = await findAuthorizedCallRecord(id, me._id);
  if (!resolved) {
    return NextResponse.json({ error: 'Call not found or forbidden.' }, { status: 404 });
  }

  try {
    const body = await request.json();
    const target = resolved.call || resolved.history;

    if (ALLOWED_STATUSES.includes(body.callStatus)) {
      target.callStatus = body.callStatus;
      if (body.callStatus === 'connected' && !target.answeredAt && resolved.call) {
        target.answeredAt = new Date();
      }
      if (['ended', 'missed', 'rejected', 'busy'].includes(body.callStatus) && !target.endedAt) {
        target.endedAt = new Date();
      }
      if (body.callStatus === 'missed' || body.callStatus === 'busy') {
        target.missedCall = true;
      }
    }

    if (typeof body.missedCall === 'boolean') {
      target.missedCall = body.missedCall;
    }

    if (typeof body.duration === 'number' && body.duration >= 0) {
      target.duration = Math.floor(body.duration);
    } else if (target.answeredAt && target.endedAt) {
      target.duration = Math.max(
        0,
        Math.round((target.endedAt.getTime() - target.answeredAt.getTime()) / 1000)
      );
    }

    await target.save();
    const history = resolved.call ? await syncCallToHistory(resolved.call) : target;

    return NextResponse.json({ ok: true, call: history });
  } catch (err) {
    console.error('[PATCH call history]', err);
    return NextResponse.json({ error: 'Failed to update call record.' }, { status: 500 });
  }
}

export async function handleDeleteCallRecord(request, context) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { id } = await context.params;
    const deleted = await deleteCallHistoryForUser(id, me._id);
    if (!deleted) {
      return NextResponse.json({ error: 'Call record not found or forbidden.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, deletedId: deleted.id });
  } catch (err) {
    console.error('[DELETE call history]', err);
    return NextResponse.json({ error: 'Failed to delete call record.' }, { status: 500 });
  }
}

export async function handleClearCallHistory(request) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const result = await clearCallHistoryForUser(me._id);
    return NextResponse.json(result);
  } catch (err) {
    console.error('[DELETE clear call history]', err);
    return NextResponse.json({ error: 'Failed to clear call history.' }, { status: 500 });
  }
}
