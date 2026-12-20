'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { useChat } from '@/hooks/useChat';
import { useAuth } from '@/context/AuthContext';
import NavRail from './NavRail';
import LeftSidebar from './LeftSidebar';
import ChatArea from './ChatArea';

const RightSidebar = dynamic(() => import('./RightSidebar'), { ssr: false });
const NewChatModal = dynamic(() => import('./NewChatModal'), { ssr: false });
const SettingsModal = dynamic(() => import('./SettingsModal'), { ssr: false });
const ForwardModal = dynamic(() => import('./ForwardModal'), { ssr: false });
const GroupManageModal = dynamic(() => import('./GroupManageModal'), { ssr: false });

export default function ChatWaveApp() {
  const { user } = useAuth();
  const {
    conversations,
    activeConvId,
    activeConversation,
    messages,
    setMessages,
    typingByConv,
    loadingConvs,
    loadingMsgs,
    fetchConversations,
    selectConversation,
    sendMessage,
  } = useChat();

  const [sidebarView, setSidebarView] = useState('chats');
  const [rightOpen, setRightOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [groupManageOpen, setGroupManageOpen] = useState(false);
  const [forwardMsg, setForwardMsg] = useState(null);
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [highlightQuery, setHighlightQuery] = useState('');

  function handleSelectConv(id) {
    selectConversation(id);
    setMobileShowChat(true);
    setHighlightQuery('');
  }

  function handleMessageMutated(updated) {
    if (!updated) return;
    if (updated._removeLocal) {
      setMessages((prev) => prev.filter((m) => m._id !== updated._id));
      return;
    }
    setMessages((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
  }

  return (
    <div className="flex h-screen w-full gap-3 overflow-hidden bg-surface-0 p-2.5 text-ink-primary sm:gap-4 sm:p-4">
      <NavRail
        activeView={sidebarView}
        onChangeView={(view) => {
          setSidebarView(view);
          setMobileShowChat(false);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <div className={`${mobileShowChat ? 'hidden md:flex' : 'flex'} h-full w-full md:w-auto`}>
        <LeftSidebar
          conversations={conversations}
          activeConvId={activeConvId}
          activeView={sidebarView}
          onChangeView={setSidebarView}
          onSelectConversation={handleSelectConv}
          onOpenNewChat={() => setNewChatOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onRefreshConversations={fetchConversations}
          typingByConv={typingByConv}
          loading={loadingConvs}
        />
      </div>

      <div className={`${mobileShowChat ? 'flex' : 'hidden md:flex'} h-full flex-1 min-w-0`}>
        <ChatArea
          conversation={activeConversation}
          messages={messages}
          loadingMsgs={loadingMsgs}
          typingMap={activeConvId ? typingByConv[activeConvId] : {}}
          onSendMessage={sendMessage}
          onBackMobile={() => setMobileShowChat(false)}
          onToggleRightSidebar={() => setRightOpen((o) => !o)}
          onForwardMessage={(msg) => setForwardMsg(msg)}
          onMessageMutated={handleMessageMutated}
          highlightQuery={highlightQuery}
        />
      </div>

      {rightOpen && activeConversation && (
        <div className="fixed inset-y-2.5 right-2.5 z-30 flex w-[calc(100%-1.25rem)] max-w-xs lg:static lg:inset-auto lg:w-auto lg:max-w-none">
          <RightSidebar
            conversation={activeConversation}
            currentUserId={user?._id}
            onClose={() => setRightOpen(false)}
            onOpenGroupManage={() => setGroupManageOpen(true)}
            onRefreshConversations={fetchConversations}
            onSearchInChat={(q) => setHighlightQuery(q)}
          />
        </div>
      )}

      {newChatOpen && (
        <NewChatModal
          open={newChatOpen}
          onOpenChange={setNewChatOpen}
          onConversationReady={(conv) => {
            fetchConversations();
            if (conv?._id) handleSelectConv(conv._id);
          }}
        />
      )}

      {settingsOpen && (
        <SettingsModal open={settingsOpen} onOpenChange={setSettingsOpen} />
      )}

      {forwardMsg && (
        <ForwardModal
          open={Boolean(forwardMsg)}
          onOpenChange={(open) => {
            if (!open) setForwardMsg(null);
          }}
          message={forwardMsg}
          conversations={conversations}
          currentUserId={user?._id}
        />
      )}

      {groupManageOpen && activeConversation?.isGroup && (
        <GroupManageModal
          open={groupManageOpen}
          onOpenChange={setGroupManageOpen}
          conversation={activeConversation}
          currentUserId={user?._id}
          onUpdated={fetchConversations}
        />
      )}
    </div>
  );
}
