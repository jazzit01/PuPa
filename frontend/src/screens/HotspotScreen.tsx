import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { LocateFixed, Ticket } from 'lucide-react-native';
import axios from 'axios';
import ShareDealButton from '../components/ShareDealButton';
import BrandHeader from '../components/BrandHeader';
import { useFeedLocation } from '../hooks/useFeedLocation';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';
import { SafeAreaView, Text, TouchableOpacity } from '../design/primitives';
import { useTheme } from '../design/Theme';
import { radius, space, typography } from '../design/tokens';
import type { FlashDeal } from './DealsScreen';

type Radar = { posts: { id: number; content: string | null; category: string }[];
  flash_deals: FlashDeal[]; deals: { id: number; title: string }[] };

export default function HotspotScreen() {
  const { colors } = useTheme();
  const { userToken } = useAuth();
  const navigation = useNavigation<any>();
  const { coordinates, locate } = useFeedLocation();
  const [tab, setTab] = useState<'vibes' | 'deals'>('vibes');
  const [data, setData] = useState<Radar>();
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const lat = coordinates?.latitude;
  const lng = coordinates?.longitude;
  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await axios.get<Radar>(`${API_URL}/hotspots/radar`, {
        params: { lat, lng }, headers: { Authorization: `Bearer ${userToken}` }, signal,
      });
      if (!signal?.aborted) { setData(response.data); setError(false); }
    } catch { if (!signal?.aborted) setError(true); }
  }, [lat, lng, userToken]);
  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    void load(controller.signal);
    const timer = setInterval(() => void load(controller.signal), 15000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [load]));

  return <SafeAreaView>
    <BrandHeader />
    <View style={styles.switcher}>
      {([['vibes', 'Live Vibes'], ['deals', 'Flash Deals']] as const).map(([key, label]) =>
        <TouchableOpacity key={key} accessibilityRole="tab" accessibilityState={{ selected: tab === key }}
          onPress={() => setTab(key)} style={[styles.pill, { backgroundColor: tab === key ? colors.accent : colors.raised }]}>
          <Text style={{ ...typography.label, color: tab === key ? colors.onAccent : colors.text }}>{label}</Text>
        </TouchableOpacity>)}
      <TouchableOpacity accessibilityLabel="Refresh nearby results" onPress={() => void locate(true)} style={styles.icon}>
        <LocateFixed size={20} color={colors.link} />
      </TouchableOpacity>
    </View>
    <TouchableOpacity accessibilityLabel="My QR Passes" onPress={() => navigation.navigate('Deals', { wallet: true })}
      style={styles.wallet}><Ticket size={20} color={colors.link} /><Text style={{ color: colors.link, fontWeight: '700' }}>My QR Passes</Text></TouchableOpacity>
    <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {
      setRefreshing(true); void load().finally(() => setRefreshing(false));
    }} />} contentContainerStyle={styles.list}>
      {error && <TouchableOpacity onPress={() => void load()}><Text>Retry Hotspot</Text></TouchableOpacity>}
      {!data && !error && <Text>Finding activity…</Text>}
      {tab === 'vibes' && data?.posts.map(post => <TouchableOpacity key={post.id}
        style={[styles.card, { backgroundColor: colors.raised }]} onPress={() => navigation.navigate('PostDetails', { postId: post.id })}>
        <Text numberOfLines={3}>{post.content || 'Media post'}</Text>
      </TouchableOpacity>)}
      {tab === 'vibes' && data && !data.posts.length && <Text>Quiet here</Text>}
      {tab === 'deals' && data?.flash_deals.map(deal => <View key={deal.id} style={[styles.card, { backgroundColor: colors.raised }]}>
        <TouchableOpacity onPress={() => navigation.navigate('Deals', { deal })}>
          <Text style={typography.section}>{deal.title}</Text>
          <Text style={{ color: colors.link }}>{deal.discount_label}</Text>
        </TouchableOpacity>
        <ShareDealButton deal={deal} />
      </View>)}
      {tab === 'deals' && data?.deals.map(deal => <TouchableOpacity key={deal.id}
        style={[styles.card, { backgroundColor: colors.raised }]} onPress={() => navigation.navigate('CommunityDetail', { entryId: deal.id })}>
        <Text>{deal.title}</Text>
      </TouchableOpacity>)}
      {tab === 'deals' && data && !data.deals.length && !data.flash_deals.length && <Text>No live deals</Text>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  switcher: { flexDirection: 'row', paddingHorizontal: space.gutter, gap: space.sm },
  pill: { flex: 1, borderRadius: radius.round, alignItems: 'center', paddingHorizontal: space.sm },
  icon: { alignItems: 'center' },
  wallet: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: space.sm, paddingHorizontal: space.gutter },
  list: { padding: space.gutter, gap: space.sm },
  card: { padding: space.gutter, borderRadius: 14, gap: space.xs, alignItems: 'flex-start' },
});
