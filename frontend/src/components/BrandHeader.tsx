import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Bell, MessagesSquare } from 'lucide-react-native';
import { useUnread } from '../context/UnreadContext';
import { Text, TouchableOpacity } from '../design/primitives';
import { useTheme } from '../design/Theme';
import { radius, space } from '../design/tokens';

export default function BrandHeader() {
  const { colors } = useTheme();
  const { unreadNotif, unreadChat } = useUnread();
  const navigation = useNavigation<any>();
  return <View style={styles.row}>
    <View style={styles.brand}><Text accessibilityRole="header" accessibilityLabel="WSON." style={styles.wordmark}>WSON</Text>
      <View style={[styles.brandDot, { backgroundColor: colors.accent }]} /></View>
    {([
      ['Activity notifications', 'Notifications', Bell, unreadNotif],
      ['Chats', 'Inbox', MessagesSquare, unreadChat],
    ] as const).map(([label, route, Icon, count]) => <TouchableOpacity key={route} accessibilityLabel={label}
      accessibilityHint={count ? `${count} unread` : undefined} style={styles.button} onPress={() => navigation.navigate(route)}>
      <Icon size={22} color={colors.text} strokeWidth={1.9} />
      {count > 0 && <View style={[styles.badge, { backgroundColor: colors.accent, borderColor: colors.surface }]}>
        <Text style={styles.badgeText}>{count > 99 ? '99+' : count}</Text>
      </View>}
    </TouchableOpacity>)}
  </View>;
}

const styles = StyleSheet.create({
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingLeft: space.gutter, paddingRight: space.sm },
  brand: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2 },
  brandDot: { width: 6, height: 6, borderRadius: 3, marginTop: 17 },
  wordmark: { fontSize: 30, fontWeight: '900', letterSpacing: -1.5, lineHeight: 36 },
  button: { alignItems: 'center' },
  badge: { position: 'absolute', top: 3, right: 1, minWidth: 18, paddingHorizontal: 3, borderWidth: 1, borderRadius: radius.round, alignItems: 'center' },
  badgeText: { color: '#fff', fontSize: 10, lineHeight: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
