import { useCallback } from 'react';
import { Alert } from 'react-native';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
export function usePostReaction(onUpdated: (updatedPost: any) => unknown) {
  const { userToken } = useAuth();
  return useCallback(async (postId: number, reaction: string | null) => {
    try {
      const result = await api.post(`/posts/${postId}/reaction`, { reaction });
      await onUpdated(result.data);
    } catch { Alert.alert('Reaction', 'Could not update your reaction.'); }
  }, [onUpdated, userToken]);
}
