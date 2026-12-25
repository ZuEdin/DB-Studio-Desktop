import { useState, useEffect } from 'react';
import { Chat, ChatMessage } from '../types/index';
import { useUIStore } from '../stores/useUIStore';
import { useAuthStore, getAuthHeaders } from '../stores/useAuthStore';
import { getApiUrl } from '../stores/useConfigStore';
import { useProjectStore } from '../stores/useProjectStore';
import { hasChatServer } from '../services/chatAvailability';

export const useChatState = () => {
  const ui = useUIStore();
  const { user } = useAuthStore();
  const chatEnabled = useProjectStore(hasChatServer);
  
  const { isChatOpen, setIsChatOpen } = ui;
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [teamMembers, setTeamMembers] = useState<any[]>([]);

  // Fetch registered team members from Backend (only when signed in)
  useEffect(() => {
    if (!chatEnabled || !user) {
      setActiveChatId(null);
      setTeamMembers([]);
      return;
    }
    let active = true;
    const fetchTeamMembers = async () => {
      try {
        const res = await fetch(getApiUrl('/api/team/members'), { headers: getAuthHeaders() });
        if (res.ok) {
          const data = await res.json();
          if (active) setTeamMembers(data);
        }
      } catch (e) {
        console.error("Failed to fetch team members for chat", e);
      }
    };
    
    fetchTeamMembers();

    const interval = isChatOpen ? setInterval(fetchTeamMembers, 5000) : undefined;
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [chatEnabled, isChatOpen, user]);

  // Synchronize chats with actual team members dynamically
  useEffect(() => {
    if (!chatEnabled || !user) {
      setChats([]);
      return;
    }

    let active = true;
    const syncChatsWithTeam = async () => {
      let backendMessages: any[] = [];
      try {
         const res = await fetch(getApiUrl('/api/chat/messages'), { headers: getAuthHeaders() });
         if (res.ok) {
           backendMessages = await res.json();
         }
      } catch (e) {
        console.warn("Could not fetch backend messages", e);
      }

      const currentMeEmail = user.email.toLowerCase();

      // Group Messages
      const groupMessages = backendMessages.filter(m => m.chatId === 'c1');
      if (groupMessages.length === 0) {
        groupMessages.push({
            id: 'init_msg',
            chatId: 'c1',
            senderId: 'system',
            senderName: 'System',
            text: 'Willkommen im teaminternen Kanal! Alle Änderungen am Schema werden hier in Echtzeit protokolliert.',
            timestamp: Date.now() - 3600000
        });
      }

      const groupParticipants = teamMembers.map(m => m.email.toLowerCase());
      if (!groupParticipants.includes(currentMeEmail)) groupParticipants.push(currentMeEmail);

      const updatedGroupChat: Chat = {
        id: 'c1',
        type: 'group',
        name: 'Projekt-Team-Kollaboration',
        participants: groupParticipants,
        messages: groupMessages,
        unreadCount: 0
      };

      const updatedPrivateChats: Chat[] = [];
      for (const member of teamMembers) {
        const memberEmail = member.email.toLowerCase();
        if (memberEmail === currentMeEmail) continue; 

        const privateChatId = `private_${[currentMeEmail, memberEmail].sort().join('_')}`;
        const privateMessages = backendMessages.filter(m => m.chatId === privateChatId);

        const newPrivateChat: Chat = {
          id: privateChatId,
          type: 'private',
          name: member.name,
          participants: [currentMeEmail, memberEmail],
          isOnline: Boolean(member.source && member.source.includes('AD')),
          messages: privateMessages,
          unreadCount: 0
        };
        updatedPrivateChats.push(newPrivateChat);
      }
      if (active) setChats([updatedGroupChat, ...updatedPrivateChats]);
    };

    if (teamMembers.length > 0) {
      syncChatsWithTeam();
    }
    
    const interval = isChatOpen ? setInterval(syncChatsWithTeam, 3000) : undefined;
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [chatEnabled, teamMembers, user, isChatOpen]);

  const handleSelectChat = (id: string | null) => {
    setActiveChatId(id);
  };

  const handleSendMessage = async (chatId: string, text: string) => {
    if (!hasChatServer(useProjectStore.getState())) return;
    const newMessage = {
       id: crypto.randomUUID(),
       chatId: chatId,
       senderId: user?.id || 'u1',
       senderName: user?.name || 'Ich',
       text,
       timestamp: Date.now()
    };
    
    setChats(prev => prev.map(c => {
       if (c.id === chatId) {
          return { ...c, messages: [...c.messages, newMessage] };
       }
       return c;
    }));

    try {
      await fetch(getApiUrl('/api/chat/messages'), {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(newMessage)
      });
    } catch(e) {
      console.error("Failed to send message", e);
    }
  };

  const sendSystemMessage = async (chatId: string, text: string, senderId = 'system', senderName = 'System') => {
    if (!hasChatServer(useProjectStore.getState())) return;
    const newMessage = {
       id: crypto.randomUUID(),
       chatId: chatId,
       senderId,
       senderName,
       text,
       timestamp: Date.now()
    };

    setChats(prev => prev.map(c => {
       if (c.id === chatId) {
          return { ...c, messages: [...c.messages, newMessage] };
       }
       return c;
    }));

    try {
      await fetch(getApiUrl('/api/chat/messages'), {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(newMessage)
      });
    } catch (e) {
      console.error("Failed to send system message", e);
    }
  };

  return {
    chatEnabled,
    isChatOpen,
    setIsChatOpen,
    activeChatId,
    chats,
    handleSelectChat,
    handleSendMessage,
    sendSystemMessage
  };
};
