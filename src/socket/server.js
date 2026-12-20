import { Server } from 'socket.io';
import { connectDB } from '../lib/db.js';
import { COOKIE_NAME, parseCookieHeader, verifyAuthToken } from '../lib/jwt.js';
import User from '../models/User.js';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import Call from '../models/Call.js';
import Notification from '../models/Notification.js';
import { resolveGroupCallTopology } from '../lib/connectors/sfuAdapter.js';
import {
  createAndPersistMessage,
  ensureParticipant,
  markConversationRead,
} from '../services/chatService.js';
import {
  syncCallToHistory,
  updateCallLifecycle,
} from '../services/callHistoryService.js';

const activeSocketsByUser = globalThis.__chatwaveSockets || new Map();
globalThis.__chatwaveSockets = activeSocketsByUser;
const activeCalls = globalThis.__chatwaveActiveCalls || new Map();
globalThis.__chatwaveActiveCalls = activeCalls;
const activeGroupCalls = globalThis.__chatwaveGroupCalls || new Map();
globalThis.__chatwaveGroupCalls = activeGroupCalls;

function formatCallDuration(ms) {
  const totalSec = Math.max(1, Math.round(ms / 1000));
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function isUserBusy(uid) {
  for (const call of activeCalls.values()) {
    if (call.activeParticipants?.includes(uid) || call.callerId === uid) return true;
  }
  return false;
}

export function initSocketServer(httpServer) {
  if (globalThis.__chatwaveIO) return globalThis.__chatwaveIO;

  const io = new Server(httpServer, {
    path: '/socket.io',
    cors: {
      origin: process.env.NEXT_PUBLIC_APP_URL || true,
      credentials: true,
    },
    pingInterval: 25000,
    pingTimeout: 20000,
  });

  // Authenticate every WebSocket handshake using HTTP-only JWT cookie
  io.use(async (socket, next) => {
    try {
      const cookies = parseCookieHeader(socket.handshake.headers?.cookie || '');
      const token = cookies[COOKIE_NAME] || socket.handshake.auth?.token;
      const userId = verifyAuthToken(token);
      if (!userId) {
        return next(new Error('Unauthorized socket connection'));
      }

      await connectDB();
      const user = await User.findById(userId).select('name username avatar').lean();
      if (!user) {
        return next(new Error('User not found'));
      }

      socket.userId = String(user._id);
      socket.user = { ...user, _id: String(user._id) };
      return next();
    } catch (err) {
      return next(new Error('Socket authentication error'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.userId;

    // Track multiple browser tabs per user
    if (!activeSocketsByUser.has(userId)) {
      activeSocketsByUser.set(userId, new Set());
    }
    const userSockets = activeSocketsByUser.get(userId);
    const wasOffline = userSockets.size === 0;
    userSockets.add(socket.id);

    // Join personal room, global presence room, and all user conversations
    socket.join(`user:${userId}`);
    socket.join('global:presence');

    try {
      await connectDB();
      const userConvs = await Conversation.find({ participants: userId }).select('_id').lean();
      for (const c of userConvs) {
        socket.join(`conv:${String(c._id)}`);
      }

      if (wasOffline) {
        await User.findByIdAndUpdate(userId, { $set: { isOnline: true, lastSeen: new Date() } });
        io.to('global:presence').emit('user:presence', {
          userId,
          isOnline: true,
          lastSeen: new Date().toISOString(),
        });
      }

      // Mark pending messages in user's conversations as delivered
      const convIds = userConvs.map((c) => c._id);
      if (convIds.length > 0) {
        const undelivered = await Message.find({
          conversation: { $in: convIds },
          sender: { $ne: userId },
          deliveredTo: { $ne: userId },
        })
          .select('_id conversation')
          .lean();

        if (undelivered.length > 0) {
          await Message.updateMany(
            { _id: { $in: undelivered.map((m) => m._id) } },
            { $addToSet: { deliveredTo: userId } }
          );
          const touchedConvs = [...new Set(undelivered.map((m) => String(m.conversation)))];
          for (const cid of touchedConvs) {
            io.to(`conv:${cid}`).emit('message:delivered', {
              conversationId: cid,
              userId,
            });
          }
        }
      }
    } catch (err) {
      console.error('[socket connection init]', err);
    }

    socket.on('conversation:join', async ({ conversationId }) => {
      try {
        const conv = await ensureParticipant(conversationId, userId);
        if (conv) socket.join(`conv:${conversationId}`);
      } catch {
        // Ignore invalid room join
      }
    });

    socket.on('typing:start', async ({ conversationId }) => {
      const conv = await ensureParticipant(conversationId, userId);
      if (!conv) return;
      socket.to(`conv:${conversationId}`).emit('typing:update', {
        conversationId,
        userId,
        userName: socket.user.name,
        isTyping: true,
      });
    });

    socket.on('typing:stop', async ({ conversationId }) => {
      const conv = await ensureParticipant(conversationId, userId);
      if (!conv) return;
      socket.to(`conv:${conversationId}`).emit('typing:update', {
        conversationId,
        userId,
        userName: socket.user.name,
        isTyping: false,
      });
    });

    socket.on('message:send', async (payload, ack) => {
      try {
        const message = await createAndPersistMessage({
          conversationId: String(payload?.conversationId || ''),
          senderId: userId,
          type: payload?.type || 'text',
          content: payload?.content || '',
          attachments: payload?.attachments || [],
          replyToId: payload?.replyTo || null,
          forwardedFromId: payload?.forwardedFrom || null,
        });
        if (typeof ack === 'function') ack({ ok: true, message });
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err?.message || 'Failed to send message' });
        }
      }
    });

    socket.on('message:delivered', async ({ conversationId, messageId }) => {
      try {
        const conv = await ensureParticipant(conversationId, userId);
        if (!conv || !messageId) return;
        await Message.findByIdAndUpdate(messageId, { $addToSet: { deliveredTo: userId } });
        io.to(`conv:${conversationId}`).emit('message:delivered', {
          conversationId,
          messageId,
          userId,
        });
      } catch {
        // Ignore
      }
    });

    socket.on('message:read', async ({ conversationId }) => {
      try {
        await markConversationRead(conversationId, userId);
      } catch {
        // Ignore
      }
    });

    // --- WebRTC 1-to-1 Audio / Video Call Signaling ---
    socket.on('call:invite', async ({ conversationId, callType = 'audio' }, ack) => {
      try {
        const conv = await ensureParticipant(conversationId, userId);
        if (!conv) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Unauthorized conversation' });
          return;
        }
        if (isUserBusy(userId)) {
          if (typeof ack === 'function') ack({ ok: false, error: 'You already have an active call.' });
          return;
        }

        const mode = callType === 'video' ? 'video' : 'audio';
        const participants = conv.participants.map(String);
        const receiverId = !conv.isGroup ? participants.find((pid) => pid !== userId) || null : null;

        await connectDB();
        const dbCall = await Call.create({
          callerId: userId,
          receiverId,
          conversationId,
          participants,
          isGroupCall: Boolean(conv.isGroup),
          callType: mode,
          callStatus: 'initiated',
          startedAt: new Date(),
        });
        const callId = String(dbCall._id);
        await syncCallToHistory(dbCall).catch(() => {});

        // If 1-to-1 receiver is already in an active call -> busy
        if (receiverId && isUserBusy(receiverId)) {
          await updateCallLifecycle(callId, {
            callStatus: 'busy',
            missedCall: true,
            endedAt: new Date(),
          }).catch(() => {});
          await Notification.create({
            recipient: receiverId,
            sender: userId,
            type: 'system',
            title: `Missed ${mode} call`,
            body: `${socket.user.name} tried to call while you were busy.`,
            conversation: conversationId,
          });
          socket.emit('call:busy', { callId, conversationId: String(conversationId) });
          if (typeof ack === 'function') ack({ ok: false, busy: true, callId, error: 'User is busy on another call.' });
          return;
        }

        const callRecord = {
          callId,
          conversationId: String(conversationId),
          callerId: userId,
          receiverId,
          participants,
          activeParticipants: [userId],
          mode,
          startedAt: Date.now(),
          acceptedAt: null,
        };
        activeCalls.set(callId, callRecord);

        const targetIds = participants.filter((pid) => pid !== userId);
        for (const pid of targetIds) {
          io.to(`user:${pid}`).emit('call:invite', {
            callId,
            conversationId: String(conversationId),
            callType: mode,
            caller: socket.user,
          });
        }

        if (typeof ack === 'function') ack({ ok: true, callId, callType: mode });
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err?.message || 'Could not start call' });
        }
      }
    });

    socket.on('call:ringing', async ({ callId, conversationId }) => {
      const call = activeCalls.get(callId);
      if (!call || call.conversationId !== String(conversationId)) return;
      if (!call.participants.includes(userId)) return;

      await updateCallLifecycle(callId, { callStatus: 'ringing' }).catch(() => {});
      io.to(`user:${call.callerId}`).emit('call:ringing', {
        callId,
        conversationId: call.conversationId,
        byUserId: userId,
      });
    });

    socket.on('call:accept', async ({ callId, conversationId }) => {
      const call = activeCalls.get(callId);
      if (!call || call.conversationId !== String(conversationId)) return;
      if (!call.participants.includes(userId)) return;

      call.acceptedAt = call.acceptedAt || Date.now();
      if (!call.activeParticipants.includes(userId)) call.activeParticipants.push(userId);

      await updateCallLifecycle(callId, {
        callStatus: 'connected',
        answeredAt: new Date(call.acceptedAt),
      }).catch(() => {});

      io.to(`user:${call.callerId}`).emit('call:accept', {
        callId,
        conversationId: call.conversationId,
        callType: call.mode,
        acceptedBy: socket.user,
      });
    });

    socket.on('call:reject', async ({ callId, conversationId, reason = 'declined' }) => {
      const call = activeCalls.get(callId);
      if (!call || call.conversationId !== String(conversationId)) return;
      if (!call.participants.includes(userId)) return;

      activeCalls.delete(callId);
      const isBusy = reason === 'busy';

      await updateCallLifecycle(callId, {
        callStatus: isBusy ? 'busy' : 'rejected',
        missedCall: isBusy,
        endedAt: new Date(),
      }).catch(() => {});

      for (const pid of call.participants) {
        if (pid !== userId) {
          io.to(`user:${pid}`).emit(isBusy ? 'call:busy' : 'call:reject', {
            callId,
            conversationId: call.conversationId,
            rejectedBy: socket.user,
            reason,
          });
        }
      }

      try {
        await createAndPersistMessage({
          conversationId: call.conversationId,
          senderId: call.callerId,
          type: 'call',
          content: `${call.mode === 'video' ? 'Video' : 'Audio'} call ${isBusy ? 'missed (busy)' : 'declined'}`,
        });
      } catch {
        // Ignore
      }
    });

    socket.on('call:missed', async ({ callId, conversationId }) => {
      const call = activeCalls.get(callId);
      if (!call || call.conversationId !== String(conversationId)) return;
      if (!call.participants.includes(userId)) return;

      activeCalls.delete(callId);
      await updateCallLifecycle(callId, {
        callStatus: 'missed',
        missedCall: true,
        endedAt: new Date(),
      }).catch(() => {});

      const targets = call.participants.filter((pid) => pid !== call.callerId);
      for (const pid of targets) {
        io.to(`user:${pid}`).emit('call:missed', {
          callId,
          conversationId: call.conversationId,
          callType: call.mode,
          caller: socket.user,
        });
      }

      try {
        if (call.receiverId) {
          await Notification.create({
            recipient: call.receiverId,
            sender: call.callerId,
            type: 'system',
            title: `Missed ${call.mode} call`,
            body: `You missed a ${call.mode} call from ${socket.user.name}.`,
            conversation: call.conversationId,
          });
        }
        await createAndPersistMessage({
          conversationId: call.conversationId,
          senderId: call.callerId,
          type: 'call',
          content: `Missed ${call.mode} call`,
        });
      } catch {
        // Ignore
      }
    });

    socket.on('call:offer', ({ callId, conversationId, targetUserId, sdp }) => {
      const call = activeCalls.get(callId);
      if (!call || !call.participants.includes(userId) || !sdp?.type || !sdp?.sdp) return;
      const room = targetUserId ? `user:${targetUserId}` : `conv:${conversationId}`;
      socket.to(room).emit('call:offer', {
        callId,
        conversationId: call.conversationId,
        fromUserId: userId,
        fromUser: socket.user,
        callType: call.mode,
        sdp,
      });
    });

    socket.on('call:answer', ({ callId, conversationId, targetUserId, sdp }) => {
      const call = activeCalls.get(callId);
      if (!call || !call.participants.includes(userId) || !sdp?.type || !sdp?.sdp) return;
      const room = targetUserId ? `user:${targetUserId}` : `conv:${conversationId}`;
      socket.to(room).emit('call:answer', {
        callId,
        conversationId: call.conversationId,
        fromUserId: userId,
        sdp,
      });
    });

    socket.on('call:ice-candidate', ({ callId, conversationId, targetUserId, candidate }) => {
      const call = activeCalls.get(callId);
      if (!call || !call.participants.includes(userId) || !candidate) return;
      const room = targetUserId ? `user:${targetUserId}` : `conv:${conversationId}`;
      socket.to(room).emit('call:ice-candidate', {
        callId,
        conversationId: call.conversationId,
        fromUserId: userId,
        candidate,
      });
    });

    socket.on('call:toggle-media', ({ callId, conversationId, audioEnabled, videoEnabled, screenSharing }) => {
      const call = activeCalls.get(callId);
      if (!call || !call.participants.includes(userId)) return;
      socket.to(`conv:${conversationId}`).emit('call:media-updated', {
        callId,
        userId,
        audioEnabled: Boolean(audioEnabled),
        videoEnabled: Boolean(videoEnabled),
        screenSharing: Boolean(screenSharing),
      });
    });

    socket.on('call:end', async ({ callId, conversationId }) => {
      const call = activeCalls.get(callId);
      if (!call || !call.participants.includes(userId)) return;
      activeCalls.delete(callId);

      const durationSec = call.acceptedAt
        ? Math.max(1, Math.round((Date.now() - call.acceptedAt) / 1000))
        : 0;
      const wasAnswered = Boolean(call.acceptedAt);

      await updateCallLifecycle(callId, {
        callStatus: wasAnswered ? 'ended' : 'missed',
        missedCall: !wasAnswered,
        endedAt: new Date(),
        duration: durationSec,
      }).catch(() => {});

      for (const pid of call.participants) {
        io.to(`user:${pid}`).emit('call:end', {
          callId,
          conversationId: call.conversationId,
          endedBy: userId,
          duration: durationSec,
        });
      }

      const label = call.mode === 'video' ? 'Video' : 'Audio';
      const summary = wasAnswered
        ? `${label} call · ${formatCallDuration(Date.now() - call.acceptedAt)}`
        : `Missed ${label.toLowerCase()} call`;

      try {
        await createAndPersistMessage({
          conversationId: call.conversationId,
          senderId: call.callerId,
          type: 'call',
          content: summary,
        });
      } catch {
        // Ignore
      }
    });

    // --- Group Audio / Video Calling (SFU-compatible) ---
    socket.on('group-call:create', async ({ conversationId, callType = 'video' }, ack) => {
      try {
        const conv = await ensureParticipant(conversationId, userId);
        if (!conv || !conv.isGroup) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Valid group conversation required' });
          return;
        }
        const mode = callType === 'video' ? 'video' : 'audio';
        let room = activeGroupCalls.get(String(conversationId));

        if (!room) {
          const dbCall = await Call.create({
            callerId: userId,
            conversationId,
            participants: conv.participants.map(String),
            isGroupCall: true,
            sfuRoomId: `sfu-conv-${conversationId}`,
            callType: mode,
            callStatus: 'connected',
            startedAt: new Date(),
            answeredAt: new Date(),
          });
          await syncCallToHistory(dbCall).catch(() => {});
          const topology = resolveGroupCallTopology({
            conversationId: String(conversationId),
            callId: String(dbCall._id),
            participantCount: conv.participants.length,
          });
          room = {
            callId: String(dbCall._id),
            conversationId: String(conversationId),
            callType: mode,
            startedAt: Date.now(),
            topology,
            peers: new Map(),
          };
          activeGroupCalls.set(String(conversationId), room);

          // Notify group members
          for (const pid of conv.participants.map(String)) {
            if (pid !== userId) {
              io.to(`user:${pid}`).emit('group-call:invite', {
                callId: room.callId,
                conversationId: room.conversationId,
                callType: room.callType,
                topology: room.topology,
                caller: socket.user,
              });
            }
          }
        }

        room.peers.set(userId, {
          userId,
          user: socket.user,
          audioEnabled: true,
          videoEnabled: mode === 'video',
          screenSharing: false,
        });

        const peerList = Array.from(room.peers.values());
        io.to(`conv:${conversationId}`).emit('group-call:participants', {
          callId: room.callId,
          conversationId: room.conversationId,
          participants: peerList,
        });

        if (typeof ack === 'function') {
          ack({ ok: true, callId: room.callId, topology: room.topology, participants: peerList });
        }
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err?.message || 'Group call error' });
      }
    });

    socket.on('group-call:join', async ({ conversationId, callType = 'video' }, ack) => {
      const conv = await ensureParticipant(conversationId, userId);
      const room = activeGroupCalls.get(String(conversationId));
      if (!conv || !room) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Group call is not active' });
        return;
      }

      room.peers.set(userId, {
        userId,
        user: socket.user,
        audioEnabled: true,
        videoEnabled: callType === 'video' || room.callType === 'video',
        screenSharing: false,
      });

      const peerList = Array.from(room.peers.values());
      io.to(`conv:${conversationId}`).emit('group-call:participants', {
        callId: room.callId,
        conversationId: room.conversationId,
        participants: peerList,
      });

      if (typeof ack === 'function') {
        ack({ ok: true, callId: room.callId, topology: room.topology, participants: peerList });
      }
    });

    socket.on('group-call:signal', async ({ conversationId, targetUserId, signal }) => {
      const conv = await ensureParticipant(conversationId, userId);
      if (!conv || !targetUserId || !signal) return;
      io.to(`user:${targetUserId}`).emit('group-call:signal', {
        conversationId: String(conversationId),
        fromUserId: userId,
        fromUser: socket.user,
        signal,
      });
    });

    socket.on('group-call:toggle-media', ({ conversationId, audioEnabled, videoEnabled, screenSharing }) => {
      const room = activeGroupCalls.get(String(conversationId));
      if (!room || !room.peers.has(userId)) return;
      const peer = room.peers.get(userId);
      room.peers.set(userId, {
        ...peer,
        audioEnabled: Boolean(audioEnabled),
        videoEnabled: Boolean(videoEnabled),
        screenSharing: Boolean(screenSharing),
      });
      io.to(`conv:${conversationId}`).emit('group-call:participants', {
        callId: room.callId,
        conversationId: room.conversationId,
        participants: Array.from(room.peers.values()),
      });
    });

    socket.on('group-call:leave', async ({ conversationId }) => {
      const room = activeGroupCalls.get(String(conversationId));
      if (!room) return;
      room.peers.delete(userId);

      const remaining = Array.from(room.peers.values());
      io.to(`conv:${conversationId}`).emit('group-call:participants', {
        callId: room.callId,
        conversationId: room.conversationId,
        participants: remaining,
      });

      if (remaining.length === 0) {
        activeGroupCalls.delete(String(conversationId));
        const durationSec = Math.max(1, Math.round((Date.now() - room.startedAt) / 1000));
        await updateCallLifecycle(room.callId, {
          callStatus: 'ended',
          endedAt: new Date(),
          duration: durationSec,
        }).catch(() => {});
        await createAndPersistMessage({
          conversationId: room.conversationId,
          senderId: userId,
          type: 'call',
          content: `Group ${room.callType} call · ${formatCallDuration(Date.now() - room.startedAt)}`,
        }).catch(() => {});
      }
    });

    socket.on('disconnect', async () => {
      const set = activeSocketsByUser.get(userId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          activeSocketsByUser.delete(userId);
          for (const [cid, call] of activeCalls.entries()) {
            if (call.participants.includes(userId)) {
              activeCalls.delete(cid);
              await updateCallLifecycle(cid, {
                callStatus: call.acceptedAt ? 'ended' : 'missed',
                missedCall: !call.acceptedAt,
                endedAt: new Date(),
                duration: call.acceptedAt ? Math.max(1, Math.round((Date.now() - call.acceptedAt) / 1000)) : 0,
              }).catch(() => {});
              for (const pid of call.participants) {
                if (pid !== userId) {
                  io.to(`user:${pid}`).emit('call:end', {
                    callId: cid,
                    conversationId: call.conversationId,
                    endedBy: userId,
                  });
                }
              }
            }
          }
          for (const [convId, room] of activeGroupCalls.entries()) {
            if (room.peers.has(userId)) {
              room.peers.delete(userId);
              const remaining = Array.from(room.peers.values());
              io.to(`conv:${convId}`).emit('group-call:participants', {
                callId: room.callId,
                conversationId: convId,
                participants: remaining,
              });
              if (remaining.length === 0) activeGroupCalls.delete(convId);
            }
          }
          const now = new Date();
          try {
            await connectDB();
            await User.findByIdAndUpdate(userId, {
              $set: { isOnline: false, lastSeen: now },
            });
            io.to('global:presence').emit('user:presence', {
              userId,
              isOnline: false,
              lastSeen: now.toISOString(),
            });
          } catch {
            // Ignore
          }
        }
      }
    });
  });

  globalThis.__chatwaveIO = io;
  return io;
}
