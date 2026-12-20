import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import Call from '@/models/Call';
import { isValidObjectId } from '@/lib/utils';

const ALLOWED_STATUSES = [
  'initiated',
  'ringing',
  'connected',
  'ended',
  'missed',
  'rejected',
  'busy',
];

async function findAuthorizedCall(callId, userId) {
  if (!isValidObjectId(callId)) return null;
  await connectDB();
  const call = await Call.findById(callId);
  if (!call) return null;
  const isParticipant =
    String(call.callerId) === userId ||
    String(call.receiverId) === userId ||
    call.participants.some((p) => String(p) === userId);
  return isParticipant ? call : null;
}

export async function GET(request, context) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await context.params;
  const call = await findAuthorizedCall(id, me._id);
  if (!call) return NextResponse.json({ error: 'Call not found or forbidden.' }, { status: 404 });

  await call.populate([
    { path: 'callerId', select: 'name username avatar' },
    { path: 'receiverId', select: 'name username avatar' },
  ]);

  return NextResponse.json({ ok: true, call });
}

export async function PATCH(request, context) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await context.params;
  const call = await findAuthorizedCall(id, me._id);
  if (!call) return NextResponse.json({ error: 'Call not found or forbidden.' }, { status: 404 });

  try {
    const body = await request.json();

    if (ALLOWED_STATUSES.includes(body.callStatus)) {
      call.callStatus = body.callStatus;
      if (body.callStatus === 'connected' && !call.answeredAt) {
        call.answeredAt = new Date();
      }
      if (['ended', 'missed', 'rejected', 'busy'].includes(body.callStatus) && !call.endedAt) {
        call.endedAt = new Date();
      }
      if (body.callStatus === 'missed' || body.callStatus === 'busy') {
        call.missedCall = true;
      }
    }

    if (typeof body.missedCall === 'boolean') {
      call.missedCall = body.missedCall;
    }

    if (typeof body.duration === 'number' && body.duration >= 0) {
      call.duration = Math.floor(body.duration);
    } else if (call.answeredAt && call.endedAt) {
      call.duration = Math.max(
        0,
        Math.round((call.endedAt.getTime() - call.answeredAt.getTime()) / 1000)
      );
    }

    await call.save();
    return NextResponse.json({ ok: true, call });
  } catch (err) {
    console.error('[PATCH /api/calls/[id]]', err);
    return NextResponse.json({ error: 'Failed to update call record.' }, { status: 500 });
  }
}

export async function DELETE(request, context) {
  try {
    const me = await getAuthUser(request);
    if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await context.params;
    const call = await findAuthorizedCall(id, String(me._id));
    if (!call) return NextResponse.json({ error: 'Call not found.' }, { status: 404 });

    const updated = await Call.findByIdAndUpdate(
      call._id,
      { $addToSet: { deletedBy: me._id } },
      { new: true }
    );

    if (updated) {
      const participantIds = new Set(
        [
          updated.callerId,
          updated.receiverId,
          ...(Array.isArray(updated.participants) ? updated.participants : []),
        ]
          .filter(Boolean)
          .map((pid) => String(pid))
      );
      const deletedIds = new Set((updated.deletedBy || []).map((pid) => String(pid)));
      const allDeleted =
        participantIds.size > 0 && Array.from(participantIds).every((pid) => deletedIds.has(pid));

      if (allDeleted) {
        await Call.deleteOne({ _id: updated._id });
      }
    }

    return NextResponse.json({ ok: true, deletedId: id });
  } catch (err) {
    console.error('[DELETE /api/calls/[id]]', err);
    return NextResponse.json({ error: 'Failed to delete call record.' }, { status: 500 });
  }
}
