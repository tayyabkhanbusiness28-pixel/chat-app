'use client';

import SimplePeer from 'simple-peer';

/**
 * Creates a configured SimplePeer WebRTC instance backed by ChatWave's STUN/TURN ICE config.
 * Complements native RTCPeerConnection signaling when peer-stream orchestration is needed.
 */
export function createSimplePeerConnection({
  initiator = false,
  stream = null,
  iceServers = [{ urls: 'stun:stun.l.google.com:19302' }],
  onSignal,
  onStream,
  onClose,
  onError,
}) {
  const peer = new SimplePeer({
    initiator,
    trickle: true,
    stream: stream || undefined,
    config: { iceServers },
  });

  if (onSignal) peer.on('signal', onSignal);
  if (onStream) peer.on('stream', onStream);
  if (onClose) peer.on('close', onClose);
  if (onError) peer.on('error', onError);

  return peer;
}
