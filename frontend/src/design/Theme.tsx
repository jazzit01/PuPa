import * as SystemUI from 'expo-system-ui';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { palettes, Palette } from './tokens';
type Preference = 'system' | 'light' | 'dark';
const Context = createContext({ colors: palettes.light as Palette, dark: false, preference: 'system' as Preference, setPreference: (_value: Preference) => {} });
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [preference, update] = useState<Preference>('system');
  const [restored, setRestored] = useState(false);
  useEffect(() => { let active = true; AsyncStorage.getItem('wson.appearance').then(value => {
    if (active && ['system', 'light', 'dark'].includes(value || '')) update(value as Preference);
  }).catch(() => {}).finally(() => { if (active) setRestored(true); }); return () => { active = false; }; }, []);
  useEffect(() => { if (restored) AsyncStorage.setItem('wson.appearance', preference).catch(() => {}); }, [preference, restored]);
  const dark = preference === 'system' ? system === 'dark' : preference === 'dark';
  const value = useMemo(() => ({ colors: palettes[dark ? 'dark' : 'light'] as Palette, dark, preference, setPreference: update }), [dark, preference]);
  useEffect(() => { SystemUI.setBackgroundColorAsync(value.colors.background).catch(() => {}); }, [value.colors.background]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useTheme = () => useContext(Context);
export function useStyles<T>(factory: (colors: Palette) => T): T {
  const { colors } = useTheme();
  return useMemo(() => factory(colors), [factory, colors]);
}
