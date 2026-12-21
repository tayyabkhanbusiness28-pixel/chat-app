'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Phone, Volume2 } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import CallControls from './CallControls';
import CallTimer from './CallTimer';

export default function ActiveAudioCall({
  callState,
  remoteStream,
  audioOutputs,
  selectedAudioOutput,
  onSelectAudioOutput,
  onToggleMute,
  onEnd,
}) {
  const audioRef = useRef(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const attemptAudioPlay = useCallback(() => {
    const el = audioRef.current;
    if (!el || !el.srcObject) return;
    el.play()
      .then(() => setAutoplayBlocked(false))
      .catch((err) => {
        if (err?.name === 'NotAllowedError') {
          setAutoplayBlocked(true);
        }
      });
  }, []);

  useEffect(() => {
    const el = audioRef.current;
    if (el && remoteStream) {
      if (el.srcObject !== remoteStream) {
        el.srcObject = remoteStream;
      }
      attemptAudioPlay();
    }
    if (!remoteStream) return undefined;
    remoteStream.addEventListener('addtrack', attemptAudioPlay);
    return () => {
      remoteStream.removeEventListener('addtrack', attemptAudioPlay);
    };
  }, [remoteStream, attemptAudioPlay]);

  useEffect(() => {
    const el = audioRef.current;
    if (el && selectedAudioOutput && typeof el.setSinkId === 'function') {
      el.setSinkId(selectedAudioOutput).catch(() => {});
    }
  }, [selectedAudioOutput]);

  if (!callState || callState.callType !== 'audio' || callState.status === 'idle') return null;

  const isConnected = callState.status === 'connected';
  const statusLabel =
    callState.status === 'calling'
      ? 'Calling...'
      : callState.status === 'ringing'
      ? 'Ringing...'
      : callState.status === 'connecting'
      ? 'Connecting...'
      : callState.connectionState === 'reconnecting'
      ? 'Reconnecting...'
      : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <audio ref={audioRef} autoPlay playsInline onLoadedMetadata={attemptAudioPlay} className="hidden" />

      <div className="flex w-full max-w-md flex-col items-center rounded-3xl border border-border-subtle bg-surface-1 p-8 text-center shadow-2xl">
        <div className="flex w-full items-center justify-between">
          <Badge variant={isConnected ? 'ok' : 'default'} className="gap-1">
            <Phone className="h-3 w-3" /> Voice Call
          </Badge>
          {!callState.peerMedia?.audioEnabled && <Badge variant="warn">Peer Muted</Badge>}
        </div>

        <div className="relative mt-8 flex h-36 w-36 items-center justify-center">
          {isConnected && (
            <>
              <span className="absolute inset-0 animate-ping rounded-full bg-accent-primary/15" />
              <span className="absolute inset-3 animate-pulse rounded-full bg-accent-secondary/20" />
            </>
          )}
          <Avatar
            src={callState.peerUser?.avatar}
            name={callState.peerUser?.name}
            size="xl"
            className="relative z-10 h-24 w-24 text-2xl ring-4 ring-surface-2"
          />
        </div>

        <h2 className="mt-5 text-xl font-bold text-ink-primary">
          {callState.peerUser?.name || 'ChatWave User'}
        </h2>

        <div className="mt-1.5">
          <CallTimer seconds={callState.durationSec} statusLabel={statusLabel} className="text-sm" />
        </div>

        {autoplayBlocked && (
          <div className="mt-4">
            <Button size="sm" onClick={attemptAudioPlay}>
              <Volume2 className="h-4 w-4" /> Tap to Enable Call Audio
            </Button>
          </div>
        )}

        {/* Animated Audio Waves */}
        <div className="my-6 flex h-8 items-end justify-center gap-1.5">
          {[14, 24, 30, 20, 28, 16, 22].map((heightPx, idx) => (
            <span
              key={idx}
              style={{
                height: isConnected ? `${heightPx}px` : '6px',
                animationDelay: `${idx * 110}ms`,
              }}
              className={`w-1.5 rounded-full bg-accent-secondary transition-all ${
                isConnected ? 'animate-pulse' : 'opacity-40'
              }`}
            />
          ))}
        </div>

        <CallControls
          isVideo={false}
          audioEnabled={callState.audioEnabled}
          audioOutputs={audioOutputs}
          selectedAudioOutput={selectedAudioOutput}
          onSelectAudioOutput={onSelectAudioOutput}
          onToggleMute={onToggleMute}
          onEnd={onEnd}
        />
      </div>
    </div>
  );
}
