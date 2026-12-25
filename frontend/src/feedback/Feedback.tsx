import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, TouchableOpacity } from '../design/primitives';
import { useTheme } from '../design/Theme';
import { radius, sizes, space, typography } from '../design/tokens';
import { api } from '../api/client';
import { isOnline, subscribeConnectivity } from '../api/connectivity';
import { getBottomBarHeight, subscribeBottomBar } from './bottomInset';

export type ToastTone = 'info' | 'success' | 'error';
type Toast = { id: number; message: string; tone: ToastTone };
type FeedbackApi = { show: (message: string, tone?: ToastTone) => void };

const FeedbackContext = createContext<FeedbackApi>({ show: () => {} });

/** Non-blocking feedback ("Saved", "Couldn't repost") that never interrupts what the user is doing. */
export const useToast = () => useContext(FeedbackContext);

function announce(message: string) {
  // Android reads the live region; iOS needs an explicit announcement.
  if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
}

function useBottomBarHeight() {
  const [barHeight, setBarHeight] = useState(getBottomBarHeight());
  useEffect(() => subscribeBottomBar(setBarHeight), []);
  return barHeight;
}

export function useConnectivity() {
  const [online, setOnline] = useState(isOnline());
  useEffect(() => subscribeConnectivity(setOnline), []);
  return online;
}

/**
 * Provides toasts and renders one bottom feedback stack: toast, offline notice and the free-host
 * wake-up message. Keeping them together means they never overlap each other.
 */
export function FeedbackProvider({ children, statusMessage }: { children: React.ReactNode; statusMessage?: string | null }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const barHeight = useBottomBarHeight();
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const online = useConnectivity();
  const [checking, setChecking] = useState(false);

  const dismiss = useCallback(() => { if (timer.current) clearTimeout(timer.current); setToast(null); }, []);
  const show = useCallback((message: string, tone: ToastTone = 'info') => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), message, tone });
    announce(message);
    timer.current = setTimeout(() => setToast(null), tone === 'error' ? 4500 : 2800);
  }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const probe = useCallback(async () => {
    setChecking(true);
    // Any answer, even an error status, proves reachability and clears the notice via the client.
    try { await api.get('/health/live', { retry: false, timeout: 8000 }); } catch { /* still offline */ }
    finally { setChecking(false); }
  }, []);

  // Coming back to the app is a natural moment to re-check.
  useEffect(() => {
    if (online) return;
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') probe(); });
    const interval = setInterval(probe, 20000);
    return () => { listener.remove(); clearInterval(interval); };
  }, [online, probe]);

  const value = useMemo(() => ({ show }), [show]);
  const toneColor = toast?.tone === 'error' ? colors.danger : toast?.tone === 'success' ? colors.success : colors.accent;
  const card = { backgroundColor: colors.raised, borderRadius: radius.control, paddingHorizontal: space.gutter, paddingVertical: space.md, borderWidth: 1, borderColor: colors.line, minHeight: sizes.control, justifyContent: 'center' as const };

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: space.gutter, right: space.gutter, bottom: (barHeight || insets.bottom) + space.gutter, gap: space.sm, zIndex: 1000, alignItems: 'center' }}>
        {toast && (
          <TouchableOpacity key={toast.id} testID="wson-toast" accessibilityRole="alert" accessibilityLiveRegion="polite" accessibilityHint="Dismisses this message"
            onPress={dismiss} style={[card, { borderLeftWidth: 4, borderLeftColor: toneColor, width: '100%', maxWidth: 480 }]}>
            <Text style={{ ...typography.label, color: colors.text }}>{toast.message}</Text>
          </TouchableOpacity>
        )}
        {!online && (
          <View testID="wson-offline" accessibilityLiveRegion="polite" style={[card, { flexDirection: 'row', alignItems: 'center', gap: space.md, width: '100%', maxWidth: 480 }]}>
            <Text style={{ ...typography.caption, color: colors.text, flex: 1 }}>You're offline or WSON can't be reached. What's loaded stays available.</Text>
            <TouchableOpacity disabled={checking} accessibilityLabel="Check connection again" onPress={probe} style={{ paddingHorizontal: space.sm, justifyContent: 'center' }}>
              <Text style={{ ...typography.label, color: colors.link }}>{checking ? 'Checking…' : 'Retry'}</Text>
            </TouchableOpacity>
          </View>
        )}
        {statusMessage && (
          <View pointerEvents="none" style={[card, { width: '100%', maxWidth: 480 }]}>
            <Text accessibilityLiveRegion="polite">{statusMessage}</Text>
          </View>
        )}
      </View>
    </FeedbackContext.Provider>
  );
}
