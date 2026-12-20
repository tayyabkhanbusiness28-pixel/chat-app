'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCheck,
  Download,
  FileText,
  Forward,
  Info,
  Loader2,
  MessageSquareCode,
  Mic,
  MoreHorizontal,
  MoreVertical,
  Paperclip,
  Pencil,
  Phone,
  Reply,
  Search,
  Send,
  Smile,
  Square,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { useVoiceRecorder } from '@/hooks/useVoiceRecorder';
import { cn, formatLastSeen, formatMessageTime } from '@/lib/utils';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DropdownItem, DropdownMenu } from '@/components/ui/dropdown-menu';
import AudioCallButton from '@/components/calls/AudioCallButton';
import VideoCallButton from '@/components/calls/VideoCallButton';

const EmojiPickerPopover = dynamic(() => import('./EmojiPickerPopover'), { ssr: false });

export default function ChatArea({
  conversation,
  messages,
  loadingMsgs,
  typingMap,
  onSendMessage,
  onBackMobile,
  onToggleRightSidebar,
  onForwardMessage,
  onMessageMutated,
  highlightQuery,
}) {
  const { user } = useAuth();
  const { socket, connected } = useSocket();
  const {
    recording,
    duration,
    error: micError,
    startRecording,
    stopRecording,
    cancelRecording,
  } = useVoiceRecorder();

  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState('');

  const bottomRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);

  useEffect(() => {
    if (micError) toast.error(micError);
  }, [micError]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, conversation?._id]);

  useEffect(() => {
    setReplyTo(null);
    setEditingMsg(null);
    setText('');
    setShowEmoji(false);
  }, [conversation?._id]);

  if (!conversation) {
    return (
      <main className="hidden flex-1 flex-col items-center justify-center rounded-3xl border border-border-subtle/60 bg-surface-1 p-8 text-center shadow-sm md:flex">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-accent-primary/10 text-accent-primary">
          <MessageSquareCode className="h-8 w-8" />
        </div>
        <h2 className="mt-4 text-xl font-bold tracking-tight">Welcome to ChatWave</h2>
        <p className="mt-1.5 max-w-md text-sm text-ink-muted">
          Select a conversation on the left or click &ldquo;New&rdquo; to start a real-time private
          chat or group workspace.
        </p>
      </main>
    );
  }

  const isGroup = conversation.isGroup;
  const otherUser = !isGroup
    ? (conversation.participants || []).find((p) => String(p._id) !== String(user?._id))
    : null;
  const title = isGroup ? conversation.group?.name || 'Group Chat' : otherUser?.name || 'Chat';
  const avatar = isGroup ? conversation.group?.avatar : otherUser?.avatar;
  const typingNames = Object.values(typingMap || {});
  const statusLine =
    typingNames.length > 0
      ? `${typingNames.join(', ')} typing...`
      : isGroup
      ? `${conversation.group?.members?.length || 0} members`
      : otherUser?.isOnline
      ? 'Online'
      : formatLastSeen(otherUser?.lastSeen);

  function emitTyping(isTyping) {
    if (!socket || !connected || !conversation?._id) return;
    socket.emit(isTyping ? 'typing:start' : 'typing:stop', { conversationId: conversation._id });
  }

  function handleTextChange(val) {
    setText(val);
    emitTyping(true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => emitTyping(false), 1800);
  }

  async function handleSend(e) {
    e?.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setSending(true);
    emitTyping(false);
    try {
      if (editingMsg) {
        const res = await fetch(`/api/messages/${editingMsg._id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'edit', content: trimmed }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error || 'Could not edit message');
          return;
        }
        onMessageMutated?.(data.message);
        setEditingMsg(null);
        setText('');
        return;
      }

      await onSendMessage({
        conversationId: conversation._id,
        type: 'text',
        content: trimmed,
        replyTo: replyTo?._id || null,
      });
      setText('');
      setReplyTo(null);
    } catch (err) {
      toast.error(err?.message || 'Failed to send');
    } finally {
      setSending(false);
    }
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/upload', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Upload failed');
        return;
      }
      const f = data.file;
      await onSendMessage({
        conversationId: conversation._id,
        type: f.kind,
        content: text.trim() || '',
        attachments: [f],
        replyTo: replyTo?._id || null,
      });
      setText('');
      setReplyTo(null);
    } catch (err) {
      toast.error(err?.message || 'Attachment send failed');
    } finally {
      setUploading(false);
    }
  }

  async function handleStopAndSendVoice() {
    const recorded = await stopRecording();
    if (!recorded?.file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', recorded.file);
      const res = await fetch('/api/upload', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Voice upload failed');
        return;
      }
      await onSendMessage({
        conversationId: conversation._id,
        type: 'voice',
        content: `Voice message (${recorded.duration}s)`,
        attachments: [{ ...data.file, duration: recorded.duration }],
        replyTo: replyTo?._id || null,
      });
      setReplyTo(null);
    } finally {
      setUploading(false);
    }
  }

  async function mutateMessage(messageId, payload) {
    const res = await fetch(`/api/messages/${messageId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || 'Action failed');
      return;
    }
    if (data.deletedId) {
      onMessageMutated?.({ _id: data.deletedId, _removeLocal: true });
    } else if (data.message) {
      onMessageMutated?.(data.message);
    }
  }

  const activeFilter = (localSearch || highlightQuery || '').trim().toLowerCase();
  const visibleMessages = activeFilter
    ? messages.filter((m) => (m.content || '').toLowerCase().includes(activeFilter))
    : messages;

  return (
    <main className="flex h-full flex-1 flex-col overflow-hidden rounded-3xl border border-border-subtle/60 bg-surface-1 shadow-sm min-w-0">
      {/* Conversation Header */}
      <header className="flex items-center justify-between gap-3 border-b border-border-subtle/70 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3.5 min-w-0">
          <Button variant="ghost" size="icon" className="md:hidden" onClick={onBackMobile}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <Avatar
            src={avatar}
            name={title}
            online={Boolean(otherUser?.isOnline)}
            showStatus={!isGroup}
            size="md"
          />
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-ink-primary">{title}</h2>
            <p
              className={cn(
                'truncate text-xs',
                typingNames.length > 0 ? 'font-medium text-accent-secondary' : 'text-ink-muted'
              )}
            >
              {statusLine}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {searchOpen && (
            <Input
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filter messages..."
              className="h-8 w-36 text-xs sm:w-48"
            />
          )}
          <AudioCallButton conversation={conversation} />
          <VideoCallButton conversation={conversation} />
          <DropdownMenu
            trigger={
              <Button variant="ghost" size="icon" title="More options">
                <MoreVertical className="h-4 w-4 text-accent-primary" />
              </Button>
            }
          >
            <DropdownItem
              onClick={() => {
                setSearchOpen((s) => !s);
                if (searchOpen) setLocalSearch('');
              }}
            >
              <Search className="h-3.5 w-3.5" /> {searchOpen ? 'Close Search' : 'Search Messages'}
            </DropdownItem>
            <DropdownItem onClick={onToggleRightSidebar}>
              <Info className="h-3.5 w-3.5" /> Conversation Info &amp; Media
            </DropdownItem>
          </DropdownMenu>
        </div>
      </header>

      {/* Message List */}
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-3 sm:px-6">
        {loadingMsgs && (
          <div className="flex items-center justify-center py-8 text-xs text-ink-muted">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading messages...
          </div>
        )}

        {!loadingMsgs && visibleMessages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center py-12 text-center">
            <p className="rounded-full border border-border-subtle bg-surface-1 px-4 py-1.5 text-xs text-ink-muted">
              {activeFilter ? 'No messages match your search.' : 'Say hello to start the conversation!'}
            </p>
          </div>
        )}

        {visibleMessages.map((msg) => {
          if (msg.type === 'system' || msg.type === 'call') {
            const isVideoCall = msg.type === 'call' && /video/i.test(msg.content || '');
            return (
              <div key={msg._id} className="flex justify-center">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-1 px-3 py-1 text-[11px] text-ink-muted shadow-2xs">
                  {msg.type === 'call' &&
                    (isVideoCall ? (
                      <Video className="h-3 w-3 text-accent-primary" />
                    ) : (
                      <Phone className="h-3 w-3 text-status-ok" />
                    ))}
                  <span>{msg.content}</span>
                  {msg.type === 'call' && (
                    <span className="opacity-70">· {formatMessageTime(msg.createdAt)}</span>
                  )}
                </span>
              </div>
            );
          }

          const senderId = String(msg.sender?._id || msg.sender);
          const isMine = senderId === String(user?._id);
          const othersCount = (conversation.participants || []).length - 1;
          const readCount = (msg.readBy || []).filter((id) => String(id) !== senderId).length;
          const deliveredCount = (msg.deliveredTo || []).filter((id) => String(id) !== senderId).length;
          const isRead = othersCount > 0 && readCount >= 1;
          const isDelivered = deliveredCount >= 1;

          // Group reactions by emoji
          const reactionGroups = (msg.reactions || []).reduce((acc, r) => {
            acc[r.emoji] = (acc[r.emoji] || 0) + 1;
            return acc;
          }, {});

          return (
            <div
              key={msg._id}
              className={cn('group flex flex-col', isMine ? 'items-end' : 'items-start')}
            >
              <div className={cn('flex items-end gap-2 max-w-[84%] sm:max-w-[68%]')}>
                {!isMine && isGroup && (
                  <Avatar src={msg.sender?.avatar} name={msg.sender?.name} size="sm" />
                )}

                <div
                  className={cn(
                    'relative rounded-2xl px-4 py-2.5 shadow-2xs',
                    isMine
                      ? 'bg-accent-primary text-white'
                      : 'bg-surface-2 text-ink-primary'
                  )}
                >
                {/* Hover Actions */}
                {!msg.deletedForEveryone && (
                  <div
                    className={cn(
                      'absolute -top-3 hidden items-center gap-0.5 rounded-xl border border-border-subtle bg-surface-1 px-1 py-0.5 text-ink-primary shadow-md group-hover:flex',
                      isMine ? 'right-2' : 'left-2'
                    )}
                  >
                    {['👍', '❤️', '😂'].map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => mutateMessage(msg._id, { action: 'react', emoji: em })}
                        className="rounded p-1 text-xs hover:bg-surface-2 cursor-pointer"
                      >
                        {em}
                      </button>
                    ))}
                    <button
                      type="button"
                      title="Reply"
                      onClick={() => {
                        setReplyTo(msg);
                        setEditingMsg(null);
                      }}
                      className="rounded p-1 hover:bg-surface-2 cursor-pointer"
                    >
                      <Reply className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Forward"
                      onClick={() => onForwardMessage?.(msg)}
                      className="rounded p-1 hover:bg-surface-2 cursor-pointer"
                    >
                      <Forward className="h-3.5 w-3.5" />
                    </button>
                    <DropdownMenu
                      align={isMine ? 'right' : 'left'}
                      trigger={
                        <button
                          type="button"
                          className="rounded p-1 hover:bg-surface-2 cursor-pointer"
                        >
                          <MoreHorizontal className="h-3.5 w-3.5" />
                        </button>
                      }
                    >
                      {isMine && msg.type === 'text' && (
                        <DropdownItem
                          onClick={() => {
                            setEditingMsg(msg);
                            setReplyTo(null);
                            setText(msg.content);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" /> Edit Message
                        </DropdownItem>
                      )}
                      <DropdownItem
                        onClick={() => mutateMessage(msg._id, { action: 'deleteForMe' })}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete for Me
                      </DropdownItem>
                      {isMine && (
                        <DropdownItem
                          destructive
                          onClick={() => mutateMessage(msg._id, { action: 'deleteForEveryone' })}
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete for Everyone
                        </DropdownItem>
                      )}
                    </DropdownMenu>
                  </div>
                )}

                {!isMine && isGroup && (
                  <p className="mb-1 text-[11px] font-semibold text-accent-secondary">
                    {msg.sender?.name}
                  </p>
                )}

                {msg.forwardedFrom && (
                  <p
                    className={cn(
                      'mb-1 flex items-center gap-1 text-[10px] italic',
                      isMine ? 'text-white/80' : 'text-ink-muted'
                    )}
                  >
                    <Forward className="h-3 w-3" /> Forwarded from {msg.forwardedFrom.name}
                  </p>
                )}

                {msg.replyTo && (
                  <div
                    className={cn(
                      'mb-2 rounded-lg border-l-2 px-2.5 py-1 text-xs',
                      isMine
                        ? 'border-white/60 bg-black/15 text-white/90'
                        : 'border-accent-primary bg-surface-2 text-ink-muted'
                    )}
                  >
                    <p className="font-semibold text-[10px]">{msg.replyTo.sender?.name || 'User'}</p>
                    <p className="truncate">
                      {msg.replyTo.deletedForEveryone
                        ? 'Deleted message'
                        : msg.replyTo.content || `[${msg.replyTo.type}]`}
                    </p>
                  </div>
                )}

                {/* Attachments */}
                {!msg.deletedForEveryone &&
                  (msg.attachments || []).map((att, idx) => (
                    <div key={`${att.url}-${idx}`} className="mb-1.5">
                      {att.kind === 'image' && (
                        <a href={att.url} target="_blank" rel="noopener noreferrer">
                          <img
                            src={att.url}
                            alt={att.name}
                            className="max-h-64 rounded-xl object-cover"
                          />
                        </a>
                      )}
                      {att.kind === 'video' && (
                        <video src={att.url} controls className="max-h-64 rounded-xl" />
                      )}
                      {att.kind === 'voice' && (
                        <audio src={att.url} controls className="h-9 max-w-[240px]" />
                      )}
                      {att.kind === 'document' && (
                        <a
                          href={att.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={cn(
                            'flex items-center gap-2 rounded-xl px-3 py-2 text-xs',
                            isMine ? 'bg-black/20 text-white' : 'bg-surface-2 text-ink-primary'
                          )}
                        >
                          <FileText className="h-4 w-4 shrink-0" />
                          <span className="truncate max-w-[160px]">{att.name}</span>
                          <Download className="h-3.5 w-3.5 shrink-0" />
                        </a>
                      )}
                    </div>
                  ))}

                {/* Text */}
                {msg.content && (
                  <p
                    className={cn(
                      'whitespace-pre-wrap break-words text-sm leading-relaxed',
                      msg.deletedForEveryone && 'italic opacity-75'
                    )}
                  >
                    {msg.content}
                  </p>
                )}

                {/* Reactions */}
                {Object.keys(reactionGroups).length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {Object.entries(reactionGroups).map(([emoji, count]) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => mutateMessage(msg._id, { action: 'react', emoji })}
                        className="rounded-full border border-border-subtle bg-surface-1 px-1.5 py-0.5 text-[11px] text-ink-primary shadow-xs cursor-pointer"
                      >
                        {emoji} {count > 1 ? count : ''}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              </div>

              {/* Clean external timestamp + read status */}
              <div
                className={cn(
                  'mt-1 flex items-center gap-1 px-1 text-[10px] text-ink-muted',
                  isMine ? 'justify-end' : 'justify-start'
                )}
              >
                {msg.isEdited && !msg.deletedForEveryone && <span>(edited) ·</span>}
                <span>{formatMessageTime(msg.createdAt)}</span>
                {isMine &&
                  (isRead ? (
                    <CheckCheck className="h-3.5 w-3.5 text-accent-primary" />
                  ) : isDelivered ? (
                    <CheckCheck className="h-3.5 w-3.5 text-ink-muted" />
                  ) : (
                    <Check className="h-3.5 w-3.5 text-ink-muted" />
                  ))}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Reply / Edit Context Banner */}
      {(replyTo || editingMsg) && (
        <div className="flex items-center justify-between border-t border-border-subtle bg-surface-2 px-4 py-2 text-xs">
          <div className="min-w-0">
            <p className="font-semibold text-accent-primary">
              {editingMsg
                ? 'Editing message'
                : `Replying to ${replyTo.sender?.name || 'message'}`}
            </p>
            <p className="truncate text-ink-muted">
              {(editingMsg || replyTo).content || `[${(editingMsg || replyTo).type}]`}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setReplyTo(null);
              setEditingMsg(null);
              if (editingMsg) setText('');
            }}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="relative flex items-center gap-2.5 bg-surface-1 px-4 pb-4 pt-2 sm:px-6"
      >
        {showEmoji && (
          <div className="absolute bottom-16 right-16 z-40">
            <EmojiPickerPopover
              onSelect={(emoji) => setText((t) => `${t}${emoji}`)}
              onClose={() => setShowEmoji(false)}
            />
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*,audio/*,.pdf,.txt,.zip,.docx,.xlsx"
          className="hidden"
          onChange={handleFileUpload}
        />
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={handleFileUpload}
        />

        {recording ? (
          <div className="flex flex-1 items-center justify-between rounded-2xl border border-status-err/40 bg-status-err/10 px-4 py-2.5 text-xs">
            <span className="flex items-center gap-2 font-mono text-status-err">
              <span className="h-2 w-2 animate-pulse rounded-full bg-status-err" />
              Recording {duration}s...
            </span>
            <div className="flex items-center gap-1.5">
              <Button variant="ghost" size="sm" onClick={cancelRecording}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleStopAndSendVoice}>
                <Square className="h-3.5 w-3.5" /> Send Voice
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-1 items-center gap-1.5 rounded-2xl bg-surface-2 px-3 py-1.5">
              <Button
                variant="ghost"
                size="icon"
                title="Attach File or Document"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="h-8 w-8 shrink-0 text-ink-muted hover:text-ink-primary"
              >
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Paperclip className="h-4 w-4" />
                )}
              </Button>

              <Input
                value={text}
                onChange={(e) => handleTextChange(e.target.value)}
                placeholder={editingMsg ? 'Edit your message...' : 'Type your message here...'}
                className="h-8 flex-1 border-none bg-transparent px-1 text-sm shadow-none focus-visible:ring-0"
              />

              <Button
                variant="ghost"
                size="icon"
                title="Pick Emoji"
                onClick={() => setShowEmoji((s) => !s)}
                className="h-8 w-8 shrink-0 text-ink-muted hover:text-accent-primary"
              >
                <Smile className="h-4 w-4" />
              </Button>

              <Button
                variant="ghost"
                size="icon"
                title="Send Photo or Video"
                disabled={uploading}
                onClick={() => imageInputRef.current?.click()}
                className="h-8 w-8 shrink-0 text-ink-muted hover:text-accent-primary"
              >
                <Camera className="h-4 w-4" />
              </Button>
            </div>

            {text.trim() ? (
              <Button
                type="submit"
                disabled={sending}
                size="icon"
                title="Send Message"
                className="h-11 w-11 shrink-0 rounded-2xl shadow-sm"
              >
                {sending ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Send className="h-5 w-5" />
                )}
              </Button>
            ) : (
              <Button
                type="button"
                size="icon"
                title="Record Voice Message"
                onClick={startRecording}
                className="h-11 w-11 shrink-0 rounded-2xl shadow-sm"
              >
                <Mic className="h-5 w-5" />
              </Button>
            )}
          </>
        )}
      </form>
    </main>
  );
}
