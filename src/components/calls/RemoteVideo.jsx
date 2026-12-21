'use client';

import { forwardRef, useCallback, useEffect, useState } from 'react';
import { MicOff, Volume2, VideoOff } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const RemoteVideo = forwardRef(function RemoteVideo(
  { stream, peerUser, status = 'connected', peerMedia = {} },
  ref
) {
  const [hasLiveVideoTrack, setHasLiveVideoTrack] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const attemptPlay = useCallback(() => {
    const el = ref && typeof ref !== 'function' ? ref.current : null;
    if (!el || !el.srcObject) return;
    el.play()
      .then(() => setAutoplayBlocked(false))
      .catch((err) => {
        if (err?.name === 'NotAllowedError') {
          setAutoplayBlocked(true);
        }
      });
  }, [ref]);

  useEffect(() => {
    const syncTrackState = () => {
      const live = Boolean(
        stream && stream.getVideoTracks().some((t) => t.readyState === 'live')
      );
      setHasLiveVideoTrack(live);
    };

    syncTrackState();

    const el = ref && typeof ref !== 'function' ? ref.current : null;
    if (el && stream) {
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      attemptPlay();
    }

    if (!stream) return undefined;
    stream.addEventListener('addtrack', syncTrackState);
    stream.addEventListener('removetrack', syncTrackState);
    return () => {
      stream.removeEventListener('addtrack', syncTrackState);
      stream.removeEventListener('removetrack', syncTrackState);
    };
  }, [ref, stream, attemptPlay]);

  const showAvatar = !hasLiveVideoTrack || peerMedia.videoEnabled === false;

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-surface-0">
      <video
        ref={ref}
        autoPlay
        playsInline
        onLoadedMetadata={attemptPlay}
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

      {autoplayBlocked && (
        <div className="absolute inset-x-0 top-16 z-30 flex justify-center">
          <Button size="sm" onClick={attemptPlay} className="shadow-lg">
            <Volume2 className="h-4 w-4" /> Tap to Enable Audio &amp; Video
          </Button>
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
