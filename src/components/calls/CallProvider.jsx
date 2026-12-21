'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import dynamic from 'next/dynamic';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';

const IncomingCallModal = dynamic(() => import('./IncomingCallModal'), { ssr: false });
const ActiveAudioCall = dynamic(() => import('./ActiveAudioCall'), { ssr: false });
const ActiveVideoCall = dynamic(() => import('./ActiveVideoCall'), { ssr: false });
const GroupCallModal = dynamic(() => import('./GroupCallModal'), { ssr: false });

const CallContext = createContext(null);

const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

const INITIAL_CALL_STATE = {
  status: 'idle', // 'idle' | 'calling' | 'ringing' | 'incoming' | 'connected'
  callId: null,
  conversationId: null,
  callType: 'audio',
  isCaller: false,
  peerUser: null,
  audioEnabled: true,
  videoEnabled: false,
  screenSharing: false,
  connectionState: 'new',
  peerMedia: { audioEnabled: true, videoEnabled: true, screenSharing: false },
  durationSec: 0,
};

const INITIAL_GROUP_CALL = {
  active: false,
  callId: null,
  conversationId: null,
  title: 'Group Call',
  callType: 'video',
  topology: null,
  participants: [],
  audioEnabled: true,
  videoEnabled: true,
  screenSharing: false,
  durationSec: 0,
};

