'use client';

const EMOJI_GROUPS = [
  { label: 'Reactions', items: ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉'] },
  { label: 'Smileys', items: ['😀', '😄', '😁', '😅', '😊', '😍', '🤩', '😎', '🤔', '🥳', '😴', '🤯'] },
  { label: 'Objects', items: ['🚀', '💡', '⚡', '✅', '📌', '📎', '🎧', '💻', '🌟', '💯', '👋', '🤝'] },
];

export default function EmojiPickerPopover({ onSelect, onClose }) {
  return (
    <div className="w-64 rounded-2xl border border-border-subtle bg-surface-1 p-3 shadow-xl">
      <div className="mb-2 flex items-center justify-between border-b border-border-subtle pb-1.5">
        <span className="text-xs font-semibold text-ink-primary">Pick an Emoji</span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] text-ink-muted hover:text-ink-primary cursor-pointer"
          >
            Close
          </button>
        )}
      </div>
      <div className="space-y-2.5">
        {EMOJI_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="mb-1 text-[10px] font-medium uppercase tracking-wider text-ink-muted">
              {group.label}
            </p>
            <div className="grid grid-cols-6 gap-1">
              {group.items.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onSelect(emoji)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-lg transition-colors hover:bg-surface-2 cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
