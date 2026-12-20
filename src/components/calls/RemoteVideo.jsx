'use client';

import { forwardRef, useEffect } from 'react';
import { MicOff, VideoOff } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';

const RemoteVideo = forwardRef(function RemoteVideo(
  { stream, peerUser, status = 'connected', peerMedia = {} },
  ref
) {
  useEffect(() => {
    if (ref && typeof ref !== 'function' && ref.current && stream) {
      ref.current.srcObject = stream;
    }
  }, [ref, stream]);

  const hasLiveVideoTrack = Boolean(
    stream && stream.getVideoTracks().some((t) => t.readyState === 'live')
  );
  const showAvatar = !hasLiveVideoTrack || peerMedia.videoEnabled === false;

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-surface-0">
      <video
        ref={ref}
        autoPlay
        playsInline
        className={`h-full w-full object-cover ${showAvatar ? 'opacity-0' : 'opacity-100'}`}
      />

      {showAvatar && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-surface-0/95 p-6 text-center">
          <Avatar src={peerUser?.avatar} name={peerUser?.name} size="xl" className="h-24 w-24 text-2xl" />
          <div>
            <p className="text-lg font-bold text-ink-primary">{peerUser?.name || 'Participant'}</p>
            <p className="mt-0.5 text-xs text-ink-muted">
              {status === 'calling'
                ? 'Calling...'
                : status === 'ringing'
                ? 'Ringing...'
                : peerMedia.videoEnabled === false
                ? 'Camera turned off'
                : 'Connecting video stream...'}
            </p>
          </div>
        </div>
      )}

      <div className="absolute left-4 top-4 flex items-center gap-2">
        {peerMedia.audioEnabled === false && (
          <Badge variant="warn" className="gap-1">
            <MicOff className="h-3 w-3" /> Muted
          </Badge>
        )}
        {peerMedia.videoEnabled === false && status === 'connected' && (
          <Badge variant="secondary" className="gap-1">
            <VideoOff className="h-3 w-3" /> Video Off
          </Badge>
        )}
      </div>
    </div>
  );
});

export default RemoteVideo;
