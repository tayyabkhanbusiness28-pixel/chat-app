'use client';

import dynamic from 'next/dynamic';
import { X } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';

const EmojiPicker = dynamic(() => import('emoji-picker-react'), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 w-72 items-center justify-center rounded-2xl border border-border-subtle bg-surface-1 text-xs text-ink-muted">
      Loading emojis...
    </div>
  ),
});

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉'];

export default function EmojiPickerPopover({ onSelect, onClose }) {
  const { theme } = useTheme();

  return (
    <div className="w-[300px] sm:w-[320px] overflow-hidden rounded-2xl border border-border-subtle bg-surface-1 shadow-xl">
      <div className="flex items-center justify-between border-b border-border-subtle px-3 py-2">
        <div className="flex items-center gap-1 overflow-x-auto">
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onSelect(emoji)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-base transition-transform hover:scale-110 hover:bg-surface-2 cursor-pointer"
            >
              {emoji}
            </button>
          ))}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close emoji picker"
            className="ml-1 rounded-lg p-1 text-ink-muted hover:bg-surface-2 hover:text-ink-primary cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <EmojiPicker
        theme={theme === 'dark' ? 'dark' : 'light'}
        width="100%"
        height={320}
        searchPlaceholder="Search emoji..."
        previewConfig={{ showPreview: false }}
        lazyLoadEmojis
        onEmojiClick={(emojiData) => {
          if (emojiData?.emoji) onSelect(emojiData.emoji);
        }}
      />
    </div>
  );
}
