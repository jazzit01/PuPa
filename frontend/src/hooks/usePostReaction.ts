import { useCallback } from 'react';
import { Alert } from 'react-native';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
export function usePostReaction(onUpdated: (updatedPost: any) => unknown) {
  const { userToken } = useAuth();
  return useCallback(async (postId: number, reaction: string | null) => {
    try {
      const result = await axios.post(`${API_URL}/posts/${postId}/reaction`, { reaction }, { headers: { Authorization: `Bearer ${userToken}` } });
      await onUpdated(result.data);
    } catch { Alert.alert('Reaction', 'Could not update your reaction.'); }
  }, [onUpdated, userToken]);
}
