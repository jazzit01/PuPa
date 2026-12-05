import React, { useCallback, useRef, useState } from 'react';
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { LocateFixed, Ticket } from 'lucide-react-native';
import axios from 'axios';
import BrandHeader from '../components/BrandHeader';
import NativeMap, { Circle, Marker, MAP_SELECTION_AVAILABLE } from '../components/NativeMap';
import ShareDealButton from '../components/ShareDealButton';
import { useFeedLocation } from '../hooks/useFeedLocation';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_URL } from '../config';
import { Button, SafeAreaView, Text, TouchableOpacity } from '../design/primitives';
import { useTheme } from '../design/Theme';
import { radius, space, typography } from '../design/tokens';
import { DealPassCard, dealError, type FlashDeal, type Pass } from './DealsScreen';

type Zone = { id: string; lat: number; lng: number; active_count: number };
type MapDeal = FlashDeal & { latitude: number; longitude: number };
type Radar = { center: { lat: number; lng: number } | null; clusters: Zone[];
  posts: { id: number; content: string | null }[]; flash_deals: MapDeal[]; deals: { id: number; title: string }[] };
const filters = [['all', 'All'], ['zones', 'Hotzones'], ['deals', 'Deals']] as const;
const mapStyle = [
  { elementType: 'geometry', stylers: [{ color: '#F8FAFC' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#CDEDEA' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#DCF3E9' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#64748B' }] },
];

const darkMapStyle = [
  { elementType: 'geometry', stylers: [{ color: '#0F172A' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#1E293B' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0C333B' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#103A37' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#CBD5E1' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0F172A' }] },
];

export default function HotspotScreen() {
  const { colors, dark } = useTheme();
  const { userToken } = useAuth();
  const toast = useToast();
  const navigation = useNavigation<any>();
  const { coordinates, locate } = useFeedLocation();
  const [filter, setFilter] = useState<(typeof filters)[number][0]>('all');
  const [data, setData] = useState<Radar>();
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<MapDeal>();
  const [passes, setPasses] = useState<Record<number, Pass>>({});
  const claiming = useRef(new Set<number>());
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

  const grabPass = async (deal: MapDeal) => {
    if (claiming.current.has(deal.id)) return;
    claiming.current.add(deal.id);
    const pending = { deal_id: deal.id, title: deal.title, discount_label: deal.discount_label, expires_at: deal.expires_at, pending: true };
    setPasses(current => ({ ...current, [deal.id]: pending }));
    try {
      const { data: pass } = await axios.post<Pass>(`${API_URL}/deals/${deal.id}/claim`, undefined, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      setPasses(current => ({ ...current, [deal.id]: pass }));
      void load();
    } catch (error) {
      setPasses(current => { const next = { ...current }; delete next[deal.id]; return next; });
      toast(dealError(error, 'pass unavailable'));
    } finally { claiming.current.delete(deal.id); }
  };

  const zones = filter === 'deals' ? [] : data?.clusters ?? [];
  const offers = filter === 'zones' ? [] : data?.flash_deals ?? [];
  const center = data?.center;
  const pass = selected ? passes[selected.id] : undefined;
  const showMap = !!center && MAP_SELECTION_AVAILABLE;
  const controls = <View pointerEvents="box-none" style={showMap ? styles.floating : undefined}>
    <BrandHeader />
    <View style={styles.switcher}>
      {filters.map(([key, label]) => <TouchableOpacity key={key} accessibilityRole="tab" accessibilityState={{ selected: filter === key }}
        onPress={() => setFilter(key)} style={[styles.pill, { backgroundColor: filter === key ? colors.accent : colors.raised }]}>
        <Text style={{ ...typography.label, color: filter === key ? colors.onAccent : colors.text }}>{label}</Text>
      </TouchableOpacity>)}
      {!showMap && <TouchableOpacity accessibilityLabel="Refresh nearby results" onPress={() => void locate(true)} style={styles.icon}>
        <LocateFixed size={19} color={colors.link} /></TouchableOpacity>}
      <TouchableOpacity accessibilityLabel="My Passes" onPress={() => navigation.navigate('Deals', { wallet: true })} style={styles.icon}>
        <Ticket size={21} color={colors.link} />
      </TouchableOpacity>
    </View>
  </View>;
  return <SafeAreaView>
    {!showMap && controls}
    <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {
      setRefreshing(true); void load().finally(() => setRefreshing(false));
    }} />} contentContainerStyle={styles.list}>
      {center && showMap && <View style={styles.mapFrame}>
        <NativeMap key={`${center.lat}:${center.lng}:${dark}`} style={styles.map} initialRegion={{
          latitude: center.lat, longitude: center.lng, latitudeDelta: .09, longitudeDelta: .09,
        }} customMapStyle={dark ? darkMapStyle : mapStyle} userInterfaceStyle={dark ? 'dark' : 'light'}
          showsPointsOfInterest showsCompass={false} toolbarEnabled={false} pitchEnabled={false} rotateEnabled={false}>
          {zones.map(zone => <React.Fragment key={zone.id}>
            <Circle center={{ latitude: zone.lat, longitude: zone.lng }} radius={650} fillColor={colors.accent + '24'} strokeColor={colors.accent + '59'} />
            <Circle center={{ latitude: zone.lat, longitude: zone.lng }} radius={290} fillColor={colors.accent + '55'} strokeColor={colors.accent} />
            <Marker coordinate={{ latitude: zone.lat, longitude: zone.lng }} title={`${zone.active_count} Buzzing`} anchor={{ x: .5, y: .5 }}>
              <View collapsable={false} style={[styles.mapLabel, { backgroundColor: colors.surface, borderColor: colors.accent }]}>
                <Text style={{ ...typography.caption, color: colors.link, fontWeight: '700' }}>{zone.active_count} Buzzing</Text>
              </View>
            </Marker>
          </React.Fragment>)}
          {offers.map(deal => <Marker key={deal.id} coordinate={{ latitude: deal.latitude, longitude: deal.longitude }}
            title={`${deal.title} · ${deal.discount_label}`} description={deal.is_boosted ? 'Promoted partner' : undefined}
            zIndex={deal.is_boosted ? 2 : 1} onPress={() => setSelected(deal)} pinColor={colors.accent}>
            {deal.is_boosted && <View collapsable={false} style={[styles.mapLabel, { backgroundColor: colors.accent, borderColor: colors.accent }]}>
              <Text numberOfLines={1} style={{ ...typography.caption, color: colors.onAccent, fontWeight: '800' }}>
                {deal.title} · {deal.discount_label}
              </Text>
            </View>}
          </Marker>)}
        </NativeMap>
        {controls}
        <TouchableOpacity accessibilityLabel="Refresh nearby results" onPress={() => void locate(true)}
          style={[styles.locate, { backgroundColor: colors.surface }]}><LocateFixed size={20} color={colors.link} /></TouchableOpacity>
      </View>}
      {!MAP_SELECTION_AVAILABLE && zones.length > 0 && <View style={[styles.card, { backgroundColor: colors.raised }]}>
        <Text>{zones.reduce((total, zone) => total + zone.active_count, 0)} Buzzing</Text>
      </View>}
      {error && <Button title="Retry Hotspot" secondary onPress={() => void load()} />}
      {filter !== 'deals' && data?.posts.map(post => <TouchableOpacity key={post.id} style={[styles.card, { backgroundColor: colors.raised }]}
        onPress={() => navigation.navigate('PostDetails', { postId: post.id })}><Text numberOfLines={3}>{post.content || 'Media post'}</Text></TouchableOpacity>)}
      {offers.map(deal => <View key={deal.id} style={[styles.card, { backgroundColor: colors.raised }]}>
        <TouchableOpacity onPress={() => setSelected(deal)}>
          <Text style={typography.section}>{deal.title}</Text><Text style={{ color: colors.link }}>{deal.discount_label}</Text>
        </TouchableOpacity>
        <ShareDealButton deal={deal} />
      </View>)}
      {filter !== 'zones' && data?.deals.map(deal => <TouchableOpacity key={deal.id} style={[styles.card, { backgroundColor: colors.raised }]}
        onPress={() => navigation.navigate('CommunityDetail', { entryId: deal.id })}><Text>{deal.title}</Text></TouchableOpacity>)}
    </ScrollView>
    <Modal transparent visible={!!selected} onRequestClose={() => setSelected(undefined)} animationType="slide">
      <View style={[styles.scrim, { backgroundColor: colors.overlay }]}>
        <Pressable accessibilityLabel="Close deal" style={StyleSheet.absoluteFill} onPress={() => setSelected(undefined)} />
        {selected && <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: colors.surface }]}>
          {pass ? <DealPassCard pass={pass} /> : <>
            <Text style={typography.title}>{selected.title}</Text>
            <Text>{selected.discount_label}</Text>
            <Button title="Grab Pass" onPress={() => void grabPass(selected)} />
          </>}
          <ShareDealButton deal={selected} />
          <Button title="My Passes" secondary onPress={() => { setSelected(undefined); navigation.navigate('Deals', { wallet: true }); }} />
        </View>}
      </View>
    </Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  switcher: { flexDirection: 'row', paddingHorizontal: space.gutter, gap: space.sm },
  pill: { flex: 1, borderRadius: radius.round, alignItems: 'center', paddingHorizontal: space.sm },
  icon: { alignItems: 'center' },
  list: { padding: space.gutter, gap: space.sm },
  card: { padding: space.gutter, borderRadius: 14, gap: space.xs, alignItems: 'flex-start' },
  mapFrame: { borderRadius: 16, overflow: 'hidden' },
  map: { height: 380, width: '100%' },
  mapLabel: { maxWidth: 184, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderRadius: radius.round },
  floating: { position: 'absolute', top: 0, left: 0, right: 0 },
  locate: { position: 'absolute', bottom: 8, right: 8, alignItems: 'center', borderRadius: 24 },
  scrim: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: space.lg, gap: space.md },
});
