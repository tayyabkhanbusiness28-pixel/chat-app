import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import Call from '@/models/Call';
import CallSignal from '@/models/CallSignal';
import Notification from '@/models/Notification';
import { createAndPersistMessage, ensureParticipant } from '@/services/chatService';
import { syncCallToHistory } from '@/services/callHistoryService';
import { isValidObjectId } from '@/lib/utils';

function formatDurationText(ms) {
  const totalSec = Math.max(1, Math.round(ms / 1000));
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

/**
 * Polls pending WebRTC signaling events for the authenticated user
 * when Socket.IO is unavailable (e.g., serverless Vercel deployment).
 */
export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await connectDB();
  const signals = await CallSignal.find({
    toUserId: me._id,
    consumedBy: { $ne: me._id },
  })
    .sort({ createdAt: 1 })
    .limit(50)
    .lean();

  if (signals.length > 0) {
    await CallSignal.updateMany(
      { _id: { $in: signals.map((s) => s._id) } },
      { $addToSet: { consumedBy: me._id } }
    );
  }

  return NextResponse.json({
    ok: true,
    signals: signals.map((s) => ({
      id: String(s._id),
      event: s.event,
      payload: s.payload,
      fromUserId: String(s.fromUserId),
    })),
  });
}

/**
 * Persists and routes WebRTC signaling events via MongoDB when Socket.IO is unavailable.
 */
