'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Loader2,
  Lock,
  Smile,
  Type,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Avatar } from '@/components/ui/avatar';
import EmojiPickerPopover from '@/components/chat/EmojiPickerPopover';

const BG_PRESETS = [
  'linear-gradient(135deg, #6366F1 0%, #8B5CF6 55%, #06B6D4 100%)',
  'linear-gradient(135deg, #4F46E5 0%, #EC4899 100%)',
  'linear-gradient(135deg, #0EA5E9 0%, #10B981 100%)',
  'linear-gradient(135deg, #F59E0B 0%, #EF4444 100%)',
  'linear-gradient(135deg, #1E1B4B 0%, #4338CA 100%)',
  '#7C3AED',
];

const PRIVACY_OPTIONS = [
  { value: 'all', label: 'All Contacts', desc: 'Visible to all your ChatWave contacts' },
  { value: 'except', label: 'Contacts Except...', desc: 'Hide from selected people' },
  { value: 'only', label: 'Only Share With...', desc: 'Share only with selected contacts' },
];

export default function StatusCreatorModal({ open, onClose, onCreated }) {
  const fileInputRef = useRef(null);

  const [mode, setMode] = useState('text'); // 'text' | 'image' | 'video'
  const [text, setText] = useState('');
  const [caption, setCaption] = useState('');
  const [emoji, setEmoji] = useState('');
  const [bgColor, setBgColor] = useState(BG_PRESETS[0]);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);

  const [privacy, setPrivacy] = useState('all');
  const [people, setPeople] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [peopleSearch, setPeopleSearch] = useState('');

  useEffect(() => {
    if (!open) return;
    fetch('/api/users?limit=50', { cache: 'no-store', credentials: 'same-origin' })
      .then((r) => r.json())
      .then((data) => {
        if (data.ok && Array.isArray(data.users)) {
          setPeople(data.users);
        }
      })
      .catch(() => {});
  }, [open]);

  function resetForm() {
    setMode('text');
    setText('');
    setCaption('');
    setEmoji('');
    setBgColor(BG_PRESETS[0]);
    setMediaUrl('');
    setMediaType('');
    setPrivacy('all');
    setSelectedIds([]);
    setShowEmoji(false);
    setPeopleSearch('');
  }

  async function handleFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    const isImage = file.type.startsWith('image/');
    if (!isVideo && !isImage) {
      toast.error('Please select an image or video file.');
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload', {
        method: 'POST',
        credentials: 'same-origin',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.file?.url) {
        toast.error(data.error || 'Media upload failed.');
        return;
      }
      setMode(isVideo ? 'video' : 'image');
      setMediaUrl(data.file.url);
      setMediaType(data.file.mimeType || file.type);
      toast.success(`${isVideo ? 'Video' : 'Image'} ready for status`);
    } catch {
      toast.error('Network error while uploading media.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  function toggleUserSelection(uid) {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  }

  async function handlePublish(e) {
    e.preventDefault();
    if (mode === 'text' && !text.trim()) {
      toast.error('Please type a status message.');
      return;
    }
    if ((mode === 'image' || mode === 'video') && !mediaUrl) {
      toast.error('Please upload an image or video first.');
      return;
    }
    if (privacy === 'only' && selectedIds.length === 0) {
      toast.error('Select at least one contact for "Only Share With".');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/statuses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          type: mode,
          text: text.trim(),
          caption: caption.trim(),
          emoji,
          backgroundColor: bgColor,
          mediaUrl,
          mediaType,
          privacy,
          excludedUsers: privacy === 'except' ? selectedIds : [],
          allowedUsers: privacy === 'only' ? selectedIds : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not publish status.');
        return;
      }
      toast.success('Status published for 24 hours!');
      resetForm();
      onCreated?.(data.status);
      onClose();
    } catch {
      toast.error('Network error while publishing status.');
    } finally {
      setSubmitting(false);
    }
  }

  const filteredPeople = people.filter((p) => {
    const q = peopleSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (p.name || '').toLowerCase().includes(q) ||
      (p.username || '').toLowerCase().includes(q)
    );
  });

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="Create Status Update"
      className="max-w-xl"
    >
      <form onSubmit={handlePublish} className="space-y-4">
        {/* Mode Switcher */}
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-border-subtle bg-surface-2 p-1">
          <button
            type="button"
            onClick={() => setMode('text')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'text' ? 'bg-surface-1 text-accent-primary shadow-xs' : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            <Type className="h-3.5 w-3.5" /> Text
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('image');
              fileInputRef.current?.click();
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'image' ? 'bg-surface-1 text-accent-primary shadow-xs' : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" /> Image
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('video');
              fileInputRef.current?.click();
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'video' ? 'bg-surface-1 text-accent-primary shadow-xs' : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            <Video className="h-3.5 w-3.5" /> Video
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          onChange={handleFileSelect}
          className="hidden"
        />

        {/* Preview & Composer Canvas */}
        {mode === 'text' ? (
          <div className="space-y-3">
            <div
              className="relative flex min-h-48 flex-col items-center justify-center rounded-2xl p-6 text-center text-white shadow-inner"
              style={{ background: bgColor }}
            >
              {emoji && <span className="mb-2 text-4xl drop-shadow">{emoji}</span>}
              <Textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Share a status update with your contacts..."
                rows={3}
                className="border-0 bg-transparent text-center text-lg font-semibold text-white placeholder:text-white/75 focus-visible:ring-0 resize-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {BG_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setBgColor(preset)}
                    className={`h-6 w-6 rounded-full border-2 transition-transform hover:scale-110 cursor-pointer ${
                      bgColor === preset ? 'border-accent-primary scale-110' : 'border-white/50'
                    }`}
                    style={{ background: preset }}
                    aria-label="Select background color"
                  />
                ))}
              </div>

              <div className="relative flex items-center gap-1.5">
                {emoji && (
                  <button
                    type="button"
                    onClick={() => setEmoji('')}
                    className="rounded-lg px-2 py-1 text-xs text-ink-muted hover:bg-surface-2 cursor-pointer"
                  >
                    Clear {emoji}
                  </button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setShowEmoji((v) => !v)}
                >
                  <Smile className="h-3.5 w-3.5" /> Add Emoji
                </Button>
                {showEmoji && (
                  <div className="absolute right-0 bottom-10 z-30">
                    <EmojiPickerPopover
                      onSelect={(em) => {
                        setText((prev) => `${prev}${em}`);
                        setShowEmoji(false);
                      }}
                      onClose={() => setShowEmoji(false)}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {uploading ? (
              <div className="flex h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-border-subtle bg-surface-2 text-xs text-ink-muted">
                <Loader2 className="mb-2 h-6 w-6 animate-spin text-accent-primary" />
                Uploading media...
              </div>
            ) : mediaUrl ? (
              <div className="relative overflow-hidden rounded-2xl border border-border-subtle bg-black">
                {mode === 'video' ? (
                  <video src={mediaUrl} controls className="max-h-60 w-full object-contain" />
                ) : (
                  <img src={mediaUrl} alt="Status preview" className="max-h-60 w-full object-contain" />
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMediaUrl('');
                    setMediaType('');
                  }}
                  className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-48 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border-subtle bg-surface-2/60 text-xs text-ink-muted hover:border-accent-primary/50 hover:text-ink-primary cursor-pointer"
              >
                <Upload className="h-6 w-6 text-accent-primary" />
                <span>Click to upload {mode === 'video' ? 'a video (MP4/WebM)' : 'an image (PNG/JPG/WebP)'}</span>
              </button>
            )}

            <div className="relative flex items-center gap-2">
              <Input
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Add a caption..."
                maxLength={500}
              />
              <Button
                type="button"
                size="icon"
                variant="secondary"
                onClick={() => setShowEmoji((v) => !v)}
              >
                <Smile className="h-4 w-4" />
              </Button>
              {showEmoji && (
                <div className="absolute right-0 bottom-11 z-30">
                  <EmojiPickerPopover
                    onSelect={(em) => {
                      setCaption((prev) => `${prev}${em}`);
                      setShowEmoji(false);
                    }}
                    onClose={() => setShowEmoji(false)}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Privacy Selector */}
        <div className="space-y-2 rounded-2xl border border-border-subtle bg-surface-2/50 p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-ink-primary">
            <Lock className="h-3.5 w-3.5 text-accent-primary" /> Status Privacy
          </div>
          <div className="grid gap-1.5 sm:grid-cols-3">
            {PRIVACY_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setPrivacy(opt.value);
                  if (opt.value === 'all') setSelectedIds([]);
                }}
                className={`rounded-xl border p-2 text-left transition-colors cursor-pointer ${
                  privacy === opt.value
                    ? 'border-accent-primary bg-accent-primary/10 text-ink-primary'
                    : 'border-border-subtle bg-surface-1 text-ink-muted hover:text-ink-primary'
                }`}
              >
                <p className="text-xs font-semibold">{opt.label}</p>
                <p className="text-[10px] opacity-80">{opt.desc}</p>
              </button>
            ))}
          </div>

          {(privacy === 'except' || privacy === 'only') && (
            <div className="space-y-2 pt-2 border-t border-border-subtle">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted">
                  <Users className="h-3 w-3" />
                  {privacy === 'except' ? 'Hide from:' : 'Only share with:'} ({selectedIds.length} selected)
                </span>
                <Input
                  value={peopleSearch}
                  onChange={(e) => setPeopleSearch(e.target.value)}
                  placeholder="Filter contacts..."
                  className="h-7 max-w-[180px] text-xs"
                />
              </div>
              <div className="max-h-32 space-y-1 overflow-y-auto pr-1">
                {filteredPeople.map((person) => {
                  const selected = selectedIds.includes(person._id);
                  return (
                    <button
                      key={person._id}
                      type="button"
                      onClick={() => toggleUserSelection(person._id)}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                        selected ? 'bg-accent-primary/15 text-ink-primary' : 'hover:bg-surface-1 text-ink-muted'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Avatar src={person.avatar} name={person.name} size="sm" />
                        <span className="truncate font-medium text-ink-primary">{person.name}</span>
                        <span className="truncate text-[10px]">@{person.username}</span>
                      </span>
                      {selected && <Check className="h-3.5 w-3.5 text-accent-primary shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || uploading}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Publish Status
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