export function CallProvider({ children }) {
  const { user } = useAuth();
  const { socket, connected } = useSocket();

  const [callState, setCallState] = useState(INITIAL_CALL_STATE);
  const [groupCall, setGroupCall] = useState(INITIAL_GROUP_CALL);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [groupRemoteStreams, setGroupRemoteStreams] = useState({});
  const [videoDevices, setVideoDevices] = useState([]);
  const [activeCameraIdx, setActiveCameraIdx] = useState(0);
  const [audioOutputs, setAudioOutputs] = useState([]);
  const [selectedAudioOutput, setSelectedAudioOutput] = useState('');

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const cameraTrackRef = useRef(null);
  const screenTrackRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingIceRef = useRef([]);
  const iceBatchQueueRef = useRef([]);
  const iceBatchTimerRef = useRef(null);
  const sdpDispatchedRef = useRef(false);
  const iceConfigRef = useRef({ iceServers: DEFAULT_ICE_SERVERS, hasTurn: false, loadedAt: 0 });
  const ringTimeoutRef = useRef(null);
  const failWarnTimerRef = useRef(null);
  const iceRestartAttemptedRef = useRef(false);
  const turnWarningShownRef = useRef(false);
  const groupPeersRef = useRef(new Map());
  const triggerPollRef = useRef(null);

  const callStateRef = useRef(INITIAL_CALL_STATE);
  callStateRef.current = callState;
  const groupCallRef = useRef(INITIAL_GROUP_CALL);
  groupCallRef.current = groupCall;
  const signalDispatcherRef = useRef({});

  // Load webrtc-adapter client-side for cross-browser compatibility
  useEffect(() => {
    import('webrtc-adapter').catch(() => {});
  }, []);

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter((d) => d.kind === 'videoinput');
      const speakers = devices.filter((d) => d.kind === 'audiooutput');
      setVideoDevices(cams);
      setAudioOutputs(speakers);
      if (speakers.length > 0 && !selectedAudioOutput) {
        setSelectedAudioOutput(speakers[0].deviceId);
      }
    } catch {
      // Ignore enumerate failure
    }
  }, [selectedAudioOutput]);

  const fetchIceConfig = useCallback(async () => {
    const cached = iceConfigRef.current;
    if (cached.loadedAt && Date.now() - cached.loadedAt < 300_000) {
      return cached;
    }
    try {
      const res = await fetch('/api/calls/ice-config', {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (!res.ok) return iceConfigRef.current;
      const data = await res.json();
      const next = {
        iceServers: data.iceServers?.length ? data.iceServers : DEFAULT_ICE_SERVERS,
        hasTurn: Boolean(data.hasTurn),
        loadedAt: Date.now(),
      };
      iceConfigRef.current = next;
      return next;
    } catch {
      return iceConfigRef.current;
    }
  }, []);

  useEffect(() => {
    if (user?._id) {
      fetchIceConfig();
    }
  }, [user?._id, fetchIceConfig]);

  const clearRingTimeout = useCallback(() => {
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
  }, []);

  const stopTracks = useCallback((stream) => {
    if (!stream) return;
    stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // Ignore
      }
    });
  }, []);

  const cleanupOneToOne = useCallback(() => {
    clearRingTimeout();
    if (iceBatchTimerRef.current) {
      clearTimeout(iceBatchTimerRef.current);
      iceBatchTimerRef.current = null;
    }
    if (failWarnTimerRef.current) {
      clearTimeout(failWarnTimerRef.current);
      failWarnTimerRef.current = null;
    }
    iceBatchQueueRef.current = [];
    sdpDispatchedRef.current = false;
    turnWarningShownRef.current = false;
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.oniceconnectionstatechange = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (screenTrackRef.current) {
      try {
        screenTrackRef.current.stop();
      } catch {
        // Ignore
      }
      screenTrackRef.current = null;
    }
    cameraTrackRef.current = null;
    stopTracks(localStreamRef.current);
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    pendingIceRef.current = [];
    iceRestartAttemptedRef.current = false;
    setLocalStream(null);
    setRemoteStream(null);
    setCallState(INITIAL_CALL_STATE);
  }, [clearRingTimeout, stopTracks]);

  const cleanupGroupCall = useCallback(() => {
    for (const pc of groupPeersRef.current.values()) {
      pc.close();
    }
    groupPeersRef.current.clear();
    if (screenTrackRef.current) {
      try {
        screenTrackRef.current.stop();
      } catch {
        // Ignore
      }
      screenTrackRef.current = null;
    }
    cameraTrackRef.current = null;
    stopTracks(localStreamRef.current);
    localStreamRef.current = null;
    setLocalStream(null);
    setGroupRemoteStreams({});
    setGroupCall(INITIAL_GROUP_CALL);
  }, [stopTracks]);

  useEffect(() => () => {
    cleanupOneToOne();
    cleanupGroupCall();
  }, [cleanupOneToOne, cleanupGroupCall]);

  // Call timers
  useEffect(() => {
    if (callState.status !== 'connected') return undefined;
    const id = setInterval(() => {
      setCallState((prev) => ({ ...prev, durationSec: prev.durationSec + 1 }));
    }, 1000);
    return () => clearInterval(id);
  }, [callState.status]);

  useEffect(() => {
    if (!groupCall.active) return undefined;
    const id = setInterval(() => {
      setGroupCall((prev) => ({ ...prev, durationSec: prev.durationSec + 1 }));
    }, 1000);
    return () => clearInterval(id);
  }, [groupCall.active]);

  const acquireMedia = useCallback(
    async (requestedType) => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        throw new Error('WebRTC media devices are not supported in this browser.');
      }

      if (requestedType === 'video') {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
            video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
          });
          cameraTrackRef.current = stream.getVideoTracks()[0] || null;
          await refreshDevices();
          return { stream, actualType: 'video' };
        } catch {
          const audioStream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
            video: false,
          });
          toast.warning('Camera unavailable — continuing with audio only');
          await refreshDevices();
          return { stream: audioStream, actualType: 'audio' };
        }
      }

      const audioStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      await refreshDevices();
      return { stream: audioStream, actualType: 'audio' };
    },
    [refreshDevices]
  );

  const flushPendingIce = useCallback(async (pc) => {
    while (pendingIceRef.current.length > 0) {
      const cand = pendingIceRef.current.shift();
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Ignore stale candidate
      }
    }
  }, []);

  const emitSignal = useCallback(
    async (event, payload, withAck = false) => {
      if (socket && connected) {
        if (withAck) {
          return new Promise((resolve) => {
            socket.emit(event, payload, resolve);
          });
        }
        socket.emit(event, payload);
        return { ok: true };
      }

      try {
        const res = await fetch('/api/calls/signal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ event, payload }),
        });
        return await res.json();
      } catch (err) {
        return { ok: false, error: err?.message || 'Signaling network error' };
      }
    },
    [socket, connected]
  );

  const flushIceBatchQueue = useCallback(
    async (callId, conversationId, targetUserId) => {
      if (iceBatchTimerRef.current) {
        clearTimeout(iceBatchTimerRef.current);
        iceBatchTimerRef.current = null;
      }
      if (!sdpDispatchedRef.current || iceBatchQueueRef.current.length === 0) return;
      const batch = iceBatchQueueRef.current.splice(0, iceBatchQueueRef.current.length);
      await emitSignal('call:ice-batch', {
        callId,
        conversationId,
        targetUserId,
        candidates: batch,
      });
    },
    [emitSignal]
  );

  const createPeerConnection = useCallback(
    async (callId, conversationId, targetUserId, stream) => {
      const { iceServers, hasTurn } = await fetchIceConfig();
      const pc = new RTCPeerConnection({
        iceServers,
        iceCandidatePoolSize: 10,
        bundlePolicy: 'max-bundle',
        rtcpMuxPolicy: 'require',
      });
      const remote = new MediaStream();
      remoteStreamRef.current = remote;
      setRemoteStream(remote);

      if (stream) {
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      }

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          event.streams[0].getTracks().forEach((t) => {
            if (!remote.getTracks().some((rt) => rt.id === t.id)) {
              remote.addTrack(t);
            }
          });
        } else if (event.track) {
          remote.addTrack(event.track);
        }
        setRemoteStream(new MediaStream(remote.getTracks()));
      };

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        if (socket && connected) {
          emitSignal('call:ice-candidate', {
            callId,
            conversationId,
            targetUserId,
            candidate: event.candidate,
          });
          return;
        }
        iceBatchQueueRef.current.push(event.candidate);
        if (sdpDispatchedRef.current && !iceBatchTimerRef.current) {
          iceBatchTimerRef.current = setTimeout(() => {
            flushIceBatchQueue(callId, conversationId, targetUserId);
          }, 120);
        }
      };

      const handleConnState = async (state) => {
        if (state === 'connected' || state === 'completed') {
          if (failWarnTimerRef.current) {
            clearTimeout(failWarnTimerRef.current);
            failWarnTimerRef.current = null;
          }
          iceRestartAttemptedRef.current = false;
          setCallState((prev) => ({
            ...prev,
            status: 'connected',
            connectionState: 'connected',
          }));
          return;
        }

        if (state === 'disconnected' || state === 'failed') {
          setCallState((prev) => ({ ...prev, connectionState: 'reconnecting' }));
          if (!iceRestartAttemptedRef.current && callStateRef.current.isCaller) {
            iceRestartAttemptedRef.current = true;
            try {
              if (typeof pc.restartIce === 'function') pc.restartIce();
              const offer = await pc.createOffer({ iceRestart: true });
              await pc.setLocalDescription(offer);
              await emitSignal('call:offer', {
                callId,
                conversationId,
                targetUserId,
                sdp: offer,
              });
            } catch {
              // Ignore ICE restart error
            }
          }

          if (state === 'failed' && !hasTurn && !turnWarningShownRef.current && !failWarnTimerRef.current) {
            failWarnTimerRef.current = setTimeout(() => {
              failWarnTimerRef.current = null;
              if (
                pcRef.current &&
                pcRef.current.iceConnectionState !== 'connected' &&
                pcRef.current.iceConnectionState !== 'completed' &&
                !turnWarningShownRef.current
              ) {
                turnWarningShownRef.current = true;
                toast.error(
                  'Direct P2P connection failed across networks. Open Settings -> Call Relay (TURN) or set TURN_URL / METERED_API_KEY in Vercel.'
                );
              }
            }, 3500);
          }
        }
      };

      pc.onconnectionstatechange = () => handleConnState(pc.connectionState);
      pc.oniceconnectionstatechange = () => handleConnState(pc.iceConnectionState);

      pcRef.current = pc;
      return pc;
    },
    [fetchIceConfig, emitSignal, socket, connected, flushIceBatchQueue]
  );

  // --- 1-to-1 Call Actions ---
  const startCall = useCallback(
    async (conversation, callType = 'audio') => {
      if (!user?._id) {
        toast.error('Please sign in to place a call.');
        return;
      }
      if (!conversation?._id) return;
      if (callStateRef.current.status !== 'idle' || groupCallRef.current.active) {
        toast.info('You are already in an active call.');
        return;
      }

      const otherUser = (conversation.participants || []).find(
        (p) => String(p._id) !== String(user?._id)
      );

      try {
        const [{ stream, actualType }] = await Promise.all([
          acquireMedia(callType),
          fetchIceConfig(),
        ]);
        localStreamRef.current = stream;
        setLocalStream(stream);

        const ack = await emitSignal(
          'call:invite',
          { conversationId: conversation._id, callType: actualType },
          true
        );

        if (!ack?.ok) {
          cleanupOneToOne();
          if (ack?.busy) toast.warning('User is busy on another call.');
          else toast.error(ack?.error || 'Could not start call.');
          return;
        }

        setCallState({
          status: 'calling',
          callId: ack.callId,
          conversationId: conversation._id,
          callType: actualType,
          isCaller: true,
          peerUser: otherUser || { name: 'ChatWave User' },
          audioEnabled: true,
          videoEnabled: actualType === 'video',
          screenSharing: false,
          connectionState: 'new',
          peerMedia: {
            audioEnabled: true,
            videoEnabled: actualType === 'video',
            screenSharing: false,
          },
          durationSec: 0,
        });

        triggerPollRef.current?.();

        // 45-second unanswered ring timeout -> missed call
        clearRingTimeout();
        ringTimeoutRef.current = setTimeout(() => {
          const cur = callStateRef.current;
          if (cur.callId === ack.callId && (cur.status === 'calling' || cur.status === 'ringing')) {
            emitSignal('call:missed', {
              callId: cur.callId,
              conversationId: cur.conversationId,
            });
            toast.info('No answer — missed call');
            cleanupOneToOne();
          }
        }, 45000);
      } catch (err) {
        cleanupOneToOne();
        toast.error(err?.message || 'Microphone or camera permission denied.');
      }
    },
    [user?._id, acquireMedia, emitSignal, cleanupOneToOne, clearRingTimeout]
  );

  const acceptIncomingCall = useCallback(async () => {
    const cur = callStateRef.current;
    if (cur.status !== 'incoming') return;

    try {
      const [{ stream, actualType }] = await Promise.all([
        acquireMedia(cur.callType),
        fetchIceConfig(),
      ]);
      localStreamRef.current = stream;
      setLocalStream(stream);

      await createPeerConnection(cur.callId, cur.conversationId, cur.peerUser?._id, stream);

      setCallState((prev) => ({
        ...prev,
        status: 'connecting',
        callType: actualType,
        audioEnabled: true,
        videoEnabled: actualType === 'video',
      }));

      await emitSignal('call:accept', {
        callId: cur.callId,
        conversationId: cur.conversationId,
      });
      triggerPollRef.current?.();
    } catch (err) {
      toast.error(err?.message || 'Could not access media devices');
      emitSignal('call:reject', {
        callId: cur.callId,
        conversationId: cur.conversationId,
        reason: 'declined',
      });
      cleanupOneToOne();
    }
  }, [acquireMedia, createPeerConnection, emitSignal, cleanupOneToOne]);

  const rejectIncomingCall = useCallback(() => {
    const cur = callStateRef.current;
    if (cur.callId) {
      emitSignal('call:reject', {
        callId: cur.callId,
        conversationId: cur.conversationId,
        reason: 'declined',
      });
    }
    cleanupOneToOne();
  }, [emitSignal, cleanupOneToOne]);

  const endCall = useCallback(() => {
    const cur = callStateRef.current;
    if (cur.callId) {
      if (cur.status === 'calling' || cur.status === 'ringing') {
        emitSignal('call:missed', {
          callId: cur.callId,
          conversationId: cur.conversationId,
        });
      } else {
        emitSignal('call:end', {
          callId: cur.callId,
          conversationId: cur.conversationId,
        });
      }
    }
    cleanupOneToOne();
  }, [emitSignal, cleanupOneToOne]);

  const replaceVideoTrackOnPeers = useCallback((newTrack) => {
    if (pcRef.current) {
      const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) sender.replaceTrack(newTrack).catch(() => {});
    }
    for (const pc of groupPeersRef.current.values()) {
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) sender.replaceTrack(newTrack).catch(() => {});
    }
  }, []);

  const stopScreenShare = useCallback(() => {
    if (screenTrackRef.current) {
      screenTrackRef.current.onended = null;
      try {
        screenTrackRef.current.stop();
      } catch {
        // Ignore
      }
      screenTrackRef.current = null;
    }

    const camTrack = cameraTrackRef.current;
    if (camTrack && localStreamRef.current) {
      const audioTracks = localStreamRef.current.getAudioTracks();
      const restored = new MediaStream([...audioTracks, camTrack]);
      localStreamRef.current = restored;
      setLocalStream(restored);
      replaceVideoTrackOnPeers(camTrack);
    }

    if (callStateRef.current.status !== 'idle') {
      setCallState((prev) => ({ ...prev, screenSharing: false }));
      emitSignal('call:toggle-media', {
        callId: callStateRef.current.callId,
        conversationId: callStateRef.current.conversationId,
        audioEnabled: callStateRef.current.audioEnabled,
        videoEnabled: callStateRef.current.videoEnabled,
        screenSharing: false,
      });
    }

    if (groupCallRef.current.active) {
      setGroupCall((prev) => ({ ...prev, screenSharing: false }));
      emitSignal('group-call:toggle-media', {
        conversationId: groupCallRef.current.conversationId,
        audioEnabled: groupCallRef.current.audioEnabled,
        videoEnabled: groupCallRef.current.videoEnabled,
        screenSharing: false,
      });
    }
  }, [replaceVideoTrackOnPeers, emitSignal]);

  const toggleScreenShare = useCallback(async () => {
    const isSharing = callStateRef.current.screenSharing || groupCallRef.current.screenSharing;
    if (isSharing) {
      stopScreenShare();
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error('Screen sharing is not supported in this browser.');
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;
      screenTrackRef.current = screenTrack;

      const audioTracks = localStreamRef.current ? localStreamRef.current.getAudioTracks() : [];
      const nextLocal = new MediaStream([...audioTracks, screenTrack]);
      localStreamRef.current = nextLocal;
      setLocalStream(nextLocal);
      replaceVideoTrackOnPeers(screenTrack);

      screenTrack.onended = () => {
        stopScreenShare();
      };

      if (callStateRef.current.status !== 'idle') {
        setCallState((prev) => ({ ...prev, screenSharing: true }));
        emitSignal('call:toggle-media', {
          callId: callStateRef.current.callId,
          conversationId: callStateRef.current.conversationId,
          audioEnabled: callStateRef.current.audioEnabled,
          videoEnabled: callStateRef.current.videoEnabled,
          screenSharing: true,
        });
      }

      if (groupCallRef.current.active) {
        setGroupCall((prev) => ({ ...prev, screenSharing: true }));
        emitSignal('group-call:toggle-media', {
          conversationId: groupCallRef.current.conversationId,
          audioEnabled: groupCallRef.current.audioEnabled,
          videoEnabled: groupCallRef.current.videoEnabled,
          screenSharing: true,
        });
      }
    } catch {
      toast.info('Screen sharing cancelled');
    }
  }, [replaceVideoTrackOnPeers, emitSignal, stopScreenShare]);

  const switchCamera = useCallback(async () => {
    if (videoDevices.length < 2 || !localStreamRef.current) return;
    const nextIdx = (activeCameraIdx + 1) % videoDevices.length;
    const nextDev = videoDevices[nextIdx];
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: nextDev.deviceId } },
        audio: false,
      });
      const newVideoTrack = newStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      if (cameraTrackRef.current) cameraTrackRef.current.stop();
      cameraTrackRef.current = newVideoTrack;

      const audioTracks = localStreamRef.current.getAudioTracks();
      const updated = new MediaStream([...audioTracks, newVideoTrack]);
      localStreamRef.current = updated;
      setLocalStream(updated);
      setActiveCameraIdx(nextIdx);
      replaceVideoTrackOnPeers(newVideoTrack);
      toast.success(`Switched camera to ${nextDev.label || `Camera ${nextIdx + 1}`}`);
    } catch {
      toast.error('Could not switch camera.');
    }
  }, [videoDevices, activeCameraIdx, replaceVideoTrackOnPeers]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    const cur = callStateRef.current;
    if (!stream || cur.status === 'idle') return;
    const nextAudio = !cur.audioEnabled;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = nextAudio;
    });
    setCallState((prev) => ({ ...prev, audioEnabled: nextAudio }));
    emitSignal('call:toggle-media', {
      callId: cur.callId,
      conversationId: cur.conversationId,
      audioEnabled: nextAudio,
      videoEnabled: cur.videoEnabled,
      screenSharing: cur.screenSharing,
    });
  }, [emitSignal]);

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current;
    const cur = callStateRef.current;
    if (!stream || cur.status === 'idle') return;
    const videoTracks = stream.getVideoTracks();
    if (videoTracks.length === 0) {
      toast.info('No camera stream available.');
      return;
    }
    const nextVideo = !cur.videoEnabled;
    videoTracks.forEach((t) => {
      t.enabled = nextVideo;
    });
    setCallState((prev) => ({ ...prev, videoEnabled: nextVideo }));
    emitSignal('call:toggle-media', {
      callId: cur.callId,
      conversationId: cur.conversationId,
      audioEnabled: cur.audioEnabled,
      videoEnabled: nextVideo,
      screenSharing: cur.screenSharing,
    });
  }, [emitSignal]);

  // --- Group Call Actions (Socket.IO + Vercel REST fallback) ---
  const createGroupPeer = useCallback(
    async (conversationId, targetUserId, initiator) => {
      if (groupPeersRef.current.has(targetUserId)) {
        return groupPeersRef.current.get(targetUserId);
      }
      const { iceServers } = await fetchIceConfig();
      const pc = new RTCPeerConnection({ iceServers, iceCandidatePoolSize: 6 });
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => pc.addTrack(t, localStreamRef.current));
      }

      pc.ontrack = (event) => {
        const stream = event.streams?.[0] || new MediaStream([event.track]);
        setGroupRemoteStreams((prev) => ({ ...prev, [targetUserId]: stream }));
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          emitSignal('group-call:signal', {
            conversationId,
            targetUserId,
            signal: { candidate: event.candidate },
          });
        }
      };

      groupPeersRef.current.set(targetUserId, pc);

      if (initiator) {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await emitSignal('group-call:signal', {
          conversationId,
          targetUserId,
          signal: { sdp: offer },
        });
      }
      return pc;
    },
    [fetchIceConfig, emitSignal]
  );

  const startGroupCall = useCallback(
    async (conversation, callType = 'video') => {
      if (!user?._id) {
        toast.error('Please sign in to start a group call.');
        return;
      }
      if (!conversation?._id || !conversation.isGroup) return;
      if (callStateRef.current.status !== 'idle' || groupCallRef.current.active) {
        toast.info('You already have an active call.');
        return;
      }

      try {
        const [{ stream, actualType }] = await Promise.all([
          acquireMedia(callType),
          fetchIceConfig(),
        ]);
        localStreamRef.current = stream;
        setLocalStream(stream);

        const ack = await emitSignal(
          'group-call:create',
          { conversationId: conversation._id, callType: actualType },
          true
        );

        if (!ack?.ok) {
          cleanupGroupCall();
          toast.error(ack?.error || 'Could not start group call');
          return;
        }

        setGroupCall({
          active: true,
          callId: ack.callId,
          conversationId: conversation._id,
          title: conversation.group?.name || 'Group Call',
          callType: actualType,
          topology: ack.topology,
          participants: ack.participants || [],
          audioEnabled: true,
          videoEnabled: actualType === 'video',
          screenSharing: false,
          durationSec: 0,
        });

        triggerPollRef.current?.();
        for (const p of ack.participants || []) {
          if (String(p.userId) !== String(user?._id)) {
            createGroupPeer(conversation._id, p.userId, true);
          }
        }
      } catch (err) {
        cleanupGroupCall();
        toast.error(err?.message || 'Microphone/camera access denied.');
      }
    },
    [acquireMedia, fetchIceConfig, emitSignal, cleanupGroupCall, user?._id, createGroupPeer]
  );

  const joinGroupCall = useCallback(
    async (conversationId, callType = 'video', title = 'Group Call') => {
      if (!user?._id) return;
      try {
        const [{ stream, actualType }] = await Promise.all([
          acquireMedia(callType),
          fetchIceConfig(),
        ]);
        localStreamRef.current = stream;
        setLocalStream(stream);

        const ack = await emitSignal(
          'group-call:join',
          { conversationId, callType: actualType },
          true
        );

        if (!ack?.ok) {
          cleanupGroupCall();
          toast.error(ack?.error || 'Group call already ended');
          return;
        }

        setGroupCall({
          active: true,
          callId: ack.callId,
          conversationId,
          title,
          callType: actualType,
          topology: ack.topology,
          participants: ack.participants || [],
          audioEnabled: true,
          videoEnabled: actualType === 'video',
          screenSharing: false,
          durationSec: 0,
        });

        triggerPollRef.current?.();
        for (const p of ack.participants || []) {
          if (String(p.userId) !== String(user?._id)) {
            createGroupPeer(conversationId, p.userId, true);
          }
        }
      } catch (err) {
        cleanupGroupCall();
        toast.error(err?.message || 'Could not join group call');
      }
    },
    [user?._id, acquireMedia, fetchIceConfig, emitSignal, cleanupGroupCall, createGroupPeer]
  );

  const leaveGroupCall = useCallback(() => {
    const cur = groupCallRef.current;
    if (cur.active) {
      emitSignal('group-call:leave', { conversationId: cur.conversationId });
    }
    cleanupGroupCall();
    toast.info('Left group call');
  }, [emitSignal, cleanupGroupCall]);

  const toggleGroupMute = useCallback(() => {
    const stream = localStreamRef.current;
    const cur = groupCallRef.current;
    if (!stream || !cur.active) return;
    const nextAudio = !cur.audioEnabled;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = nextAudio;
    });
    setGroupCall((prev) => ({ ...prev, audioEnabled: nextAudio }));
    emitSignal('group-call:toggle-media', {
      conversationId: cur.conversationId,
      audioEnabled: nextAudio,
      videoEnabled: cur.videoEnabled,
      screenSharing: cur.screenSharing,
    });
  }, [emitSignal]);

  const toggleGroupCamera = useCallback(() => {
    const stream = localStreamRef.current;
    const cur = groupCallRef.current;
    if (!stream || !cur.active) return;
    const nextVideo = !cur.videoEnabled;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = nextVideo;
    });
    setGroupCall((prev) => ({ ...prev, videoEnabled: nextVideo }));
    emitSignal('group-call:toggle-media', {
      conversationId: cur.conversationId,
      audioEnabled: cur.audioEnabled,
      videoEnabled: nextVideo,
      screenSharing: cur.screenSharing,
    });
  }, [emitSignal]);

  // --- Socket.IO + REST Fallback Signaling Listeners ---
  useEffect(() => {
    const onInvite = ({ callId, conversationId, callType, caller }) => {
      if (callStateRef.current.status !== 'idle' || groupCallRef.current.active) {
        emitSignal('call:reject', { callId, conversationId, reason: 'busy' });
        return;
      }

      const mode = callType === 'video' ? 'video' : 'audio';
      setCallState({
        status: 'incoming',
        callId,
        conversationId,
        callType: mode,
        isCaller: false,
        peerUser: caller,
        audioEnabled: true,
        videoEnabled: mode === 'video',
        screenSharing: false,
        connectionState: 'ringing',
        peerMedia: { audioEnabled: true, videoEnabled: mode === 'video', screenSharing: false },
        durationSec: 0,
      });

      emitSignal('call:ringing', { callId, conversationId });
      toast.info(`Incoming ${mode} call from ${caller?.name || 'ChatWave user'}`);
    };

    const onRinging = ({ callId }) => {
      if (callStateRef.current.callId === callId) {
        setCallState((prev) => ({ ...prev, status: 'ringing' }));
      }
    };

    const onAccept = async ({ callId, conversationId, acceptedBy }) => {
      const cur = callStateRef.current;
      if (cur.callId !== callId) return;
      clearRingTimeout();

      const targetId = acceptedBy?._id || cur.peerUser?._id;
      const pc =
        pcRef.current ||
        (await createPeerConnection(callId, conversationId, targetId, localStreamRef.current));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      setCallState((prev) => ({
        ...prev,
        status: 'connecting',
        peerUser: acceptedBy || prev.peerUser,
      }));

      await emitSignal('call:offer', {
        callId,
        conversationId,
        targetUserId: targetId,
        sdp: offer,
      });
      sdpDispatchedRef.current = true;
      await flushIceBatchQueue(callId, conversationId, targetId);
    };

    const onOffer = async ({ callId, conversationId, fromUserId, sdp }) => {
      const cur = callStateRef.current;
      if (cur.callId !== callId) return;

      const pc =
        pcRef.current ||
        (await createPeerConnection(callId, conversationId, fromUserId, localStreamRef.current));

      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      await flushPendingIce(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await emitSignal('call:answer', {
        callId,
        conversationId,
        targetUserId: fromUserId,
        sdp: answer,
      });
      sdpDispatchedRef.current = true;
      await flushIceBatchQueue(callId, conversationId, fromUserId);
    };

    const onAnswer = async ({ callId, sdp }) => {
      const cur = callStateRef.current;
      if (cur.callId !== callId || !pcRef.current) return;
      await pcRef.current.setRemoteDescription(new RTCSessionDescription(sdp));
      await flushPendingIce(pcRef.current);
    };

    const onIceCandidate = async ({ callId, candidate }) => {
      const cur = callStateRef.current;
      if (cur.callId !== callId || !candidate) return;
      const pc = pcRef.current;
      if (pc && pc.remoteDescription) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore stale ICE
        }
      } else {
        pendingIceRef.current.push(candidate);
      }
    };

    const onIceBatch = async ({ callId, candidates }) => {
      if (!Array.isArray(candidates)) return;
      for (const candidate of candidates) {
        await onIceCandidate({ callId, candidate });
      }
    };

    const onReject = ({ callId }) => {
      if (callStateRef.current.callId !== callId) return;
      toast.error('Call rejected');
      cleanupOneToOne();
    };

    const onBusy = ({ callId }) => {
      if (callStateRef.current.callId !== callId) return;
      toast.warning('User is busy on another call');
      cleanupOneToOne();
    };

    const onMissed = ({ callId, callType, caller }) => {
      if (callStateRef.current.callId === callId) {
        cleanupOneToOne();
      }
      toast.warning(`Missed ${callType} call from ${caller?.name || 'User'}`);
    };

    const onEnd = ({ callId }) => {
      if (callStateRef.current.callId !== callId) return;
      toast.info('Call ended');
      cleanupOneToOne();
    };

    const onMediaUpdated = ({ callId, audioEnabled, videoEnabled, screenSharing }) => {
      if (callStateRef.current.callId !== callId) return;
      setCallState((prev) => ({
        ...prev,
        peerMedia: { audioEnabled, videoEnabled, screenSharing },
      }));
    };

    // Group call events (shared between Socket.IO & Vercel REST polling)
    const onGroupInvite = ({ conversationId, callType, caller }) => {
      if (groupCallRef.current.active || callStateRef.current.status !== 'idle') return;
      toast.info(`${caller?.name || 'Someone'} started a group ${callType} call`, {
        action: {
          label: 'Join',
          onClick: () => joinGroupCall(conversationId, callType, 'Group Call'),
        },
      });
    };

    const onGroupParticipants = ({ conversationId, participants }) => {
      if (!groupCallRef.current.active || groupCallRef.current.conversationId !== conversationId) {
        return;
      }
      setGroupCall((prev) => ({ ...prev, participants }));
      const activeIds = new Set(participants.map((p) => String(p.userId)));
      for (const [pid, pc] of groupPeersRef.current.entries()) {
        if (!activeIds.has(pid)) {
          pc.close();
          groupPeersRef.current.delete(pid);
          setGroupRemoteStreams((prev) => {
            const copy = { ...prev };
            delete copy[pid];
            return copy;
          });
        }
      }
    };

    const onGroupSignal = async ({ conversationId, fromUserId, signal }) => {
      if (!groupCallRef.current.active || groupCallRef.current.conversationId !== conversationId) {
        return;
      }
      const pc = await createGroupPeer(conversationId, fromUserId, false);
      if (signal.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        if (signal.sdp.type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await emitSignal('group-call:signal', {
            conversationId,
            targetUserId: fromUserId,
            signal: { sdp: answer },
          });
        }
      } else if (signal.candidate) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
        } catch {
          // Ignore
        }
      }
    };

    signalDispatcherRef.current = {
      'call:invite': onInvite,
      'call:ringing': onRinging,
      'call:accept': onAccept,
      'call:offer': onOffer,
      'call:answer': onAnswer,
      'call:ice-candidate': onIceCandidate,
      'call:ice-batch': onIceBatch,
      'call:reject': onReject,
      'call:busy': onBusy,
      'call:missed': onMissed,
      'call:end': onEnd,
      'call:toggle-media': onMediaUpdated,
      'call:media-updated': onMediaUpdated,
      'group-call:invite': onGroupInvite,
      'group-call:participants': onGroupParticipants,
      'group-call:signal': onGroupSignal,
    };

    if (!socket) return undefined;

    socket.on('call:invite', onInvite);
    socket.on('call:ringing', onRinging);
    socket.on('call:accept', onAccept);
    socket.on('call:offer', onOffer);
    socket.on('call:answer', onAnswer);
    socket.on('call:ice-candidate', onIceCandidate);
    socket.on('call:reject', onReject);
    socket.on('call:busy', onBusy);
    socket.on('call:missed', onMissed);
    socket.on('call:end', onEnd);
    socket.on('call:media-updated', onMediaUpdated);

    socket.on('group-call:invite', onGroupInvite);
    socket.on('group-call:participants', onGroupParticipants);
    socket.on('group-call:signal', onGroupSignal);

    return () => {
      socket.off('call:invite', onInvite);
      socket.off('call:ringing', onRinging);
      socket.off('call:accept', onAccept);
      socket.off('call:offer', onOffer);
      socket.off('call:answer', onAnswer);
      socket.off('call:ice-candidate', onIceCandidate);
      socket.off('call:reject', onReject);
      socket.off('call:busy', onBusy);
      socket.off('call:missed', onMissed);
      socket.off('call:end', onEnd);
      socket.off('call:media-updated', onMediaUpdated);

      socket.off('group-call:invite', onGroupInvite);
      socket.off('group-call:participants', onGroupParticipants);
      socket.off('group-call:signal', onGroupSignal);
    };
  }, [
    socket,
    emitSignal,
    clearRingTimeout,
    createPeerConnection,
    flushIceBatchQueue,
    flushPendingIce,
    cleanupOneToOne,
    joinGroupCall,
    createGroupPeer,
  ]);

  // Adaptive non-overlapping REST Signaling Polling Fallback when Socket.IO is unavailable (Vercel)
  useEffect(() => {
    if (!user?._id || connected) {
      triggerPollRef.current = null;
      return undefined;
    }
    let active = true;
    let timerId = null;
    let inFlight = false;

    const scheduleNext = () => {
      if (!active) return;
      const inActiveCall =
        callStateRef.current.status !== 'idle' || groupCallRef.current.active;
      const delayMs = inActiveCall ? 350 : 2000;
      timerId = setTimeout(runPoll, delayMs);
    };

    const runPoll = async () => {
      if (!active || inFlight) return;
      inFlight = true;
      try {
        const res = await fetch('/api/calls/signal', {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (res.ok) {
          const data = await res.json();
          for (const sig of data.signals || []) {
            const handler = signalDispatcherRef.current[sig.event];
            if (typeof handler === 'function') {
              await handler(sig.payload);
            }
          }
        }
      } catch {
        // Ignore transient poll errors
      } finally {
        inFlight = false;
        scheduleNext();
      }
    };

    triggerPollRef.current = () => {
      if (timerId) {
        clearTimeout(timerId);
        timerId = null;
      }
      runPoll();
    };

    runPoll();

    return () => {
      active = false;
      triggerPollRef.current = null;
      if (timerId) clearTimeout(timerId);
    };
  }, [user?._id, connected]);

  return (
    <CallContext.Provider
      value={{
        callState,
        groupCall,
        localStream,
        remoteStream,
        startCall,
        acceptIncomingCall,
        rejectIncomingCall,
        endCall,
        toggleMute,
        toggleCamera,
        switchCamera,
        toggleScreenShare,
        startGroupCall,
        refreshIceConfig: () => {
          iceConfigRef.current.loadedAt = 0;
          return fetchIceConfig();
        },
        joinGroupCall,
        leaveGroupCall,
      }}
    >
      {children}

      {callState.status === 'incoming' && (
        <IncomingCallModal
          callState={callState}
          onAccept={acceptIncomingCall}
          onReject={rejectIncomingCall}
        />
      )}

      {callState.status !== 'idle' &&
        callState.status !== 'incoming' &&
        callState.callType === 'audio' && (
          <ActiveAudioCall
            callState={callState}
            remoteStream={remoteStream}
            audioOutputs={audioOutputs}
            selectedAudioOutput={selectedAudioOutput}
            onSelectAudioOutput={setSelectedAudioOutput}
            onToggleMute={toggleMute}
            onEnd={endCall}
          />
        )}

      {callState.status !== 'idle' &&
        callState.status !== 'incoming' &&
        callState.callType === 'video' && (
          <ActiveVideoCall
            user={user}
            callState={callState}
            localStream={localStream}
            remoteStream={remoteStream}
            canSwitchCamera={videoDevices.length > 1}
            audioOutputs={audioOutputs}
            selectedAudioOutput={selectedAudioOutput}
            onSelectAudioOutput={setSelectedAudioOutput}
            onToggleMute={toggleMute}
            onToggleCamera={toggleCamera}
            onSwitchCamera={switchCamera}
            onToggleScreenShare={toggleScreenShare}
            onEnd={endCall}
          />
        )}

      {groupCall.active && (
        <GroupCallModal
          user={user}
          groupCall={groupCall}
          localStream={localStream}
          remoteStreams={groupRemoteStreams}
          onToggleMute={toggleGroupMute}
          onToggleCamera={toggleGroupCamera}
          onToggleScreenShare={toggleScreenShare}
          onLeave={leaveGroupCall}
        />
      )}
    </CallContext.Provider>
  );
}

export function useCall() {
  const ctx = useContext(CallContext);
  if (!ctx) throw new Error('useCall must be used inside CallProvider');
  return ctx;
}
