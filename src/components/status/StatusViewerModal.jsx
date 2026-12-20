'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Loader2,
  Pause,
  Play,
  Send,
  Smile,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import EmojiPickerPopover from '@/components/chat/EmojiPickerPopover';

const QUICK_REACTS = ['❤️', '🔥', '😂', '😮', '👏', '🙏'];
const STORY_DURATION_MS = 5500;

export default function StatusViewerModal({
  open,
  groups,
  initialGroupIndex = 0,
  onClose,
  onMutated,
}) {
  const [groupIndex, setGroupIndex] = useState(initialGroupIndex);
  const [itemIndex, setItemIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [showViewers, setShowViewers] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [nowMs, setNowMs] = useState(0);

  const videoRef = useRef(null);
  const viewedIdsRef = useRef(new Set());

  useEffect(() => {
    if (open) {
      setGroupIndex(initialGroupIndex);
      setItemIndex(0);
      setProgress(0);
      setPaused(false);
      setShowViewers(false);
      setShowProfile(false);
      setShowEmojiPicker(false);
      setReplyText('');
      setNowMs(Date.now());
    }
  }, [open, initialGroupIndex]);

  const currentGroup = groups?.[groupIndex];
  const currentStatuses = currentGroup?.statuses || [];
  const currentStatus = currentStatuses[itemIndex];

  const handleNext = useCallback(() => {
    if (!currentGroup) return;
    if (itemIndex < currentStatuses.length - 1) {
      setItemIndex((i) => i + 1);
      setProgress(0);
    } else if (groupIndex < (groups?.length || 0) - 1) {
      setGroupIndex((g) => g + 1);
      setItemIndex(0);
      setProgress(0);
    } else {
      onClose();
    }
  }, [currentGroup, itemIndex, currentStatuses.length, groupIndex, groups?.length, onClose]);

  const handlePrev = useCallback(() => {
    if (itemIndex > 0) {
      setItemIndex((i) => i - 1);
      setProgress(0);
    } else if (groupIndex > 0) {
      const prevGroup = groups[groupIndex - 1];
      setGroupIndex((g) => g - 1);
      setItemIndex(Math.max(0, (prevGroup?.statuses?.length || 1) - 1));
      setProgress(0);
    }
  }, [itemIndex, groupIndex, groups]);

  // Mark status as viewed
  useEffect(() => {
    if (!open || !currentStatus?._id || currentStatus.isMine) return;
    if (viewedIdsRef.current.has(currentStatus._id)) return;
    viewedIdsRef.current.add(currentStatus._id);

    fetch(`/api/statuses/${currentStatus._id}/view`, {
      method: 'POST',
      credentials: 'same-origin',
    })
      .then((r) => (r.ok ? onMutated?.() : null))
      .catch(() => {});
  }, [open, currentStatus?._id, currentStatus?.isMine, onMutated]);

  const effectivePaused = paused || showViewers || showProfile || showEmojiPicker || Boolean(replyText);

  // Progress timer for text / image stories
  useEffect(() => {
    if (!open || !currentStatus || effectivePaused || currentStatus.type === 'video') {
      return undefined;
    }

    const tickMs = 50;
    const step = (tickMs / STORY_DURATION_MS) * 100;
    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev + step >= 100) {
          clearInterval(interval);
          handleNext();
          return 100;
        }
        return prev + step;
      });
    }, tickMs);

    return () => clearInterval(interval);
  }, [open, currentStatus, effectivePaused, handleNext]);

  // Sync video playback with pause state
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (effectivePaused) vid.pause();
    else vid.play().catch(() => {});
  }, [effectivePaused, currentStatus?._id]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') handleNext();
      else if (e.key === 'ArrowLeft') handlePrev();
      else if (e.key === ' ' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, handleNext, handlePrev]);

  if (!open || !currentGroup || !currentStatus) return null;

  const owner = currentGroup.owner || currentStatus.userId;
  const remainingHours =
    nowMs && currentStatus.expiresAt
      ? Math.max(0, Math.ceil((new Date(currentStatus.expiresAt).getTime() - nowMs) / 3_600_000))
      : 24;

  async function handleReact(emoji) {
    try {
      const res = await fetch(`/api/statuses/${currentStatus._id}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ emoji }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(d.error || 'Could not react');
        return;
      }
      toast.success(`Reacted ${emoji}`);
      setShowEmojiPicker(false);
      onMutated?.();
    } catch {
      toast.error('Failed to send reaction');
    }
  }

  async function handleReply(e) {
    e.preventDefault();
    if (!replyText.trim() || sendingReply) return;
    setSendingReply(true);
    try {
      const res = await fetch(`/api/statuses/${currentStatus._id}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ content: replyText.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Could not send reply');
        return;
      }
      toast.success(`Reply sent to ${owner?.name || 'contact'}`);
      setReplyText('');
    } catch {
      toast.error('Network error sending reply');
    } finally {
      setSendingReply(false);
    }
  }

  async function handleDelete() {
    if (deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/statuses/${currentStatus._id}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(d.error || 'Failed to delete status');
        return;
      }
      toast.success('Status deleted');
      onMutated?.();
      if (currentStatuses.length <= 1) onClose();
      else handleNext();
    } catch {
      toast.error('Network error deleting status');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-0 sm:p-6 backdrop-blur-md">
      <div className="relative flex h-full w-full max-w-md flex-col overflow-hidden bg-surface-1 sm:h-[88vh] sm:max-h-[780px] sm:rounded-3xl sm:border sm:border-white/15 shadow-2xl">
        {/* Progress Bars */}
        <div className="absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/75 via-black/40 to-transparent px-3 pt-3 pb-6">
          <div className="mb-3 flex gap-1">
            {currentStatuses.map((st, idx) => {
              const fill =
                idx < itemIndex ? 100 : idx === itemIndex ? progress : 0;
              return (
                <div key={st._id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
                  <div
                    className="h-full bg-white transition-all duration-75"
                    style={{ width: `${fill}%` }}
                  />
                </div>
              );
            })}
          </div>

          {/* Owner Header */}
          <div className="flex items-center justify-between gap-2 text-white">
            <button
              type="button"
              onClick={() => setShowProfile((v) => !v)}
              className="flex min-w-0 items-center gap-2.5 text-left hover:opacity-90 cursor-pointer"
            >
              <Avatar
                src={owner?.avatar}
                name={owner?.name}
                online={Boolean(owner?.isOnline)}
                showStatus
                size="md"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  {currentStatus.isMine ? 'My Status' : owner?.name || 'Contact'}
                </p>
                <p className="flex items-center gap-1.5 text-[11px] text-white/75">
                  <span>
                    {currentStatus.createdAt
                      ? format(new Date(currentStatus.createdAt), 'h:mm a')
                      : ''}
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-0.5">
                    <Clock className="h-2.5 w-2.5" /> {remainingHours}h left
                  </span>
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Resume' : 'Pause'}
                className="rounded-full bg-white/15 p-2 text-white hover:bg-white/25 cursor-pointer"
              >
                {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
              {currentStatus.isMine && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  aria-label="Delete status"
                  className="rounded-full bg-white/15 p-2 text-white hover:bg-status-err/80 cursor-pointer"
                >
                  {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close status viewer"
                className="rounded-full bg-white/15 p-2 text-white hover:bg-white/25 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Owner Profile Drawer */}
        {showProfile && (
          <div className="absolute inset-x-4 top-24 z-40 rounded-2xl border border-border-subtle bg-surface-1 p-4 text-ink-primary shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <Avatar src={owner?.avatar} name={owner?.name} online={owner?.isOnline} showStatus size="lg" />
                <div>
                  <p className="text-sm font-bold">{owner?.name}</p>
                  <p className="text-xs text-ink-muted">@{owner?.username}</p>
                </div>
              </div>
              <Button size="icon" variant="ghost" onClick={() => setShowProfile(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <p className="mt-3 text-xs text-ink-secondary">
              {owner?.bio || 'Hey there! I am using ChatWave.'}
            </p>
            <div className="mt-2 flex items-center gap-2 text-[11px] text-ink-muted">
              <UserIcon className="h-3 w-3 text-accent-primary" />
              <span>{owner?.isOnline ? 'Online right now' : 'Offline'}</span>
            </div>
          </div>
        )}

        {/* Story Canvas */}
        <div
          className="relative flex flex-1 items-center justify-center overflow-hidden bg-black"
          style={currentStatus.type === 'text' ? { background: currentStatus.backgroundColor } : undefined}
        >
          {currentStatus.type === 'text' ? (
            <div className="px-8 text-center text-white">
              {currentStatus.emoji && <div className="mb-3 text-5xl">{currentStatus.emoji}</div>}
              <p className="whitespace-pre-wrap text-2xl font-bold leading-relaxed drop-shadow">
                {currentStatus.text}
              </p>
            </div>
          ) : currentStatus.type === 'video' ? (
            <video
              ref={videoRef}
              src={currentStatus.mediaUrl}
              autoPlay
              playsInline
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (v.duration > 0) setProgress((v.currentTime / v.duration) * 100);
              }}
              onEnded={handleNext}
              className="max-h-full w-full object-contain"
            />
          ) : (
            <img
              src={currentStatus.mediaUrl}
              alt={currentStatus.caption || 'Status image'}
              className="max-h-full w-full object-contain"
            />
          )}

          {/* Tap Navigation Zones */}
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous status"
            className="absolute inset-y-20 left-0 z-10 w-1/3 cursor-pointer"
          />
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next status"
            className="absolute inset-y-20 right-0 z-10 w-1/3 cursor-pointer"
          />

          {/* Side Nav Arrows */}
          {(groupIndex > 0 || itemIndex > 0) && (
            <button
              type="button"
              onClick={handlePrev}
              className="absolute left-2 top-1/2 z-20 -translate-y-1/2 rounded-full bg-black/45 p-1.5 text-white hover:bg-black/70 cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleNext}
            className="absolute right-2 top-1/2 z-20 -translate-y-1/2 rounded-full bg-black/45 p-1.5 text-white hover:bg-black/70 cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          {/* Caption Overlay */}
          {currentStatus.caption && (
            <div className="absolute inset-x-0 bottom-20 z-20 bg-gradient-to-t from-black/80 to-transparent px-5 py-3 text-center">
              <p className="text-sm text-white">{currentStatus.caption}</p>
            </div>
          )}
        </div>

        {/* Viewers Drawer (Owner Only) */}
        {showViewers && currentStatus.isMine && (
          <div className="absolute inset-x-0 bottom-14 z-40 max-h-64 overflow-y-auto rounded-t-3xl border-t border-border-subtle bg-surface-1 p-4 text-ink-primary shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-bold">
                Viewed by {currentStatus.viewCount}
              </p>
              <Button size="icon" variant="ghost" onClick={() => setShowViewers(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            {(currentStatus.viewers || []).length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-muted">No views yet.</p>
            ) : (
              <div className="space-y-2">
                {currentStatus.viewers.map((v, i) => (
                  <div key={`${v.user?._id || i}`} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5">
                      <Avatar src={v.user?.avatar} name={v.user?.name} size="sm" />
                      <div>
                        <p className="font-semibold">{v.user?.name || 'User'}</p>
                        <p className="text-[10px] text-ink-muted">@{v.user?.username}</p>
                      </div>
                    </div>
                    <span className="text-[11px] text-ink-muted">
                      {v.viewedAt ? format(new Date(v.viewedAt), 'h:mm a') : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {(currentStatus.reactions || []).length > 0 && (
              <div className="mt-3 border-t border-border-subtle pt-2.5">
                <p className="mb-1.5 text-[11px] font-semibold text-ink-muted">Reactions</p>
                <div className="flex flex-wrap gap-1.5">
                  {currentStatus.reactions.map((r, i) => (
                    <Badge key={`${r.user?._id || i}`} variant="secondary" className="gap-1">
                      <span>{r.emoji}</span>
                      <span>{r.user?.name}</span>
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer Interactions */}
        <div className="z-30 border-t border-white/10 bg-black/85 px-3 py-2.5 text-white">
          {currentStatus.isMine ? (
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowViewers((v) => !v)}
                className="flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-medium hover:bg-white/20 cursor-pointer"
              >
                <Eye className="h-4 w-4 text-accent-secondary" />
                <span>{currentStatus.viewCount} views</span>
                {(currentStatus.reactions || []).length > 0 && (
                  <span className="text-white/70">· {currentStatus.reactions.length} reactions</span>
                )}
              </button>
              <Badge variant="default" className="capitalize">
                Privacy: {currentStatus.privacy}
              </Badge>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  {QUICK_REACTS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => handleReact(em)}
                      className={`flex h-7 w-7 items-center justify-center rounded-full text-base transition-transform hover:scale-125 cursor-pointer ${
                        currentStatus.myReaction === em ? 'bg-accent-primary/40 ring-1 ring-accent-primary' : 'bg-white/10'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowEmojiPicker((v) => !v)}
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
                  >
                    <Smile className="h-4 w-4" />
                  </button>
                  {showEmojiPicker && (
                    <div className="absolute right-0 bottom-10 z-50">
                      <EmojiPickerPopover
                        onSelect={(em) => handleReact(em)}
                        onClose={() => setShowEmojiPicker(false)}
                      />
                    </div>
                  )}
                </div>
              </div>

              <form onSubmit={handleReply} className="flex items-center gap-2">
                <Input
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply to ${owner?.name || 'status'}...`}
                  className="h-9 border-white/20 bg-white/10 text-xs text-white placeholder:text-white/60"
                />
                <Button type="submit" size="icon" disabled={sendingReply || !replyText.trim()}>
                  {sendingReply ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
