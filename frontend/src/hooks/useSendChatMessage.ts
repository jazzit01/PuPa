import { useCallback, useRef, type Dispatch, type SetStateAction } from 'react';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { mergeMessages } from '../utils/chatSync';

export type PingAttachment = {
  media_key?: string; voice_key?: string; view_once?: boolean; shared_post_id?: number; shared_deal_id?: number;
};

export type ChatMessage = {
  id: number | string;
  content: string;
  timestamp: string;
  sender_id: number;
  receiver_id?: number;
  client_id?: string | null;
  reply_to_id?: number | null;
  reaction?: string | null;
  reactions?: { user_id: number; reaction: string }[];
  expires_at?: string | null;
  media_kind?: 'photo' | 'voice' | null;
  view_once?: boolean;
  viewed?: boolean;
  shared_preview?: { type: 'post' | 'deal'; id: number; title: string; subtitle?: string };
  attachment?: PingAttachment;
  is_read?: boolean;
  sender_username?: string;
  localStatus?: 'sending' | 'failed' | 'sent';
};

export function useSendChatMessage(otherUserId: number, setMessages: Dispatch<SetStateAction<ChatMessage[]>>, setLastSyncedAt: (value: Date) => void) {
  const { userData, userToken } = useAuth();
  const toast = useToast();
  const pending = useRef(new Set<string>());
  return useCallback(
    async (content: string, replyToId?: number | null, tempId?: string, attachment?: PingAttachment) => {
      const cleanContent = content.trim();
      if (!cleanContent && !attachment) return;

      const optimisticId = tempId || `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      if (pending.current.has(optimisticId)) return;
      pending.current.add(optimisticId);
      const optimisticMessage: ChatMessage = {
        id: optimisticId,
        client_id: optimisticId,
        content: cleanContent,
        sender_id: parseInt(userData?.user_id || '0', 10),
        receiver_id: otherUserId,
        timestamp: new Date().toISOString(),
        reply_to_id: replyToId || null,
        reaction: null,
        is_read: false,
        sender_username: userData?.username,
        attachment,
        localStatus: 'sending',
      };

      setMessages((prev) => {
        const withoutOld = prev.filter((message) => message.id !== optimisticId);
        return [...withoutOld, optimisticMessage];
      });

      try {
        const response = await axios.post(
          `${API_URL}/chats/ping`,
          { content: cleanContent, reply_to_id: replyToId || null, client_id: optimisticId, receiver_id: otherUserId, ...attachment },
          { headers: { Authorization: `Bearer ${userToken}` } }
        );

        setMessages((prev) =>
          mergeMessages([response.data], prev.filter((message) => message.id !== optimisticId))
        );
        setLastSyncedAt(new Date());
      } catch {
        setMessages((prev) =>
          prev.map((message) =>
            message.id === optimisticId ? { ...message, localStatus: 'failed' } : message
          )
        );
        toast('message unsent');
      } finally {
        pending.current.delete(optimisticId);
      }
    },
    [otherUserId, setLastSyncedAt, setMessages, toast, userData?.user_id, userData?.username, userToken]
  );
}
