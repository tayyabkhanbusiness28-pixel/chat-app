import { NextResponse, connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import Call from '@/models/Call';
import CallSignal from '@/models/CallSignal';
import Notification from '@/models/Notification';
import { resolveGroupCallTopology } from '@/lib/connectors/sfuAdapter';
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

  const inviteCutoff = new Date(Date.now() - 45_000);
  const signals = await CallSignal.find({
    toUserId: me._id,
    consumedBy: { $ne: me._id },
    $or: [
      { event: { $nin: ['call:invite', 'group-call:invite'] } },
      { createdAt: { $gte: inviteCutoff } },
    ],
  })
    .sort({ createdAt: 1, _id: 1 })
    .limit(60)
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

    // --- 1-to-1 Call Invite ---
    if (event === 'call:invite') {
      const mode = payload.callType === 'video' ? 'video' : 'audio';
      const receiverId = !conv.isGroup ? otherParticipants[0] || null : null;

      // Auto-expire stale unanswered calls older than 45s or caller's own abandoned pending calls
      const staleCutoff = new Date(Date.now() - 45_000);
      await Call.updateMany(
        {
          $or: [
            { callStatus: { $in: ['initiated', 'ringing'] }, startedAt: { $lt: staleCutoff } },
            { callerId: me._id, callStatus: { $in: ['initiated', 'ringing'] } },
          ],
        },
        { $set: { callStatus: 'missed', missedCall: true, endedAt: new Date() } }
      ).catch(() => {});

      if (receiverId) {
        const activeCutoff = new Date(Date.now() - 30_000);
        const busyCall = await Call.findOne({
          $or: [{ callerId: receiverId }, { receiverId }],
          $and: [
            {
              $or: [
                { callStatus: 'connected', updatedAt: { $gte: new Date(Date.now() - 300_000) } },
                { callStatus: 'ringing', startedAt: { $gte: activeCutoff } },
              ],
            },
          ],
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

    // --- Group Calling over REST fallback ---
    if (event === 'group-call:create' || event === 'group-call:join') {
      if (!conv.isGroup) {
        return NextResponse.json({ ok: false, error: 'Valid group conversation required' }, { status: 400 });
      }
      const mode = payload.callType === 'video' ? 'video' : 'audio';
      const activeWindow = new Date(Date.now() - 3600_000);
      let call = await Call.findOne({
        conversationId,
        isGroupCall: true,
        callStatus: 'connected',
        startedAt: { $gte: activeWindow },
      });

      const peerEntry = {
        userId: me._id,
        name: me.name,
        avatar: me.avatar || '',
        audioEnabled: true,
        videoEnabled: mode === 'video',
        screenSharing: false,
      };

      const isNewRoom = !call;
      if (!call) {
        if (event === 'group-call:join') {
          return NextResponse.json({ ok: false, error: 'No active group call to join.' });
        }
        call = await Call.create({
          callerId: me._id,
          conversationId,
          participants,
          activePeers: [peerEntry],
          isGroupCall: true,
          sfuRoomId: `sfu-conv-${conversationId}`,
          callType: mode,
          callStatus: 'connected',
          startedAt: new Date(),
          answeredAt: new Date(),
        });
        await syncCallToHistory(call).catch(() => {});
      } else {
        const exists = (call.activePeers || []).some((p) => String(p.userId) === me._id);
        if (!exists) {
          call.activePeers.push(peerEntry);
          await call.save();
        }
      }

      const callId = String(call._id);
      const peersList = (call.activePeers || []).map((p) => ({
        userId: p.userId,
        name: p.name,
        avatar: p.avatar,
        audioEnabled: p.audioEnabled,
        videoEnabled: p.videoEnabled,
        screenSharing: p.screenSharing,
      }));

      if (isNewRoom && otherParticipants.length > 0) {
        await CallSignal.insertMany(
          otherParticipants.map((pid) => ({
            callId,
            conversationId,
            fromUserId: me._id,
            toUserId: pid,
            event: 'group-call:invite',
            payload: { callId, conversationId, callType: mode, caller: safeCaller },
          }))
        );
      } else if (otherParticipants.length > 0) {
        await CallSignal.insertMany(
          otherParticipants.map((pid) => ({
            callId,
            conversationId,
            fromUserId: me._id,
            toUserId: pid,
            event: 'group-call:participants',
            payload: { callId, conversationId, participants: peersList },
          }))
        );
      }

      const topology = resolveGroupCallTopology({
        conversationId,
        callId,
        participantCount: participants.length,
      });

      return NextResponse.json({
        ok: true,
        callId,
        topology,
        participants: peersList,
      });
    }

    if (event === 'group-call:leave') {
      const call = await Call.findOne({
        conversationId,
        isGroupCall: true,
        callStatus: 'connected',
      }).sort({ startedAt: -1 });

      if (!call) return NextResponse.json({ ok: true });

      call.activePeers = (call.activePeers || []).filter((p) => String(p.userId) !== me._id);
      if (call.activePeers.length === 0) {
        const durationSec = Math.max(1, Math.round((Date.now() - call.startedAt.getTime()) / 1000));
        call.callStatus = 'ended';
        call.endedAt = new Date();
        call.duration = durationSec;
        await call.save();
        await syncCallToHistory(call).catch(() => {});
        await createAndPersistMessage({
          conversationId,
          senderId: me._id,
          type: 'call',
          content: `Group ${call.callType} call · ${formatDurationText(Date.now() - call.startedAt.getTime())}`,
        }).catch(() => {});
      } else {
        await call.save();
        await CallSignal.insertMany(
          otherParticipants.map((pid) => ({
            callId: call._id,
            conversationId,
            fromUserId: me._id,
            toUserId: pid,
            event: 'group-call:participants',
            payload: {
              callId: String(call._id),
              conversationId,
              participants: call.activePeers,
            },
          }))
        );
      }
      return NextResponse.json({ ok: true });
    }

    if (event === 'group-call:toggle-media') {
      const call = await Call.findOne({
        conversationId,
        isGroupCall: true,
        callStatus: 'connected',
      }).sort({ startedAt: -1 });
      if (!call) return NextResponse.json({ ok: true });

      const peer = (call.activePeers || []).find((p) => String(p.userId) === me._id);
      if (peer) {
        peer.audioEnabled = Boolean(payload.audioEnabled);
        peer.videoEnabled = Boolean(payload.videoEnabled);
        peer.screenSharing = Boolean(payload.screenSharing);
        await call.save();
      }
      if (otherParticipants.length > 0) {
        await CallSignal.insertMany(
          otherParticipants.map((pid) => ({
            callId: call._id,
            conversationId,
            fromUserId: me._id,
            toUserId: pid,
            event: 'group-call:participants',
            payload: {
              callId: String(call._id),
              conversationId,
              participants: call.activePeers || [],
            },
          }))
        );
      }
      return NextResponse.json({ ok: true });
    }

    if (event === 'group-call:signal') {
      const targetUserId = String(payload.targetUserId || '');
      if (!isValidObjectId(targetUserId) || !participants.includes(targetUserId)) {
        return NextResponse.json({ ok: false, error: 'Invalid targetUserId' }, { status: 400 });
      }
      const call = await Call.findOne({
        conversationId,
        isGroupCall: true,
        callStatus: 'connected',
      })
        .sort({ startedAt: -1 })
        .select('_id')
        .lean();
      if (!call) return NextResponse.json({ ok: false, error: 'No active group call' });

      await CallSignal.create({
        callId: call._id,
        conversationId,
        fromUserId: me._id,
        toUserId: targetUserId,
        event: 'group-call:signal',
        payload: {
          conversationId,
          fromUserId: me._id,
          signal: payload.signal,
        },
      });
      return NextResponse.json({ ok: true });
    }

    // --- Existing 1-to-1 Call Events ---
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
      if (call.callStatus === 'initiated') {
        call.callStatus = 'ringing';
        await call.save();
        await syncCallToHistory(call).catch(() => {});
      }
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

    if (
      event === 'call:offer' ||
      event === 'call:answer' ||
      event === 'call:ice-candidate' ||
      event === 'call:ice-batch' ||
      event === 'call:toggle-media'
    ) {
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
              ...(Array.isArray(payload.candidates) ? { candidates: payload.candidates } : {}),
            };

      await CallSignal.insertMany(
        recipients.map((pid) => ({
          callId,
          conversationId,
          fromUserId: me._id,
          toUserId: pid,
          event,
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
