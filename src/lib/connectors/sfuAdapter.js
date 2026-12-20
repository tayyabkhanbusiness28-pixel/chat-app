/**
 * SFU-compatible Group Call Adapter (LiveKit / mediasoup ready).
 * When SFU_URL is configured, routes multi-user rooms through the external SFU;
 * otherwise falls back gracefully to Socket.IO-coordinated multi-peer signaling
 * for small groups without blocking local development.
 */
export function resolveGroupCallTopology({ conversationId, callId, participantCount = 0 }) {
  const sfuUrl = process.env.SFU_URL || '';
  const provider = process.env.SFU_PROVIDER || 'webrtc-sfu-adapter';
  const roomId = `sfu-room-${conversationId}-${callId}`;

  if (sfuUrl) {
    return {
      ok: true,
      connectorId: 'sfu-group-call',
      usedFallback: false,
      mode: 'sfu',
      provider,
      sfuUrl,
      roomId,
      maxRecommendedMesh: 6,
    };
  }

  return {
    ok: true,
    connectorId: 'webrtc-small-group-fallback',
    usedFallback: true,
    mode: 'p2p-mesh-fallback',
    provider: 'socket-io-coordinated-mesh',
    sfuUrl: null,
    roomId,
    participantCount,
    note: 'Set SFU_URL (LiveKit/mediasoup) for large multi-user group rooms.',
  };
}
