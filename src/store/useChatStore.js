'use client';

import { create } from 'zustand';

export const useChatStore = create((set) => ({
  sidebarTab: 'all', // 'all' | 'direct' | 'groups' | 'archived'
  searchQuery: '',
  unseenStatusCount: 0,
  statusUpdatedAt: 0,

  setSidebarTab: (sidebarTab) => set({ sidebarTab }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setUnseenStatusCount: (unseenStatusCount) => set({ unseenStatusCount }),
  bumpStatusUpdate: () => set({ statusUpdatedAt: Date.now() }),
}));
