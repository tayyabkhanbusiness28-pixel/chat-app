'use client';

import { Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCall } from './CallProvider';

export default function VideoCallButton({ conversation, disabled = false, className }) {
  const { startCall, startGroupCall, callState } = useCall();

  function handleClick() {
    if (!conversation?._id) return;
    if (conversation.isGroup) startGroupCall(conversation, 'video');
    else startCall(conversation, 'video');
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      title={conversation?.isGroup ? 'Start Group Video Call' : 'Start Video Call'}
      disabled={disabled || !conversation || callState.status !== 'idle'}
      onClick={handleClick}
      className={className}
    >
      <Video className="h-4 w-4 text-accent-primary" />
    </Button>
  );
}
