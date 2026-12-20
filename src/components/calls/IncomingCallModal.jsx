'use client';

import { Phone, PhoneOff, Video } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function IncomingCallModal({ callState, onAccept, onReject }) {
  if (!callState || callState.status !== 'incoming') return null;

  const isVideo = callState.callType === 'video';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-3xl border border-border-subtle bg-surface-1 p-6 text-center shadow-2xl">
        <Badge variant="default" className="mb-4 gap-1.5">
          {isVideo ? <Video className="h-3 w-3" /> : <Phone className="h-3 w-3" />}
          {isVideo ? 'Incoming Video Call' : 'Incoming Audio Call'}
        </Badge>

        <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-accent-primary/25" />
          <span className="absolute inset-2 animate-pulse rounded-full bg-accent-secondary/20" />
          <Avatar
            src={callState.peerUser?.avatar}
            name={callState.peerUser?.name}
            size="xl"
            className="relative z-10 h-20 w-20 text-xl ring-4 ring-surface-1"
          />
        </div>

        <h2 className="mt-4 text-lg font-bold text-ink-primary">
          {callState.peerUser?.name || 'ChatWave User'}
        </h2>
        <p className="mt-1 text-xs text-ink-muted">
          {isVideo ? 'Inviting you to a live video call' : 'Inviting you to an audio call'}
        </p>

        <div className="mt-6 flex items-center justify-center gap-4">
          <Button
            variant="destructive"
            size="lg"
            onClick={onReject}
            className="rounded-full px-5 shadow-md transition-transform hover:scale-105"
          >
            <PhoneOff className="h-4 w-4" />
            <span>Reject</span>
          </Button>
          <Button
            size="lg"
            onClick={onAccept}
            className="rounded-full bg-status-ok px-5 text-white shadow-md hover:opacity-90 transition-transform hover:scale-105"
          >
            {isVideo ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
            <span>Accept</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
