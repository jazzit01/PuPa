import { useRef } from 'react';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { optimisticReaction, type ReactionFields } from '../utils/postReaction';

type PostActions = ReactionFields & { id: number; is_saved?: boolean };
type Patch = Partial<Omit<PostActions, 'id'>>;

export function usePostActions(update: (id: number, patch: Patch) => void) {
  const { userToken } = useAuth();
  const toast = useToast();
  const pending = useRef(new Set<string>());

  async function mutate(post: PostActions, action: 'reaction' | 'save', value: Patch, previous: Patch, body: object) {
    if (!userToken) return;
    const key = `${post.id}:${action}`;
    if (pending.current.has(key)) return;
    pending.current.add(key);
    update(post.id, value);
    try {
      const { data } = await axios.post(`${API_URL}/posts/${post.id}/${action}`, body, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      update(post.id, action === 'save' ? { is_saved: data.status === 'saved' } : {
        my_reaction: data.my_reaction, is_liked: data.is_liked,
        likes_count: data.likes_count, reaction_counts: data.reaction_counts,
      });
    } catch {
      update(post.id, previous);
      toast(action === 'save' ? 'save failed' : 'vibe failed');
    } finally {
      pending.current.delete(key);
    }
  }

  return {
    react(post: PostActions, reaction: string | null) {
      return mutate(post, 'reaction', optimisticReaction(post, reaction), {
        my_reaction: post.my_reaction, is_liked: post.is_liked, likes_count: post.likes_count,
        reaction_counts: post.reaction_counts,
      }, { reaction });
    },
    save(post: PostActions) {
      return mutate(post, 'save', { is_saved: !post.is_saved }, { is_saved: post.is_saved }, {});
    },
  };
}
