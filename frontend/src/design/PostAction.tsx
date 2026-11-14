import React from 'react';
import { View } from 'react-native';
import { Text, TouchableOpacity } from './primitives';
import { compactCount, sizes, typography, feedLayout } from './tokens';
import { useTheme } from './Theme';
/** Fixed icon baseline; counters never force the save action onto an accidental second row. */
export default function PostAction({ label, icon, onPress, onLongPress, count, columns }: {
  label: string; icon: React.ReactNode; onPress: () => void; onLongPress?: () => void; count?: number; columns: number;
}) {
  const { colors } = useTheme();
  return <TouchableOpacity accessibilityLabel={label} accessibilityHint={count === undefined ? undefined : `${count} interactions`} accessibilityValue={count === undefined ? undefined : { text: String(count) }} onPress={onPress} onLongPress={onLongPress}
    style={{ width: `${Math.floor(10000 / columns) / 100}%`, minHeight: feedLayout.actionHeight, paddingVertical: feedLayout.actionInset, alignItems: 'center', justifyContent: 'flex-start', gap: feedLayout.actionGap }}>
    <View testID="post-action-icon" style={{ width: sizes.icon, height: sizes.icon, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
    {count !== undefined && <Text testID="post-action-count" accessible={false} importantForAccessibility="no" style={{ ...typography.caption, color: colors.muted, textAlign: 'center', width: '100%', fontVariant: ['tabular-nums'] }}>{count ? compactCount(count) : ''}</Text>}
  </TouchableOpacity>;
}
