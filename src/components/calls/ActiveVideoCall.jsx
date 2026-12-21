'use client';

import { useEffect, useRef, useState } from 'react';
import { MonitorUp, Video } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import CallControls from './CallControls';
import CallTimer from './CallTimer';
import LocalVideo from './LocalVideo';
import RemoteVideo from './RemoteVideo';

export default function ActiveVideoCall({
  user,
  callState,
  localStream,
  remoteStream,
  canSwitchCamera,
  audioOutputs,
  selectedAudioOutput,
  onSelectAudioOutput,
  onToggleMute,
  onToggleCamera,
  onSwitchCamera,
  onToggleScreenShare,
  onEnd,
}) {
  const containerRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const canPiP =
    typeof document !== 'undefined' && Boolean(document.pictureInPictureEnabled);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const el = remoteVideoRef.current;
    if (el && selectedAudioOutput && typeof el.setSinkId === 'function') {
      el.setSinkId(selectedAudioOutput).catch(() => {});
    }
  }, [selectedAudioOutput]);

  if (!callState || callState.callType !== 'video' || callState.status === 'idle') return null;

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

  async function handleFullscreen() {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  }

  async function handlePiP() {
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (remoteVideoRef.current && remoteVideoRef.current.readyState >= 1) {
        await remoteVideoRef.current.requestPictureInPicture();
      }
    } catch {
      // Ignore PiP error if remote stream not ready
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-2 sm:p-6 backdrop-blur-md">
      <div
        ref={containerRef}
        className="relative flex h-full max-h-[760px] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-border-subtle bg-surface-1 shadow-2xl"
      >
        {/* Header Bar */}
        <div className="z-20 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface-1/90 px-5 py-3 backdrop-blur-xs">
          <div className="flex items-center gap-3">
            <Avatar src={callState.peerUser?.avatar} name={callState.peerUser?.name} size="sm" />
            <div>
              <p className="text-sm font-bold text-ink-primary">
                {callState.peerUser?.name || 'Video Call'}
              </p>
              <CallTimer seconds={callState.durationSec} statusLabel={statusLabel} />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {callState.screenSharing && (
              <Badge variant="default" className="gap-1">
                <MonitorUp className="h-3 w-3" /> Screen Sharing Active
              </Badge>
            )}
            <Badge variant={isConnected ? 'ok' : 'default'} className="gap-1">
              <Video className="h-3 w-3" /> {isConnected ? 'Connected' : 'Setting up'}
            </Badge>
          </div>
        </div>

        {/* Main Video Stage */}
        <div className="relative flex-1 overflow-hidden bg-surface-0">
          <RemoteVideo
            ref={remoteVideoRef}
            stream={remoteStream}
            peerUser={callState.peerUser}
            status={callState.status}
            peerMedia={callState.peerMedia}
          />

          <div className="absolute bottom-4 right-4 z-20">
            <LocalVideo
              stream={localStream}
              user={user}
              videoEnabled={callState.videoEnabled}
              screenSharing={callState.screenSharing}
            />
          </div>
        </div>

        {/* Controls Dock */}
        <div className="z-20 border-t border-border-subtle bg-surface-1 px-4 py-3.5 sm:px-6">
          <CallControls
            isVideo
            audioEnabled={callState.audioEnabled}
            videoEnabled={callState.videoEnabled}
            screenSharing={callState.screenSharing}
            isFullscreen={isFullscreen}
            canSwitchCamera={canSwitchCamera}
            canPiP={canPiP}
            audioOutputs={audioOutputs}
            selectedAudioOutput={selectedAudioOutput}
            onSelectAudioOutput={onSelectAudioOutput}
            onToggleMute={onToggleMute}
            onToggleCamera={onToggleCamera}
            onSwitchCamera={onSwitchCamera}
            onToggleScreenShare={onToggleScreenShare}
            onToggleFullscreen={handleFullscreen}
            onTogglePiP={handlePiP}
            onEnd={onEnd}
          />
        </div>
      </div>
    </div>
  );
}
