'use client';

import {
  Maximize2,
  Minimize2,
  Mic,
  MicOff,
  PhoneOff,
  PictureInPicture2,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import ScreenShareButton from './ScreenShareButton';

export default function CallControls({
  isVideo = false,
  audioEnabled = true,
  videoEnabled = true,
  screenSharing = false,
  isFullscreen = false,
  canSwitchCamera = false,
  canPiP = false,
  audioOutputs = [],
  selectedAudioOutput = '',
  onToggleMute,
  onToggleCamera,
  onSwitchCamera,
  onToggleScreenShare,
  onToggleFullscreen,
  onTogglePiP,
  onSelectAudioOutput,
  onEnd,
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <Button
        variant={audioEnabled ? 'secondary' : 'destructive'}
        size="lg"
        onClick={onToggleMute}
        title={audioEnabled ? 'Mute Microphone' : 'Unmute Microphone'}
        className="h-12 w-12 rounded-full p-0 transition-transform hover:scale-105"
      >
        {audioEnabled ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
      </Button>

      {isVideo && (
        <>
          <Button
            variant={videoEnabled ? 'secondary' : 'destructive'}
            size="lg"
            onClick={onToggleCamera}
            title={videoEnabled ? 'Turn Camera Off' : 'Turn Camera On'}
            className="h-12 w-12 rounded-full p-0 transition-transform hover:scale-105"
          >
            {videoEnabled ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
          </Button>

          {canSwitchCamera && (
            <Button
              variant="secondary"
              size="lg"
              onClick={onSwitchCamera}
              title="Switch Camera"
              className="h-12 w-12 rounded-full p-0 transition-transform hover:scale-105"
            >
              <SwitchCamera className="h-5 w-5" />
            </Button>
          )}

          <ScreenShareButton active={screenSharing} onToggle={onToggleScreenShare} />

          {canPiP && (
            <Button
              variant="secondary"
              size="lg"
              onClick={onTogglePiP}
              title="Picture-in-Picture"
              className="h-12 w-12 rounded-full p-0 transition-transform hover:scale-105"
            >
              <PictureInPicture2 className="h-5 w-5" />
            </Button>
          )}

          {onToggleFullscreen && (
            <Button
              variant="secondary"
              size="lg"
              onClick={onToggleFullscreen}
              title={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
              className="h-12 w-12 rounded-full p-0 transition-transform hover:scale-105"
            >
              {isFullscreen ? (
                <Minimize2 className="h-5 w-5" />
              ) : (
                <Maximize2 className="h-5 w-5" />
              )}
            </Button>
          )}
        </>
      )}

      {audioOutputs.length > 0 && onSelectAudioOutput && (
        <div className="flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-2 px-3 py-2">
          <Volume2 className="h-4 w-4 text-accent-secondary" />
          <select
            aria-label="Speaker Output"
            value={selectedAudioOutput}
            onChange={(e) => onSelectAudioOutput(e.target.value)}
            className="max-w-[130px] bg-transparent text-xs text-ink-primary focus:outline-none cursor-pointer"
          >
            {audioOutputs.map((dev, idx) => (
              <option key={dev.deviceId || idx} value={dev.deviceId} className="bg-surface-1">
                {dev.label || `Speaker ${idx + 1}`}
              </option>
            ))}
          </select>
        </div>
      )}

      <Button
        variant="destructive"
        size="lg"
        onClick={onEnd}
        title="End Call"
        className="h-12 rounded-full px-6 shadow-md transition-transform hover:scale-105"
      >
        <PhoneOff className="h-5 w-5" />
        <span>End Call</span>
      </Button>
    </div>
  );
}
