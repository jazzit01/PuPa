import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Text, TouchableOpacity } from '../design/primitives';
import { useTheme } from '../design/Theme';
import { space, radius } from '../design/tokens';
import { useReducedMotion } from '../hooks/useReducedMotion';

export type Poll = { is_duel?: boolean; question?: string; options: string[]; counts: number[] | null; total: number; my_vote: number | null };
function Bar({ value }: { value: number }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const width = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) { width.setValue(value); return; }
    const animation = Animated.timing(width, { toValue: value, duration: 280, useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [reduced, value, width]);
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFillObject, {
    width: width.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }),
    backgroundColor: colors.accent, opacity: .22,
  }]} />;
}

export default function PostPollCard({ id, poll }: { id: number; poll: Poll }) {
  const { colors } = useTheme();
  const { userToken } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState(poll);
  const pending = useRef(false);
  useEffect(() => { setCurrent(previous => previous.my_vote !== null && poll.my_vote === null ? previous : poll); }, [poll]);
  async function vote(index: number) {
    if (pending.current || current.my_vote !== null) return;
    pending.current = true;
    try {
      const { data } = await axios.post<Poll>(`${API_URL}/posts/${id}/vote`, { option_index: index },
        { headers: { Authorization: `Bearer ${userToken}` } });
      setCurrent(data);
    } catch { toast('vote unavailable'); }
    finally { pending.current = false; }
  }
  return <View style={{ paddingHorizontal: space.gutter, gap: space.xs }}>
    {current.question && <Text style={{ fontWeight: '700' }}>{current.question}</Text>}
    {current.is_duel && <Text style={{ color: colors.link, fontWeight: '700' }}>Duel</Text>}
    <View style={{ flexDirection: current.is_duel ? 'row' : 'column', gap: space.xs }}>
    {current.options.map((option, index) => {
      const percent = current.counts ? Math.round((current.counts[index] / Math.max(1, current.total)) * 100) : 0;
      return <TouchableOpacity key={option} onPress={() => void vote(index)}
        accessibilityState={{ selected: current.my_vote === index }} disabled={current.my_vote !== null}
        style={{ flex: current.is_duel ? 1 : undefined, backgroundColor: colors.raised, opacity: 1, overflow: 'hidden', borderRadius: radius.control, paddingHorizontal: space.md }}>
        {current.counts && <Bar value={percent} />}
        <Text>{option}{current.counts ? ` · ${percent}%` : ''}</Text>
      </TouchableOpacity>;
    })}
    </View>
    <Text style={{ color: colors.muted }}>{current.total} {current.total === 1 ? 'vote' : 'votes'}</Text>
  </View>;
}
