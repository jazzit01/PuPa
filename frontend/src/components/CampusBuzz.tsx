import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../design/Theme';
import { Button, Text } from '../design/primitives';
import { space, typography } from '../design/tokens';
import { useReducedMotion } from '../hooks/useReducedMotion';

type Campus = { campus_id: number; name: string; buzz_score: number; rank: number; rank_delta: number | null };
type Buzz = { leader: Campus | null; badge_text: string | null; leaderboard: Campus[] };

export default function CampusBuzz() {
  const { colors, dark } = useTheme();
  const { userToken } = useAuth();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const [data, setData] = useState<Buzz>();
  const [visible, setVisible] = useState(false);
  const [sheet, setSheet] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(1)).current;
  const leader = useRef<number | undefined>(undefined);
  const pressed = useRef(false);
  const remaining = useRef(2200);
  const startedAt = useRef<number | null>(null);
  const hide = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const dismiss = useCallback(() => {
    clearTimeout(hide.current);
    startedAt.current = null;
    Animated.timing(progress, { toValue: 0, duration: reduced ? 0 : 180, useNativeDriver: true })
      .start(({ finished }) => { if (finished) setVisible(false); });
  }, [progress, reduced]);

  const schedule = useCallback(() => {
    clearTimeout(hide.current);
    if (!pressed.current) {
      startedAt.current = Date.now();
      hide.current = setTimeout(dismiss, remaining.current);
    }
  }, [dismiss]);

  useEffect(() => {
    if (!focused || !userToken) return;
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const response = await axios.get<Buzz>(API_URL + '/campus/buzz', {
          headers: { Authorization: `Bearer ${userToken}` }, signal: controller.signal, timeout: 10000,
        });
        if (controller.signal.aborted) return;
        const next = response.data.leader?.campus_id;
        setData(response.data);
        if (next && next !== leader.current) {
          clearTimeout(hide.current);
          remaining.current = 2200;
          startedAt.current = null;
          setVisible(true);
          progress.setValue(0);
          Animated.timing(progress, { toValue: 1, duration: reduced ? 0 : 200, useNativeDriver: true })
            .start(({ finished }) => { if (finished) schedule(); });
        } else if (!next) dismiss();
        leader.current = next;
      } catch { /* A transient leaderboard failure leaves the feed available. */ }
    };
    void refresh();
    const interval = setInterval(() => void refresh(), 60000);
    return () => {
      controller.abort();
      clearInterval(interval);
      clearTimeout(hide.current);
      progress.stopAnimation();
      pressed.current = false;
      setVisible(false);
    };
  }, [focused, userToken, reduced, progress, schedule, dismiss]);

  useEffect(() => {
    if (!visible || reduced) return;
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 0.35, duration: 480, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 480, useNativeDriver: true }),
    ]));
    animation.start();
    return () => { animation.stop(); pulse.setValue(1); };
  }, [pulse, reduced, visible]);

  return <>
    {visible && !!data?.badge_text && <View pointerEvents="box-none" style={styles.overlay}>
      <Animated.View style={{ opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }] }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${data.badge_text}, Campus Buzz leaderboard`}
          onPressIn={() => {
            pressed.current = true;
            clearTimeout(hide.current);
            if (startedAt.current !== null) remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt.current));
            startedAt.current = null;
          }}
          onPressOut={() => { pressed.current = false; schedule(); }} onPress={() => { dismiss(); setSheet(true); }}
          style={[styles.pill, { backgroundColor: dark ? colors.raised : '#F0FDFA', borderColor: colors.accent }]}>
          <Animated.View style={[styles.dot, { backgroundColor: colors.accent, opacity: pulse }]} />
          <Text numberOfLines={1} style={typography.label}>{data.badge_text}</Text>
        </Pressable>
      </Animated.View>
    </View>}
    <Modal transparent visible={sheet} animationType={reduced ? 'none' : 'slide'} onRequestClose={() => setSheet(false)}>
      <View style={[styles.scrim, { backgroundColor: colors.overlay }]}>
        <Pressable accessibilityLabel="Close leaderboard" style={StyleSheet.absoluteFill} onPress={() => setSheet(false)} />
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <Text accessibilityRole="header" style={typography.title}>Campus Buzz</Text>
          <ScrollView>
            {data?.leaderboard.map(campus => <View key={campus.campus_id} style={[styles.row, { borderBottomColor: colors.line }]}>
              <Text style={{ color: colors.link, minWidth: 32 }}>#{campus.rank}</Text>
              <Text style={{ flex: 1 }}>{campus.name}</Text>
              <Text style={{ fontVariant: ['tabular-nums'] }}>{campus.buzz_score}{campus.rank_delta ? `  ${campus.rank_delta > 0 ? '↑' : '↓'}${Math.abs(campus.rank_delta)}` : ''}</Text>
            </View>)}
          </ScrollView>
          <Button title="Done" onPress={() => setSheet(false)} />
        </View>
      </View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 57, left: 0, right: 0, zIndex: 20, alignItems: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, paddingHorizontal: space.gutter, borderWidth: 1, borderRadius: 999 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  scrim: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '75%', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: space.lg, gap: space.md },
  row: { flexDirection: 'row', gap: space.sm, paddingVertical: space.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
