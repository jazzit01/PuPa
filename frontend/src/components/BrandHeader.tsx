import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Bell, GraduationCap, MapPin } from 'lucide-react-native';
import { useUnread } from '../context/UnreadContext';
import { useFeedLocation } from '../hooks/useFeedLocation';
import { Text, TouchableOpacity } from '../design/primitives';
import { useTheme } from '../design/Theme';
import { radius, space, typography } from '../design/tokens';

export default function BrandHeader({ location }: { location?: ReturnType<typeof useFeedLocation> }) {
  const fallback = useFeedLocation(!location);
  const { area, campus, coordinates, locate } = location ?? fallback;
  const { colors } = useTheme();
  const { unreadNotif } = useUnread();
  const navigation = useNavigation<any>();
  const place = area || campus || (coordinates ? 'near you' : 'set location');
  const Icon = !area && campus ? GraduationCap : MapPin;
  return <View style={styles.row}>
    <View style={styles.brand}><Text accessibilityRole="header" style={styles.wordmark}>WSON</Text>
      <View style={[styles.brandDot, { backgroundColor: colors.accent }]} /></View>
    <TouchableOpacity accessibilityLabel={`Location: ${place}`} onPress={() => void locate(true)} style={styles.placeButton}>
      <View testID="feed-location" style={[styles.pill, { backgroundColor: colors.raised, borderColor: colors.line }]}>
        <Icon size={15} color={colors.link} />
        <Text numberOfLines={1} style={[typography.caption, { flexShrink: 1, fontWeight: '700' }]}>{place}</Text>
      </View>
    </TouchableOpacity>
    <TouchableOpacity accessibilityLabel="Activity notifications" accessibilityHint={unreadNotif ? 'Unread activity' : undefined} style={styles.bell}
      onPress={() => navigation.navigate('Notifications')}>
      <View><Bell size={22} color={colors.text} strokeWidth={1.9} />
        {!!unreadNotif && <View style={[styles.dot, { backgroundColor: colors.badge, borderColor: colors.surface }]} />}
      </View>
    </TouchableOpacity>
  </View>;
}

const styles = StyleSheet.create({
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingLeft: space.gutter, paddingRight: space.sm, gap: space.xs },
  brand: { flex: 1, flexDirection: 'row', alignItems: 'center', minWidth: 0, gap: 2 },
  brandDot: { width: 6, height: 6, borderRadius: 3, marginTop: 17 },
  wordmark: { fontSize: 30, fontWeight: '900', letterSpacing: -1.5, lineHeight: 36 },
  placeButton: { flexShrink: 1, maxWidth: '50%' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, paddingVertical: 6, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.round },
  bell: { alignItems: 'center' },
  dot: { position: 'absolute', top: 0, right: 0, width: 9, height: 9, borderWidth: 1, borderRadius: 5 },
});
