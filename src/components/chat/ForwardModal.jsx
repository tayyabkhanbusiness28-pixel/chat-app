'use client';

import { useState } from 'react';
import { Forward, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog } from '@/components/ui/dialog';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';

export default function ForwardModal({
  open,
  onOpenChange,
  message,
  conversations,
  currentUserId,
}) {
  const [sendingTo, setSendingTo] = useState(null);

  function getTitle(conv) {
    if (conv.isGroup) return conv.group?.name || 'Group Chat';
    const other = (conv.participants || []).find((p) => String(p._id) !== String(currentUserId));
    return other?.name || 'Direct Message';
  }

  function getAvatar(conv) {
    if (conv.isGroup) return conv.group?.avatar;
    const other = (conv.participants || []).find((p) => String(p._id) !== String(currentUserId));
    return other?.avatar;
  }

  async function forwardTo(targetConversationId) {
    if (!message?._id) return;
    setSendingTo(targetConversationId);
    try {
      const res = await fetch(`/api/messages/${message._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'forward', targetConversationId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Forward failed');
        return;
      }
      toast.success('Message forwarded');
      onOpenChange(false);
    } finally {
      setSendingTo(null);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Forward Message"
      description="Choose a conversation to forward this message to."
    >
      <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
        {(conversations || []).map((conv) => (
          <div
            key={conv._id}
            className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-2 px-3 py-2"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar src={getAvatar(conv)} name={getTitle(conv)} size="sm" />
              <span className="truncate text-sm font-medium">{getTitle(conv)}</span>
            </div>
            <Button
              size="sm"
              disabled={sendingTo === conv._id}
              onClick={() => forwardTo(conv._id)}
            >
              {sendingTo === conv._id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Forward className="h-3.5 w-3.5" />
              )}
              Send
            </Button>
          </div>
        ))}
      </div>
    </Dialog>
  );
}
