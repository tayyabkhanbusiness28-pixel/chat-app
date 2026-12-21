'use client';

import { useEffect, useRef } from 'react';
import { Mic, MicOff, MonitorUp, PhoneOff, Users, Video, VideoOff } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import CallTimer from './CallTimer';

function ParticipantTile({ participant, stream, isSelf = false }) {
  const videoRef = useRef(null);
  const displayUser = participant.user || participant;
  useEffect(() => {
    const el = videoRef.current;
    if (el && stream) {
      if (el.srcObject !== stream) el.srcObject = stream;
      el.play().catch(() => {});
    }
  }, [stream]);

  const showVideo =
    stream &&
    stream.getVideoTracks().some((t) => t.readyState === 'live') &&
    (participant.videoEnabled || participant.screenSharing);

  return (
    <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-2xl border border-border-subtle bg-surface-2">
      <video
        ref={videoRef}
        autoPlay
        muted={isSelf}
        playsInline
        className={`h-full w-full object-cover ${isSelf && !participant.screenSharing ? '-scale-x-100' : ''} ${
          showVideo ? 'opacity-100' : 'opacity-0'
        }`}
      />
      {!showVideo && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
          <Avatar src={displayUser?.avatar} name={displayUser?.name} size="lg" />
          <span className="text-xs font-medium text-ink-muted">
            {participant.videoEnabled ? 'Audio / connecting...' : 'Camera off'}
          </span>
        </div>
      )}

      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2">
        <span className="truncate rounded-lg bg-black/60 px-2 py-0.5 text-xs font-medium text-white">
          {displayUser?.name || 'Member'} {isSelf ? '(You)' : ''}
        </span>
        <div className="flex items-center gap-1">
          {participant.screenSharing && (
            <span className="rounded-md bg-accent-primary p-1 text-white">
              <MonitorUp className="h-3 w-3" />
            </span>
          )}
          <span
            className={`rounded-md p-1 text-white ${
              participant.audioEnabled ? 'bg-black/60' : 'bg-status-err'
            }`}
          >
            {participant.audioEnabled ? <Mic className="h-3 w-3" /> : <MicOff className="h-3 w-3" />}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function GroupCallModal({
  user,
  groupCall,
  localStream,
  remoteStreams,
  onToggleMute,
  onToggleCamera,
  onToggleScreenShare,
  onLeave,
}) {
  if (!groupCall || !groupCall.active) return null;

  const participants = groupCall.participants || [];
  const gridCols =
    participants.length <= 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-6 backdrop-blur-md">
      <div className="flex h-full max-h-[780px] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-border-subtle bg-surface-1 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-primary/15 text-accent-primary">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-ink-primary">{groupCall.title || 'Group Call'}</p>
              <CallTimer seconds={groupCall.durationSec} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary">
              {groupCall.topology?.mode === 'sfu' ? 'SFU Mode' : 'SFU-Ready Mesh'}
            </Badge>
            <Badge variant="ok">{participants.length} in call</Badge>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-surface-0 p-4">
          <div className={`grid gap-3 ${gridCols}`}>
            {participants.map((p) => {
              const isSelf = String(p.userId) === String(user?._id);
              const stream = isSelf ? localStream : remoteStreams?.[p.userId];
              return (
                <ParticipantTile key={p.userId} participant={p} stream={stream} isSelf={isSelf} />
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 border-t border-border-subtle bg-surface-1 px-6 py-4">
          <Button
            variant={groupCall.audioEnabled ? 'secondary' : 'destructive'}
            size="lg"
            onClick={onToggleMute}
            className="h-12 w-12 rounded-full p-0"
          >
            {groupCall.audioEnabled ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
          </Button>
          <Button
            variant={groupCall.videoEnabled ? 'secondary' : 'destructive'}
            size="lg"
            onClick={onToggleCamera}
            className="h-12 w-12 rounded-full p-0"
          >
            {groupCall.videoEnabled ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
          </Button>
          <Button
            variant={groupCall.screenSharing ? 'default' : 'secondary'}
            size="lg"
            onClick={onToggleScreenShare}
            className="h-12 w-12 rounded-full p-0"
            title="Share Screen"
          >
            <MonitorUp className="h-5 w-5" />
          </Button>
          <Button
            variant="destructive"
            size="lg"
            onClick={onLeave}
            className="h-12 rounded-full px-6"
          >
            <PhoneOff className="h-5 w-5" /> Leave Call
          </Button>
        </div>
      </div>
    </div>
  );
}
