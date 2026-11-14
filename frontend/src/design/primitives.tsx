import React from 'react';
import { Text as NativeText, TextInput as NativeInput, TouchableOpacity as NativeTouch, TextProps, TextInputProps, TouchableOpacityProps, View, ActivityIndicator, ViewProps, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView as SafeArea, SafeAreaViewProps } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from './Theme';
import { layout, radius, space, typography } from './tokens';
export function Text({ style, ...props }: TextProps) {
  const { colors } = useTheme();
  return <NativeText {...props} style={[{ color: colors.text, flexShrink: 1 }, style]} />;
}
export function TextInput({ style, ...props }: TextInputProps) {
  const { colors } = useTheme();
  return <NativeInput placeholderTextColor={colors.muted} selectionColor={colors.accent} accessibilityLabel={props.accessibilityLabel || props.placeholder} {...props} style={[{ color: colors.text, fontSize: 16, minHeight: layout.touch, textAlignVertical: props.multiline ? 'top' : 'center' }, style]} />;
}
export function TouchableOpacity({ style, ...props }: TouchableOpacityProps) {
  return <NativeTouch accessibilityRole="button" aria-checked={props.accessibilityState?.checked} aria-selected={props.accessibilityState?.selected} aria-expanded={props.accessibilityState?.expanded} aria-busy={props.accessibilityState?.busy} aria-disabled={props.disabled || props.accessibilityState?.disabled} {...props} style={[{ minHeight: layout.touch, minWidth: layout.touch, justifyContent: 'center' }, style, props.disabled && { opacity: .45 }]} />;
}
export function SafeAreaView({ style, ...props }: SafeAreaViewProps) {
  const { colors } = useTheme();
  return <SafeArea edges={['top', 'left', 'right']} {...props} style={[{ flex: 1, backgroundColor: colors.background, width: '100%', maxWidth: layout.contentWidth, alignSelf: 'center' }, style]} />;
}
export function Button({ title, onPress, busy, disabled, secondary = false }: { title: string; onPress: () => void; busy?: boolean; disabled?: boolean; secondary?: boolean }) {
  const { colors } = useTheme();
  return <TouchableOpacity onPress={onPress} disabled={disabled || busy} accessibilityState={{ disabled: !!disabled || !!busy, busy }} style={{ paddingHorizontal: space.gutter, borderRadius: radius.control, alignItems: 'center', backgroundColor: secondary ? colors.raised : colors.accent }}>
    {busy ? <ActivityIndicator color={secondary ? colors.accent : colors.onAccent} /> : <Text style={{ ...typography.label, color: secondary ? colors.text : colors.onAccent }}>{title}</Text>}
  </TouchableOpacity>;
}
export function IconButton({ label, icon, onPress }: { label: string; icon: React.ComponentProps<typeof Ionicons>['name']; onPress: () => void }) {
  const { colors } = useTheme();
  return <TouchableOpacity accessibilityLabel={label} onPress={onPress} style={{ alignItems: 'center' }}><Ionicons name={icon} size={24} color={colors.text} /></TouchableOpacity>;
}
export function ScreenHeader({ title, onBack, action }: { title: string; onBack?: () => void; action?: React.ReactNode }) {
  const { colors } = useTheme();
  return <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: colors.line, paddingHorizontal: space.sm, minHeight: 56, gap: space.sm }}>
    {onBack && <IconButton label="Go back" icon="arrow-back" onPress={onBack} />}
    <Text accessibilityRole="header" style={{ ...typography.heading, flex: 1, paddingHorizontal: space.sm }}>{title}</Text>{action}
  </View>;
}
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const { colors } = useTheme();
  return <View accessibilityLabel={name} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.accent, fontWeight: '600' }}>{name.slice(0, 1).toUpperCase()}</Text></View>;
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