export async function POST(request) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await request.json();
    const event = String(body.event || '');
    const payload = body.payload || {};
    const conversationId = String(payload.conversationId || '');

    const conv = await ensureParticipant(conversationId, me._id);
    if (!conv) {
      return NextResponse.json({ ok: false, error: 'Unauthorized conversation' }, { status: 403 });
    }

    await connectDB();
    const participants = conv.participants.map(String);
    const otherParticipants = participants.filter((pid) => pid !== me._id);
    const safeCaller = {
      _id: me._id,
      name: me.name,
      username: me.username,
      avatar: me.avatar || '',
    };

    if (event === 'call:invite') {
      const mode = payload.callType === 'video' ? 'video' : 'audio';
      const receiverId = !conv.isGroup ? otherParticipants[0] || null : null;

      // Check if receiver has an active call in the last 90 seconds
      if (receiverId) {
        const recentCutoff = new Date(Date.now() - 90_000);
        const busyCall = await Call.findOne({
          $or: [{ callerId: receiverId }, { receiverId }],
          callStatus: { $in: ['initiated', 'ringing', 'connected'] },
          startedAt: { $gte: recentCutoff },
        }).lean();

        if (busyCall) {
          const missed = await Call.create({
            callerId: me._id,
            receiverId,
            conversationId,
            participants,
            isGroupCall: Boolean(conv.isGroup),
            callType: mode,
            callStatus: 'busy',
            missedCall: true,
            startedAt: new Date(),
            endedAt: new Date(),
          });
          await syncCallToHistory(missed).catch(() => {});
          return NextResponse.json({
            ok: false,
            busy: true,
            callId: String(missed._id),
            error: 'User is busy on another call.',
          });
        }
      }

      const dbCall = await Call.create({
        callerId: me._id,
        receiverId,
        conversationId,
        participants,
        isGroupCall: Boolean(conv.isGroup),
        callType: mode,
        callStatus: 'initiated',
        startedAt: new Date(),
      });
      await syncCallToHistory(dbCall).catch(() => {});
      const callId = String(dbCall._id);

      await CallSignal.insertMany(
        otherParticipants.map((pid) => ({
          callId,
          conversationId,
          fromUserId: me._id,
          toUserId: pid,
          event: 'call:invite',
          payload: {
            callId,
            conversationId,
            callType: mode,
            caller: safeCaller,
          },
        }))
      );

      return NextResponse.json({ ok: true, callId, callType: mode });
    }

    const callId = String(payload.callId || '');
    if (!isValidObjectId(callId)) {
      return NextResponse.json({ ok: false, error: 'Valid callId required' }, { status: 400 });
    }

    const call = await Call.findById(callId);
    if (!call || !call.participants.some((p) => String(p) === me._id)) {
      return NextResponse.json({ ok: false, error: 'Call not found or forbidden' }, { status: 404 });
    }

    const callParticipants = call.participants.map(String);
    const recipients = payload.targetUserId
      ? [String(payload.targetUserId)].filter((id) => callParticipants.includes(id))
      : callParticipants.filter((pid) => pid !== me._id);

    if (event === 'call:ringing') {
      call.callStatus = 'ringing';
      await call.save();
      await syncCallToHistory(call).catch(() => {});
      await CallSignal.create({
        callId,
        conversationId,
        fromUserId: me._id,
        toUserId: call.callerId,
        event: 'call:ringing',
        payload: { callId, conversationId, byUserId: me._id },
      });
      return NextResponse.json({ ok: true });
    }

    if (event === 'call:accept') {
      call.callStatus = 'connected';
      call.answeredAt = call.answeredAt || new Date();
      await call.save();
      await syncCallToHistory(call).catch(() => {});
      await CallSignal.create({
        callId,
        conversationId,
        fromUserId: me._id,
        toUserId: call.callerId,
        event: 'call:accept',
        payload: {
          callId,
          conversationId,
          callType: call.callType,
          acceptedBy: safeCaller,
        },
      });
      return NextResponse.json({ ok: true });
    }

    if (event === 'call:reject') {
      const isBusy = payload.reason === 'busy';
      call.callStatus = isBusy ? 'busy' : 'rejected';
      call.missedCall = isBusy;
      call.endedAt = new Date();
      await call.save();
      await syncCallToHistory(call).catch(() => {});

      await CallSignal.insertMany(
        recipients.map((pid) => ({
          callId,
          conversationId,
          fromUserId: me._id,
          toUserId: pid,
          event: isBusy ? 'call:busy' : 'call:reject',
          payload: {
            callId,
            conversationId,
            rejectedBy: safeCaller,
            reason: payload.reason || 'declined',
          },
        }))
      );

      await createAndPersistMessage({
        conversationId,
        senderId: call.callerId,
        type: 'call',
        content: `${call.callType === 'video' ? 'Video' : 'Audio'} call ${
          isBusy ? 'missed (busy)' : 'declined'
        }`,
      }).catch(() => {});

      return NextResponse.json({ ok: true });
    }

    if (event === 'call:missed') {
      call.callStatus = 'missed';
      call.missedCall = true;
      call.endedAt = new Date();
      await call.save();
      await syncCallToHistory(call).catch(() => {});

      await CallSignal.insertMany(
        recipients.map((pid) => ({
          callId,
          conversationId,
          fromUserId: me._id,
          toUserId: pid,
          event: 'call:missed',
          payload: {
            callId,
            conversationId,
            callType: call.callType,
            caller: safeCaller,
          },
        }))
      );

      if (call.receiverId) {
        await Notification.create({
          recipient: call.receiverId,
          sender: call.callerId,
          type: 'system',
          title: `Missed ${call.callType} call`,
          body: `You missed a ${call.callType} call from ${me.name}.`,
          conversation: conversationId,
        }).catch(() => {});
      }

      await createAndPersistMessage({
        conversationId,
        senderId: call.callerId,
        type: 'call',
        content: `Missed ${call.callType} call`,
      }).catch(() => {});

      return NextResponse.json({ ok: true });
    }

    if (event === 'call:end') {
      const wasAnswered = Boolean(call.answeredAt);
      const durationSec = wasAnswered
        ? Math.max(1, Math.round((Date.now() - call.answeredAt.getTime()) / 1000))
        : 0;
      call.callStatus = wasAnswered ? 'ended' : 'missed';
      call.missedCall = !wasAnswered;
      call.endedAt = new Date();
      call.duration = durationSec;
      await call.save();
      await syncCallToHistory(call).catch(() => {});

      await CallSignal.insertMany(
        recipients.map((pid) => ({
          callId,
          conversationId,
          fromUserId: me._id,
          toUserId: pid,
          event: 'call:end',
          payload: { callId, conversationId, endedBy: me._id, duration: durationSec },
        }))
      );

      const label = call.callType === 'video' ? 'Video' : 'Audio';
      const summary = wasAnswered
        ? `${label} call · ${formatDurationText(Date.now() - call.answeredAt.getTime())}`
        : `Missed ${label.toLowerCase()} call`;

      await createAndPersistMessage({
        conversationId,
        senderId: call.callerId,
        type: 'call',
        content: summary,
      }).catch(() => {});

      return NextResponse.json({ ok: true });
    }

    if (event === 'call:offer' || event === 'call:answer' || event === 'call:ice-candidate' || event === 'call:toggle-media') {
      const forwardedPayload =
        event === 'call:toggle-media'
          ? {
              callId,
              userId: me._id,
              audioEnabled: Boolean(payload.audioEnabled),
              videoEnabled: Boolean(payload.videoEnabled),
              screenSharing: Boolean(payload.screenSharing),
            }
          : {
              callId,
              conversationId,
              fromUserId: me._id,
              fromUser: safeCaller,
              callType: call.callType,
              ...(payload.sdp ? { sdp: payload.sdp } : {}),
              ...(payload.candidate ? { candidate: payload.candidate } : {}),
            };

      await CallSignal.insertMany(
        recipients.map((pid) => ({
          callId,
          conversationId,
          fromUserId: me._id,
          toUserId: pid,
          event: event === 'call:toggle-media' ? 'call:toggle-media' : event,
          payload: forwardedPayload,
        }))
      );

      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, error: 'Unsupported signal event' }, { status: 400 });
  } catch (err) {
    console.error('[POST /api/calls/signal]', err);
    return NextResponse.json({ ok: false, error: 'Signaling failed' }, { status: 500 });
  }
}
