import React, { createContext, useContext } from 'react';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { Text as NativeText, TextInput as NativeInput, TouchableOpacity as NativeTouch, TextProps, TextInputProps, TouchableOpacityProps, View, ActivityIndicator, ViewProps, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { SafeAreaView as SafeArea, SafeAreaViewProps } from 'react-native-safe-area-context';
import { Icon as Ionicons } from './Icon';
import { useTheme } from './Theme';
import { layout, radius, space, typography, sizes, screenEdges, controlMinimums, textLineHeight } from './tokens';
const TextAncestor = createContext(false);
export function Text({ style, ...props }: TextProps) {
  const nested = useContext(TextAncestor);
  const flat = StyleSheet.flatten(style);
  const fontSize = flat?.fontSize ?? typography.body.fontSize;
  const { colors } = useTheme();
  return <TextAncestor.Provider value={true}><NativeText {...props} style={[!nested && { color: colors.text, fontSize, lineHeight: flat?.lineHeight ?? textLineHeight(fontSize) }, { flexShrink: 1 }, style]} /></TextAncestor.Provider>;
}
export const TextInput = React.forwardRef<NativeInput, TextInputProps>(function TextInput({ style, ...props }, ref) {
  const { colors } = useTheme();
  return <NativeInput ref={ref} placeholderTextColor={colors.muted} selectionColor={colors.accent} accessibilityLabel={props.accessibilityLabel || props.placeholder} {...props} style={[{ color: colors.text, fontSize: typography.body.fontSize, minHeight: layout.touch, textAlignVertical: props.multiline ? 'top' : 'center' }, style, { minHeight: controlMinimums(StyleSheet.flatten(style)).minHeight }]} />;
});
export function TouchableOpacity({ style, ...props }: TouchableOpacityProps) {
  return <NativeTouch accessibilityRole="button" aria-checked={props.accessibilityState?.checked} aria-selected={props.accessibilityState?.selected} aria-expanded={props.accessibilityState?.expanded} aria-valuetext={props.accessibilityValue?.text} aria-busy={props.accessibilityState?.busy} aria-disabled={props.disabled || props.accessibilityState?.disabled} {...props} style={[{ minHeight: layout.touch, minWidth: layout.touch, justifyContent: 'center' }, style, controlMinimums(StyleSheet.flatten(style)), props.disabled && { opacity: .45 }]} />;
}
export function SafeAreaView({ style, ...props }: SafeAreaViewProps) {
  const tabBarHeight = useContext(BottomTabBarHeightContext);
  const { colors } = useTheme();
  return <SafeArea {...props} edges={props.edges ?? screenEdges(tabBarHeight !== undefined)} style={[{ flex: 1, backgroundColor: colors.background, width: '100%', maxWidth: layout.contentWidth, alignSelf: 'center' }, style]} />;
}
export function Button({ title, onPress, busy, disabled, secondary = false }: { title: string; onPress: () => void; busy?: boolean; disabled?: boolean; secondary?: boolean }) {
  const { colors } = useTheme();
  return <TouchableOpacity onPress={onPress} disabled={disabled || busy} accessibilityState={{ disabled: !!disabled || !!busy, busy }} style={{ paddingHorizontal: space.gutter, minHeight: secondary ? sizes.control : sizes.submit, borderRadius: radius.round, alignItems: 'center', backgroundColor: secondary ? colors.raised : colors.accent }}>
    {busy ? <ActivityIndicator color={secondary ? colors.accent : colors.onAccent} /> : <Text style={{ ...typography.label, color: secondary ? colors.text : colors.onAccent }}>{title}</Text>}
  </TouchableOpacity>;
}
export function IconButton({ label, icon, onPress }: { label: string; icon: React.ComponentProps<typeof Ionicons>['name']; onPress: () => void }) {
  const { colors } = useTheme();
  return <TouchableOpacity accessibilityLabel={label} onPress={onPress} style={{ alignItems: 'center' }}><Ionicons name={icon} size={sizes.icon} color={colors.text} /></TouchableOpacity>;
}
export function ScreenHeader({ title, onBack, action }: { title: string; onBack?: () => void; action?: React.ReactNode }) {
  const { colors } = useTheme();
  return <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line, paddingHorizontal: space.sm, minHeight: sizes.header, gap: space.sm }}>
    {onBack && <IconButton label="Go back" icon="arrow-back" onPress={onBack} />}
    <Text accessibilityRole="header" style={{ ...typography.title, fontWeight: '800', letterSpacing: -.4, flex: 1, paddingHorizontal: space.sm }}>{title}</Text>{action}
  </View>;
}
export function Avatar({ name, size = sizes.avatar.feed }: { name: string; size?: number }) {
  const { colors } = useTheme();
  return <View accessibilityLabel={name} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.link, fontWeight: '600' }}>{name.slice(0, 1).toUpperCase()}</Text></View>;
}
export function StateView({ title, message, retry, loading = false }: { title: string; message?: string; retry?: () => void; loading?: boolean }) {
  const { colors } = useTheme();
  return <View accessibilityLiveRegion="polite" style={{ padding: space.lg, gap: space.md, alignItems: 'center' }}>
    {loading && <ActivityIndicator color={colors.accent} />}
    <Text style={typography.heading}>{title}</Text>{message && <Text style={{ ...typography.body, color: colors.muted, textAlign: 'center' }}>{message}</Text>}
    {retry && <Button title="Retry" secondary onPress={retry} />}
  </View>;
}
export function Skeleton({ style, ...props }: ViewProps) {
  const { colors } = useTheme();
  return <View accessibilityLabel="Loading content" {...props} style={[{ height: 16, borderRadius: radius.small, backgroundColor: colors.raised, margin: space.sm }, style]} />;
}

/** Form/list screens keep their own scroll container inside one keyboard-safe frame. */
export function KeyboardScreen({ children }: { children: React.ReactNode }) {
  return <SafeAreaView><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>{children}</KeyboardAvoidingView></SafeAreaView>;
}
