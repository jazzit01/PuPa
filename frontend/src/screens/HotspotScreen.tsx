import BrandHeader from '../components/BrandHeader';
import type { FlashDeal } from './DealsScreen';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, PanResponder, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import { useFeedLocation } from '../hooks/useFeedLocation';
import { Flame, LocateFixed, MapPin, Radar, Tag } from 'lucide-react-native';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import MapView, { Marker, type NativeMapHandle, PROVIDER_GOOGLE } from '../components/NativeMap';
import { SafeAreaView, Text, TouchableOpacity } from '../design/primitives';
import { useTheme, useStyles } from '../design/Theme';
import { type Palette, radius, sizes, space, typography } from '../design/tokens';

type Coordinates = { lat: number; lng: number };
type Cluster = Coordinates & { id: string; active_count: number };
type RadarData = {
  city: { name: string; is_active: boolean } | null;
  expanding: boolean;
  active_count: number;
  center: Coordinates | null;
  clusters: Cluster[];
  posts: { id: number; content: string | null; category: string; area: string | null; distance_km: number | null }[];
  flash_deals?: (FlashDeal & { distance_km: number; latitude: number; longitude: number })[];
  deals: { id: number; title: string; expires_at: string | null; distance_km: number | null }[];
};

function RadarMarker({ cluster, color }: { cluster: Cluster; color: string }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1700, useNativeDriver: true }));
    animation.start();
    return () => { animation.stop(); pulse.setValue(0); };
  }, [pulse]);
  return <View style={stylesMarker.container}>
    <Animated.View style={[stylesMarker.ring, { borderColor: color,
      opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [.8, 0] }),
      transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }],
    }]} />
    <View style={[stylesMarker.count, { backgroundColor: color }]}><Text style={{ color: '#fff', fontWeight: '700' }}>{cluster.active_count}</Text></View>
  </View>;
}

