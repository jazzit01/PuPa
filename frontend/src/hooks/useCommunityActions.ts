import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { CommunityEntry } from '../types/community';

export type CommunityReply = { id: number; body: string; created_at: string; author: { id: number; username: string } };

export function useCommunityActions(
  id: number,
  setEntry: Dispatch<SetStateAction<CommunityEntry | null>>,
  setReplies: Dispatch<SetStateAction<CommunityReply[]>>,
) {
  const { userToken, userData } = useAuth();
  const toast = useToast();
  const saving = useRef(false);
  const sending = useRef(false);
  const [pending, setPending] = useState<CommunityReply>();
  const path = `${API_URL}/community/entries/${id}`;
  const config = { headers: { Authorization: `Bearer ${userToken}` } };

  async function save(previous: boolean) {
    if (!userToken || saving.current) return;
    saving.current = true;
    const update = (saved: boolean) => setEntry(entry => entry?.id === id ? { ...entry, is_saved: saved } : entry);
    update(!previous);
    try {
      if (previous) await axios.delete(`${path}/save`, config);
      else await axios.put(`${path}/save`, {}, config);
      update(!previous);
    } catch {
      update(previous);
      toast('save failed');
    } finally {
      saving.current = false;
    }
  }

  async function reply(body: string, submitted: () => void, restore: () => void) {
    if (!body || !userToken || !userData || sending.current) return;
    sending.current = true;
    const next: CommunityReply = {
      id: -1, body, created_at: new Date().toISOString(),
      author: { id: Number(userData.user_id), username: userData.username },
    };
    setPending(next);
    submitted();
    try {
      const { data } = await axios.post(`${path}/replies`, { body }, config);
      setReplies(current => [{ ...next, id: data.id }, ...current.filter(item => item.id !== data.id)]);
    } catch {
      restore();
      toast('reply failed');
    } finally {
      setPending(undefined);
      sending.current = false;
    }
  }

  return { save, reply, pending };
}
