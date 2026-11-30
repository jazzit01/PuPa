import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../design/primitives';
import { useTheme } from '../design/Theme';
import { radius, space, typography } from '../design/tokens';

const ToastContext = createContext<(message: string) => void>(() => {});

export function ToastProvider({ children }: React.PropsWithChildren) {
  const [message, setMessage] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const show = useCallback((next: string) => {
    clearTimeout(timer.current);
    setMessage(next);
    timer.current = setTimeout(() => setMessage(''), 3200);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return <ToastContext.Provider value={show}>
    {children}
    {!!message && <View pointerEvents="none" style={{ position: 'absolute', top: insets.top + space.sm, alignSelf: 'center', zIndex: 2000, maxWidth: '90%', backgroundColor: colors.raised, borderColor: colors.line, borderWidth: 1, borderRadius: radius.round, paddingHorizontal: space.gutter, paddingVertical: space.sm }}>
      <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={typography.label}>{message}</Text>
    </View>}
  </ToastContext.Provider>;
}

export const useToast = () => useContext(ToastContext);
