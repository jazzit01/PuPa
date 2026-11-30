import { useRef, useState } from 'react';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { PostReply } from '../utils/postReplies';

export function usePostReply(postId: number) {
  const { userData, userToken } = useAuth();
  const toast = useToast();
  const pendingRequest = useRef(false);
  const [pending, setPending] = useState<PostReply>();
  async function send(content: string, parentId: number | null, submitted: () => void, confirmed: (comment: PostReply) => void, restore: () => void) {
    if (!content || !userToken || !userData || pendingRequest.current) return;
    pendingRequest.current = true;
    const optimistic: PostReply = {
      id: `pending-${Date.now()}`, parent_id: parentId, content, username: userData.username,
      user_id: Number(userData.user_id), created_at: new Date().toISOString(),
      is_liked: false, likes_count: 0, replies: [],
    };
    setPending(optimistic);
    submitted();
    try {
      const { data } = await axios.post(`${API_URL}/posts/${postId}/comment`, { content, parent_id: parentId }, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      confirmed({ ...optimistic, id: data.comment_id });
    } catch {
      restore();
      toast('reply failed');
    } finally {
      setPending(undefined);
      pendingRequest.current = false;
    }
  }
  return { pending, send };
}
