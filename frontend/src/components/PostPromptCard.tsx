import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, Text, TextInput, TouchableOpacity } from '../design/primitives';
import { useTheme } from '../design/Theme';
import { radius, space, typography } from '../design/tokens';

type Rating = { kind: 'rate'; question: string; average: number | null; total: number; my_rating: number | null };
type Ask = { kind: 'ask'; question: string; my_answer: string | null; answers: { user_id: number; username: string; content: string }[] };
export type PostPrompt = Rating | Ask;

function RatingSlider({ value, onChange, onCommit, disabled }: {
  value: number; onChange: (score: number) => void; onCommit: (score: number) => void; disabled: boolean;
}) {
  const { colors } = useTheme();
  const start = useRef({ x: 0, offset: 0, width: 1 });
  const scoreAt = (event: GestureResponderEvent) => {
    const position = start.current.offset + event.nativeEvent.pageX - start.current.x;
    return Math.max(1, Math.min(10, Math.round(position / start.current.width * 9) + 1));
  };
  return <View accessible accessibilityRole="adjustable" accessibilityLabel="Rate from 1 to 10"
    accessibilityState={{ disabled }} accessibilityValue={{ min: 1, max: 10, now: value }}
    accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
    onAccessibilityAction={event => {
      if (disabled) return;
      const next = Math.max(1, Math.min(10, value + (event.nativeEvent.actionName === 'increment' ? 1 : -1)));
      onChange(next); onCommit(next);
    }}
    onLayout={event => { start.current.width = Math.max(1, event.nativeEvent.layout.width); }}
    onStartShouldSetResponder={() => !disabled}
    onResponderGrant={event => {
      start.current.x = event.nativeEvent.pageX;
      start.current.offset = event.nativeEvent.locationX;
      onChange(scoreAt(event));
    }}
    onResponderMove={event => onChange(scoreAt(event))}
    onResponderRelease={event => { const score = scoreAt(event); onChange(score); onCommit(score); }}
    onResponderTerminate={() => onChange(value)}
    style={styles.slider}>
    <View pointerEvents="none" style={[styles.track, { backgroundColor: colors.line }]}>
      <View style={{ height: '100%', width: `${(value - 1) / 9 * 100}%`, backgroundColor: colors.accent, borderRadius: radius.round }} />
    </View>
    <View pointerEvents="none" style={[styles.thumb, { left: `${(value - 1) / 9 * 100}%`, backgroundColor: colors.accent, borderColor: colors.surface }]} />
  </View>;
}

export default function PostPromptCard({ id, prompt }: { id: number; prompt: PostPrompt }) {
  const { colors } = useTheme();
  const { userToken } = useAuth();
  const navigation = useNavigation<any>();
  const toast = useToast();
  const [current, setCurrent] = useState(prompt);
  const [rating, setRating] = useState(prompt.kind === 'rate' ? prompt.my_rating ?? 5 : 5);
  const [answer, setAnswer] = useState(prompt.kind === 'ask' ? prompt.my_answer ?? '' : '');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);

  useEffect(() => {
    if (pending.current) return;
    setCurrent(previous => {
      if (previous.kind === 'rate' && previous.my_rating !== null && prompt.kind === 'rate' && prompt.my_rating === null) return previous;
      if (previous.kind === 'ask' && previous.my_answer && prompt.kind === 'ask' && !prompt.my_answer) return previous;
      return prompt;
    });
  }, [prompt]);

  const submit = async (score?: number) => {
    if (pending.current) return;
    const isRate = score !== undefined;
    if (!isRate && !answer.trim()) return;
    pending.current = true;
    setBusy(true);
    try {
      const { data } = await axios.post<PostPrompt>(
        `${API_URL}/posts/${id}/${isRate ? 'rate' : 'answers'}`, isRate ? { score } : { content: answer.trim() },
        { headers: { Authorization: `Bearer ${userToken}` } },
      );
      setCurrent(data);
      if (data.kind === 'rate' && data.my_rating !== null) setRating(data.my_rating);
      if (data.kind === 'ask') setAnswer(data.my_answer ?? '');
    } catch {
      if (current.kind === 'rate') setRating(current.my_rating ?? 5);
      toast(isRate ? 'rating failed' : 'answer failed');
    } finally { pending.current = false; setBusy(false); }
  };

  return <View style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}>
    <Text style={{ ...typography.label, color: colors.link }}>{current.kind === 'rate' ? 'Rate' : 'Ask'}</Text>
    <Text style={typography.section}>{current.question}</Text>
    {current.kind === 'rate' ? <>
      <RatingSlider value={rating} onChange={setRating} onCommit={score => void submit(score)} disabled={busy} />
      <View style={styles.row}><Text>1</Text><Text style={{ fontVariant: ['tabular-nums'] }}>{rating}/10</Text><Text>10</Text></View>
      <Button title="Rate" secondary busy={busy} onPress={() => void submit(rating)} />
      <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>
        {current.average !== null ? `${current.average}/10 · ` : ''}{current.total} {current.total === 1 ? 'rating' : 'ratings'}
      </Text>
    </> : <>
      {current.answers.length > 0 && <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.sm }}>
        {current.answers.map(item => <View key={item.user_id} style={[styles.answer, { backgroundColor: colors.surface }]}>
          <TouchableOpacity onPress={() => navigation.navigate('UserProfile', { userId: item.user_id })}>
            <Text style={typography.label}>@{item.username}</Text>
          </TouchableOpacity>
          <Text>{item.content}</Text>
        </View>)}
      </ScrollView>}
      <TextInput placeholder="Your answer" maxLength={600} multiline value={answer} onChangeText={setAnswer} />
      <Button title={current.my_answer ? 'Update answer' : 'Answer'} secondary busy={busy}
        disabled={!answer.trim() || current.my_answer === answer.trim()} onPress={() => void submit()} />
    </>}
  </View>;
}

const styles = StyleSheet.create({
  card: { marginHorizontal: space.gutter, padding: space.md, gap: space.sm, borderRadius: radius.control, borderWidth: 1 },
  slider: { height: 48, justifyContent: 'center', marginHorizontal: 11 },
  track: { height: 6, borderRadius: radius.round },
  thumb: { position: 'absolute', width: 22, height: 22, borderRadius: 11, borderWidth: 2, marginLeft: -11 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  answer: { paddingHorizontal: space.md, paddingBottom: space.md, borderRadius: radius.control, width: 192 },
});
