'use client';

import { Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCall } from './CallProvider';

export default function AudioCallButton({ conversation, disabled = false, className }) {
  const { startCall, startGroupCall, callState } = useCall();

  function handleClick() {
    if (!conversation?._id) return;
    if (conversation.isGroup) startGroupCall(conversation, 'audio');
    else startCall(conversation, 'audio');
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      title={conversation?.isGroup ? 'Start Group Audio Call' : 'Start Audio Call'}
      disabled={disabled || !conversation || callState.status !== 'idle'}
      onClick={handleClick}
      className={className}
    >
      <Phone className="h-4 w-4 text-status-ok" />
    </Button>
  );
}