export default function HotspotScreen() {
  const { colors, dark } = useTheme();
  const styles = useStyles(createStyles);
  const { height } = useWindowDimensions();
  const { userToken } = useAuth();
  const navigation = useNavigation<any>();
  const focused = useIsFocused();
  const map = useRef<NativeMapHandle>(null);
  const location = useFeedLocation();
  const latitude = location.coordinates?.latitude;
  const longitude = location.coordinates?.longitude;
  const coordinates = latitude !== undefined && longitude !== undefined ? { lat: latitude, lng: longitude } : undefined;
  const [data, setData] = useState<RadarData>();
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<Cluster>();
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const dragStart = useRef(0);
  const range = Math.max(height * .3, 1);
  useEffect(() => { setSelected(undefined); }, [latitude, longitude]);
  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    let loading = false;
    const load = async () => {
      if (loading || (AppState.currentState && AppState.currentState !== 'active')) return;
      loading = true;
      try {
        const response = await axios.get<RadarData>(`${API_URL}/hotspots/radar`, {
          params: { lat: latitude, lng: longitude, radius_km: 5 },
          headers: { Authorization: `Bearer ${userToken}` }, signal: controller.signal,
        });
        if (!controller.signal.aborted) { setData(response.data); setError(false); }
      } catch { if (!controller.signal.aborted) setError(true); }
      finally { loading = false; }
    };
    void load();
    const timer = setInterval(load, 15000);
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') void load(); });
    return () => { clearInterval(timer); foreground.remove(); controller.abort(); };
  }, [latitude, longitude, userToken]));

  function snap(expanded: boolean) {
    setSheetExpanded(expanded);
    Animated.spring(progress, { toValue: expanded ? 1 : 0, useNativeDriver: false, overshootClamping: true }).start();
  }
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dy) > 8 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderGrant: () => { dragStart.current = sheetExpanded ? 1 : 0; progress.stopAnimation(); },
    onPanResponderMove: (_event, gesture) => progress.setValue(Math.min(1, Math.max(0, dragStart.current - gesture.dy / range))),
    onPanResponderRelease: (_event, gesture) => snap(dragStart.current - gesture.dy / range - gesture.vy * .35 >= .5),
    onPanResponderTerminate: () => snap(sheetExpanded),
  });

  const center = coordinates || data?.center;
  useEffect(() => {
    if (center) {
      map.current?.animateToRegion({ latitude: center.lat, longitude: center.lng, latitudeDelta: .085, longitudeDelta: .085 });
    }
  }, [center?.lat, center?.lng]);

  const distance = (km: number | null) => km === null ? '' : `${km.toFixed(1)} km`;
  return <SafeAreaView style={styles.screen}>
    <BrandHeader location={location} />
    <View style={styles.header}>
      <Radar size={sizes.icon} color={colors.link} />
      <Text accessibilityRole="header" style={styles.heading}>Live radar</Text>
      <TouchableOpacity accessibilityLabel="Use my location" onPress={() => void location.locate(true)} style={styles.icon}>
        <LocateFixed size={sizes.icon} color={colors.link} />
      </TouchableOpacity>
    </View>
    <View style={styles.map}>
      {data && <MapView ref={map} provider={PROVIDER_GOOGLE} style={StyleSheet.absoluteFillObject} userInterfaceStyle={dark ? 'dark' : 'light'}
        initialRegion={center ? { latitude: center.lat, longitude: center.lng, latitudeDelta: .085, longitudeDelta: .085 } : undefined}
        showsUserLocation={!!coordinates}
        customMapStyle={dark ? [{ elementType: 'geometry', stylers: [{ color: '#222733' }] }, { elementType: 'labels.text.fill', stylers: [{ color: '#eef2f4' }] }] : undefined}>
        {focused && data.clusters.map(cluster => <Marker key={cluster.id} coordinate={{ latitude: cluster.lat, longitude: cluster.lng }}
          title={`${cluster.active_count} active nearby`} onPress={() => { setSelected(cluster); snap(false); }}>
          <RadarMarker cluster={cluster} color={colors.accent} />
        </Marker>)}
        {focused && data.flash_deals?.map(deal => <Marker key={`flash-${deal.id}`}
          coordinate={{ latitude: deal.latitude, longitude: deal.longitude }} title={deal.title} pinColor={colors.accent}
          onPress={() => navigation.navigate('Deals', { deal })} />)}
      </MapView>}
      {data && <View pointerEvents="none" style={styles.badge}>
        <Text style={styles.badgeText}>{data.expanding ? 'expanding to your area soon' : `${selected?.active_count ?? data.active_count} active nearby`}</Text>
      </View>}
      {!data && <Text style={styles.loading}>{error ? 'radar unavailable' : 'finding activity…'}</Text>}
    </View>
    <Animated.View style={[styles.sheet, { height: progress.interpolate({ inputRange: [0, 1], outputRange: [height * .37, height * .67] }) }]}>
      <View {...pan.panHandlers}>
        <TouchableOpacity accessibilityLabel={sheetExpanded ? 'Collapse radar sheet' : 'Expand radar sheet'} accessibilityState={{ expanded: sheetExpanded }}
          onPress={() => snap(!sheetExpanded)} style={styles.handleButton}><View style={styles.handle} /></TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={styles.list}>
        <View style={styles.section}><Flame size={18} color={colors.link} /><Text style={styles.title}>{data?.expanding ? 'Live elsewhere' : 'Live Nearby'}</Text></View>
        {data?.posts.map(post => <TouchableOpacity key={post.id} onPress={() => navigation.navigate('PostDetails', { postId: post.id })} style={styles.row}>
          <Text numberOfLines={2}>{post.content || (post.category === 'collab' ? 'collab' : 'media post')}</Text>
          <Text style={styles.meta}>{[distance(post.distance_km), post.area].filter(Boolean).join(' · ')}</Text>
        </TouchableOpacity>)}
        {data && !data.posts.length && <Text style={styles.meta}>quiet nearby</Text>}
        <View style={styles.section}><Tag size={18} color={colors.link} /><Text style={styles.title}>Flash Deals</Text></View>
        {data?.flash_deals?.map(deal => <TouchableOpacity key={`flash-${deal.id}`} onPress={() => navigation.navigate('Deals', { deal })} style={styles.deal}>
          <Text style={styles.title}>{deal.title}</Text>
          <Text style={styles.meta}>{deal.discount_label} · {deal.distance_km.toFixed(1)} km</Text>
        </TouchableOpacity>)}
        {data?.deals.map(deal => <TouchableOpacity key={deal.id} onPress={() => navigation.navigate('CommunityDetail', { entryId: deal.id })} style={styles.deal}>
          <Text numberOfLines={2}>{deal.title}</Text>
          <View style={styles.section}><MapPin size={13} color={colors.muted} /><Text style={styles.meta}>{distance(deal.distance_km) || 'offer'}</Text></View>
        </TouchableOpacity>)}
        {data && !data.deals.length && !data.flash_deals?.length && <Text style={styles.meta}>no live deals</Text>}
      </ScrollView>
    </Animated.View>
  </SafeAreaView>;
}

const stylesMarker = StyleSheet.create({
  container: { width: 76, height: 76, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 43, height: 43, borderRadius: 22, borderWidth: 2 },
  count: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
const createStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.gutter, minHeight: sizes.header },
  heading: { ...typography.title, flex: 1 },
  icon: { alignItems: 'center' },
  map: { flex: 1, minHeight: 75, backgroundColor: colors.raised },
  loading: { margin: space.gutter, color: colors.muted },
  badge: { position: 'absolute', top: space.sm, left: space.gutter, right: space.gutter, alignItems: 'center' },
  badgeText: { ...typography.label, backgroundColor: colors.surface, color: colors.link, paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.round, overflow: 'hidden' },
  sheet: { borderTopWidth: 1, borderColor: colors.line, borderTopLeftRadius: radius.media, borderTopRightRadius: radius.media, backgroundColor: colors.surface },
  handleButton: { minHeight: 48, alignItems: 'center' },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: colors.control },
  list: { paddingHorizontal: space.gutter, paddingBottom: space.lg, gap: space.sm },
  section: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: typography.heading,
  row: { borderBottomWidth: 1, borderColor: colors.line, paddingVertical: space.sm },
  meta: { ...typography.caption, color: colors.muted },
  deal: { backgroundColor: colors.raised, padding: space.md, borderRadius: radius.control },
});
