'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  Bell,
  Home,
  LogOut,
  MessageSquare,
  Moon,
  PhoneCall,
  Settings,
  Sun,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useSocket } from '@/context/SocketContext';
import { cn } from '@/lib/utils';
import { Avatar } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';

export default function NavRail({
  activeView,
  onChangeView,
  onOpenSettings,
}) {
  const { user, logout, unreadNotifications, setUnreadNotifications } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { connected } = useSocket();

  const [showNotifs, setShowNotifs] = useState(false);
  const [notifList, setNotifList] = useState([]);

  async function openNotifications() {
    const next = !showNotifs;
    setShowNotifs(next);
    if (next) {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setNotifList(data.notifications || []);
        await fetch('/api/notifications', { method: 'PATCH' });
        setUnreadNotifications(0);
      }
    }
  }

  return (
    <aside className="relative hidden md:flex h-full w-[72px] shrink-0 flex-col items-center justify-between rounded-3xl bg-accent-primary py-5 text-white shadow-md">
      {/* Top Profile Avatar */}
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={onOpenSettings}
          title={`${user?.name || 'Profile'} — Open Settings`}
          className="relative rounded-full ring-2 ring-white/40 transition-transform hover:scale-105 cursor-pointer"
        >
          <Avatar src={user?.avatar} name={user?.name} size="md" />
          <span
            title={connected ? 'Live Socket.IO' : 'HTTP Sync'}
            className={cn(
              'absolute bottom-0 right-0 h-3 w-3 rounded-full ring-2 ring-accent-primary',
              connected ? 'bg-status-ok' : 'bg-status-warn'
            )}
          />
        </button>
      </div>

      {/* Center Navigation Icons */}
      <nav className="flex w-full flex-col items-center gap-3">
        <Link
          href="/dashboard"
          title="Analytics Dashboard"
          className="flex h-11 w-11 items-center justify-center rounded-2xl text-white/80 transition-all hover:bg-white/15 hover:text-white"
        >
          <Home className="h-5 w-5" />
        </Link>

        <button
          type="button"
          title="All Chats"
          onClick={() => onChangeView('chats')}
          className={cn(
            'relative flex h-11 w-11 items-center justify-center rounded-2xl transition-all cursor-pointer',
            activeView === 'chats'
              ? 'bg-white/20 text-white shadow-xs'
              : 'text-white/75 hover:bg-white/15 hover:text-white'
          )}
        >
          {activeView === 'chats' && (
            <span className="absolute -right-[14px] top-2 bottom-2 w-1 rounded-l-full bg-white" />
          )}
          <MessageSquare className="h-5 w-5" />
        </button>

        <Link
          href="/calls"
          title="Call History"
          className="flex h-11 w-11 items-center justify-center rounded-2xl text-white/75 transition-all hover:bg-white/15 hover:text-white"
        >
          <PhoneCall className="h-5 w-5" />
        </Link>

        <button
          type="button"
          title="Archived Chats"
          onClick={() => onChangeView(activeView === 'archived' ? 'chats' : 'archived')}
          className={cn(
            'relative flex h-11 w-11 items-center justify-center rounded-2xl transition-all cursor-pointer',
            activeView === 'archived'
              ? 'bg-white/20 text-white shadow-xs'
              : 'text-white/75 hover:bg-white/15 hover:text-white'
          )}
        >
          {activeView === 'archived' && (
            <span className="absolute -right-[14px] top-2 bottom-2 w-1 rounded-l-full bg-white" />
          )}
          <Archive className="h-5 w-5" />
        </button>

        <div className="relative">
          <button
            type="button"
            title="Notifications"
            onClick={openNotifications}
            className="relative flex h-11 w-11 items-center justify-center rounded-2xl text-white/75 transition-all hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <Bell className="h-5 w-5" />
            {unreadNotifications > 0 && (
              <span className="absolute right-2 top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-status-ok px-1 text-[10px] font-bold text-white shadow">
                {unreadNotifications}
              </span>
            )}
          </button>

          {showNotifs && (
            <div className="absolute left-16 top-0 z-50 w-72 rounded-2xl border border-border-subtle bg-surface-1 p-3 text-ink-primary shadow-xl">
              <div className="mb-2 flex items-center justify-between border-b border-border-subtle pb-1.5">
                <span className="text-xs font-semibold">Notifications</span>
                <button
                  type="button"
                  onClick={() => setShowNotifs(false)}
                  className="text-[11px] text-ink-muted hover:text-ink-primary cursor-pointer"
                >
                  Close
                </button>
              </div>
              <ScrollArea className="max-h-60 space-y-2 pr-1">
                {notifList.length === 0 && (
                  <p className="py-5 text-center text-xs text-ink-muted">You&apos;re all caught up.</p>
                )}
                {notifList.map((n) => (
                  <div
                    key={n._id}
                    className="rounded-xl border border-border-subtle bg-surface-2 p-2.5 text-xs"
                  >
                    <p className="font-semibold">{n.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-ink-muted">{n.body}</p>
                  </div>
                ))}
              </ScrollArea>
            </div>
          )}
        </div>

        <button
          type="button"
          title="Settings"
          onClick={onOpenSettings}
          className="flex h-11 w-11 items-center justify-center rounded-2xl text-white/75 transition-all hover:bg-white/15 hover:text-white cursor-pointer"
        >
          <Settings className="h-5 w-5" />
        </button>
      </nav>

      {/* Bottom Theme + Logout */}
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          onClick={toggleTheme}
          className="flex h-10 w-10 items-center justify-center rounded-2xl text-white/80 transition-all hover:bg-white/15 hover:text-white cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
        <button
          type="button"
          title="Sign Out"
          onClick={logout}
          className="flex h-10 w-10 items-center justify-center rounded-2xl text-white/80 transition-all hover:bg-white/15 hover:text-white cursor-pointer"
        >
          <LogOut className="h-5 w-5" />
        </button>
      </div>
    </aside>
  );
}
