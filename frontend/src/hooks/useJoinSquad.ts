import { useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function useJoinSquad(postId?: number) {
  const navigation = useNavigation<any>();
  const { userToken } = useAuth();
  const toast = useToast();
  const pending = useRef(false);
  const [joining, setJoining] = useState(false);
  async function join() {
    if (!postId || !userToken || pending.current) return;
    pending.current = true;
    setJoining(true);
    try {
      const { data } = await axios.post(`${API_URL}/posts/${postId}/join-squad`, {}, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      navigation.navigate('SquadChat', { squadId: data.squad_id });
    } catch {
      toast('join failed');
    } finally {
      pending.current = false;
      setJoining(false);
    }
  }
  return { join, joining };
}
