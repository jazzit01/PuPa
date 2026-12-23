import { useCallback } from 'react';
import { api, apiErrorMessage } from '../api/client';
import { useToast } from '../feedback/Feedback';
/** Single-post reaction (post details). Feeds use usePostActions, which updates the list in place. */
export function usePostReaction(onUpdated: (updatedPost: any) => unknown) {
  const { show } = useToast();
  return useCallback(async (postId: number, reaction: string | null) => {
    try {
      const result = await api.post(`/posts/${postId}/reaction`, { reaction });
      await onUpdated(result.data);
    } catch (error) { show(apiErrorMessage(error, "Couldn't update your reaction."), 'error'); }
  }, [onUpdated, show]);
}
