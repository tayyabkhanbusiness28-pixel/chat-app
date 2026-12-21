'use client';

import { useEffect, useRef } from 'react';
import { MonitorUp } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';

export default function LocalVideo({
  stream,
  user,
  videoEnabled = true,
  screenSharing = false,
}) {
  const videoRef = useRef(null);

  useEffect(() => {
    const el = videoRef.current;
    if (el && stream) {
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      el.play().catch(() => {});
    }
  }, [stream]);

  return (
    <div className="relative h-32 w-24 overflow-hidden rounded-2xl border-2 border-border-subtle bg-surface-2 shadow-xl sm:h-40 sm:w-56">
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        onLoadedMetadata={() => videoRef.current?.play().catch(() => {})}
        className={`h-full w-full object-cover ${screenSharing ? '' : '-scale-x-100'} ${
          videoEnabled || screenSharing ? 'opacity-100' : 'opacity-0'
        }`}
      />
      {!videoEnabled && !screenSharing && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-surface-2">
          <Avatar src={user?.avatar} name={user?.name} size="md" />
          <span className="text-[10px] text-ink-muted">Camera Off</span>
        </div>
      )}
      {screenSharing && (
        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-accent-primary px-2 py-0.5 text-[10px] font-medium text-white shadow">
          <MonitorUp className="h-2.5 w-2.5" /> Sharing
        </span>
      )}
      <span className="absolute bottom-1.5 left-2 rounded bg-black/50 px-1.5 py-0.5 text-[10px] text-white">
        You
      </span>
    </div>
  );
}
