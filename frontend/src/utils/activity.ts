import axios from 'axios';
import { API_URL } from '../config';

export function recordView(token: string | null, kind: 'feed' | 'community' | 'opportunity' | 'business') {
  if (!token) return;
  void axios.post(`${API_URL}/users/me/activity`, { kind }, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 10000,
  }).catch(() => {});
}
