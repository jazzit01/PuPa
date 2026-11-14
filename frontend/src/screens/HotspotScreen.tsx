import { sizes, space, radius, typography } from '../design/tokens';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TouchableOpacity, SafeAreaView } from '../design/primitives';
import Image from '../components/MediaImage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions, ActivityIndicator, FlatList, Platform, ScrollView } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE, NativeMapHandle } from '../components/NativeMap';
import axios from 'axios';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import * as Location from 'expo-location';
import { Flame, MapPin, Navigation, RefreshCw, TrendingUp, Waves } from 'lucide-react-native';
import { API_URL } from '../config';

const SPACING = 12;
const DEFAULT_REGION = {
  latitude: 18.5204,
  longitude: 73.8567,
  latitudeDelta: 0.08,
  longitudeDelta: 0.08,
};

const mapStyle = (colors: Palette) => [
  { elementType: 'geometry', stylers: [{ color: colors.background }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: colors.text }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: colors.background }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: colors.muted }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: colors.muted }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: colors.text }] },
  { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: colors.text }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: colors.text }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: colors.text }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
];

type Hotspot = {
  location_name: string;
  latitude: number;
  longitude: number;
  post_count: number;
  activity_score: number;
  top_post: any;
};

function getMomentumLabel(activityScore: number) {
  if (activityScore >= 30) return 'Boiling';
  if (activityScore >= 18) return 'Loud';
  if (activityScore >= 10) return 'Rising';
  return 'Warm';
}

function formatUpdatedTime(date: Date | null) {
  if (!date) return 'Syncing';
  return `Updated ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

export default function HotspotScreen() {
  const { colors } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.min(windowWidth, 680);
  const CARD_WIDTH = width * 0.84;
  const styles = useStyles(createStyles);

  const { userToken } = useAuth();
  const navigation = useNavigation();

  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const mapRef = useRef<NativeMapHandle>(null);
  const flatListRef = useRef<FlatList>(null);

  const focusHotspot = useCallback((hotspot: Hotspot) => {
    mapRef.current?.animateToRegion({
      latitude: hotspot.latitude,
      longitude: hotspot.longitude,
      latitudeDelta: 0.025,
      longitudeDelta: 0.025,
    });
  }, []);

  const fetchHotspots = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const response = await axios.get(`${API_URL}/posts/hotspots`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      const nextHotspots = response.data || [];
      setHotspots(nextHotspots);
      setSelectedIndex(0);
      setLastUpdated(new Date());

      if (nextHotspots.length > 0) {
        setTimeout(() => focusHotspot(nextHotspots[0]), 150);
      }
    } catch (error) {
      console.log('Hotspot fetch error');
      setLoadError('We could not load hotspot activity right now.');
    } finally {
      setLoading(false);
    }
  }, [focusHotspot, userToken]);

  useFocusEffect(
    useCallback(() => {
      fetchHotspots();
    }, [fetchHotspots])
  );

  useEffect(() => {
    const interval = setInterval(() => {
      fetchHotspots();
    }, 60000);

    return () => clearInterval(interval);
  }, [fetchHotspots]);

  const handleSelectHotspot = (index: number) => {
    const hotspot = hotspots[index];
    if (!hotspot) return;

    setSelectedIndex(index);
    focusHotspot(hotspot);
    flatListRef.current?.scrollToIndex({ index, animated: true });
  };

  const handleRecenter = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return;

    const location = await Location.getCurrentPositionAsync({});
    mapRef.current?.animateToRegion({
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      latitudeDelta: 0.04,
      longitudeDelta: 0.04,
    });
  };

  const selectedHotspot = hotspots[selectedIndex];
  const topStrip = useMemo(() => hotspots.slice(0, 3), [hotspots]);

  const renderCard = ({ item, index }: { item: Hotspot; index: number }) => {
    const isActive = selectedIndex === index;
    const topPost = item.top_post;
    const imageUri = topPost?.image_url
      ? `${API_URL}${topPost.image_url}`
      : topPost?.owner?.profile_image_url
        ? `${API_URL}${topPost.owner.profile_image_url}`
        : null;

    return (
      <TouchableOpacity
        style={[styles.card, { width: CARD_WIDTH }, isActive && styles.activeCard]}
        activeOpacity={0.92}
        onPress={() => {
          handleSelectHotspot(index);
          // @ts-ignore
          navigation.navigate('HotspotArea', { locationName: item.location_name });
        }}
      >
        <View style={styles.cardMediaWrap}>
          {imageUri ? <Image source={{ uri: imageUri }} style={styles.cardImage} /> : <View style={styles.cardImageFallback} />}
          <View style={styles.rankBadge}>
            <Text style={styles.rankBadgeText}>#{index + 1}</Text>
          </View>
        </View>

        <View style={styles.cardContent}>
          <View style={styles.cardBadgeRow}>
            <View style={styles.liveBadge}>
              <Flame size={sizes.metadata} color={colors.accent} />
              <Text style={styles.liveBadgeText}>{getMomentumLabel(item.activity_score)}</Text>
            </View>
            <View style={styles.scoreBadge}>
              <TrendingUp size={sizes.metadata} color={colors.muted} />
              <Text style={styles.scoreBadgeText}>{item.activity_score}</Text>
            </View>
          </View>

          <Text style={styles.cardTitle} numberOfLines={1}>
            {item.location_name}
          </Text>

          <View style={styles.cardStatRow}>
            <View style={styles.cardStatChip}>
              <Text style={styles.cardStatValue}>{item.post_count}</Text>
              <Text style={styles.cardStatLabel}>posts</Text>
            </View>
            <View style={styles.cardStatChip}>
              <Text style={styles.cardStatValue}>{Math.max(item.activity_score - item.post_count, 0)}</Text>
              <Text style={styles.cardStatLabel}>reactions</Text>
            </View>
          </View>

          <Text style={styles.cardPreview} numberOfLines={2}>
            {topPost?.content || 'Open the area to see the strongest post.'}
          </Text>

          <View style={styles.cardFooter}>
            <View style={styles.cardFooterLeft}>
              <MapPin size={sizes.metadata} color={colors.accent} />
              <Text style={styles.cardFooterText} numberOfLines={1}>
                @{topPost?.owner?.username || 'pupa'}
              </Text>
            </View>
            <Text style={styles.cardCta}>Open area</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={PROVIDER_GOOGLE}
        customMapStyle={mapStyle(colors)}
        showsUserLocation
        showsMyLocationButton={false}
        initialRegion={DEFAULT_REGION}
      >
        {hotspots.map((hotspot, index) => (
          <Marker
            key={`${hotspot.location_name}-${index}`}
            coordinate={{ latitude: hotspot.latitude, longitude: hotspot.longitude }}
            onPress={() => handleSelectHotspot(index)}
          >
            <View style={styles.markerContainer}>
              <View style={[styles.markerBubble, index === 0 && styles.topMarkerBubble, selectedIndex === index && styles.activeMarkerBubble]}>
                <Text style={styles.markerCount}>{hotspot.post_count}</Text>
              </View>
              <View style={styles.markerLabelPill}>
                <Text style={styles.markerLabel} numberOfLines={1}>
                  {hotspot.location_name}
                </Text>
              </View>
            </View>
          </Marker>
        ))}
      </MapView>

      <View style={styles.topOverlay}>
        <View style={styles.headerCard}>
          <View style={styles.headerTopRow}>
            <View style={styles.headerBadge}>
              <Flame size={sizes.metadata} color={colors.accent} />
              <Text style={styles.headerBadgeText}>Hotspot</Text>
            </View>
            <Text style={styles.updatedText}>{formatUpdatedTime(lastUpdated)}</Text>
          </View>

          <Text style={styles.headerTitle}>Hotspots</Text>
          <Text style={styles.headerSubtitle}>Recent posts, not live device locations.</Text>

          {selectedHotspot ? (
            <View style={styles.headerStatsRow}>
              <View style={styles.headerStat}>
                <Text style={styles.headerStatValue}>{selectedHotspot.post_count}</Text>
                <Text style={styles.headerStatLabel}>Posts</Text>
              </View>
              <View style={styles.headerStat}>
                <Text style={styles.headerStatValue}>{selectedHotspot.activity_score}</Text>
                <Text style={styles.headerStatLabel}>Momentum</Text>
              </View>
              <View style={styles.headerStat}>
                <Text style={styles.headerStatValue}>{getMomentumLabel(selectedHotspot.activity_score)}</Text>
                <Text style={styles.headerStatLabel}>Mood</Text>
              </View>
            </View>
          ) : null}

          {topStrip.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.stripContent}
            >
              {topStrip.map((spot, index) => (
                <TouchableOpacity
                  key={`${spot.location_name}-chip`}
                  style={[styles.stripChip, selectedIndex === index && styles.stripChipActive]}
                  onPress={() => handleSelectHotspot(index)}
                >
                  <Waves size={sizes.metadata} color={selectedIndex === index ? colors.text : colors.accent} />
                  <Text style={[styles.stripChipText, selectedIndex === index && styles.stripChipTextActive]} numberOfLines={1}>
                    {spot.location_name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : null}
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : loadError ? (
        <View style={styles.emptyOverlay}>
          <Flame size={sizes.icon} color={colors.accent} />
          <Text style={styles.emptyTitle}>Hotspot needs a retry.</Text>
          <Text style={styles.emptyText}>{loadError}</Text>
          <TouchableOpacity style={styles.refreshButton} onPress={fetchHotspots}>
            <RefreshCw size={sizes.metadata} color={colors.text} />
            <Text style={styles.refreshButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : hotspots.length === 0 ? (
        <View style={styles.emptyOverlay}>
          <Flame size={sizes.icon} color={colors.accent} />
          <Text style={styles.emptyTitle}>No live hotspot yet.</Text>
          <Text style={styles.emptyText}>This map wakes up as location-tagged posts start landing.</Text>
          <TouchableOpacity style={styles.refreshButton} onPress={fetchHotspots}>
            <RefreshCw size={sizes.metadata} color={colors.text} />
            <Text style={styles.refreshButtonText}>Refresh</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.bottomSheet}>
          <View style={styles.bottomSheetHeader}>
            <Text style={styles.bottomSheetTitle}>Live Areas</Text>
            <TouchableOpacity style={styles.secondaryButton} onPress={fetchHotspots}>
              <RefreshCw size={sizes.metadata} color={colors.accent} />
              <Text style={styles.secondaryButtonText}>Refresh</Text>
            </TouchableOpacity>
          </View>

          <FlatList
            ref={flatListRef}
            data={hotspots}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={CARD_WIDTH + SPACING}
            decelerationRate="fast"
            contentContainerStyle={{ paddingHorizontal: (width - CARD_WIDTH) / 2 }}
            keyExtractor={(item, index) => `${item.location_name}-${index}`}
            renderItem={renderCard}
            getItemLayout={(_, index) => ({
              length: CARD_WIDTH + SPACING,
              offset: (CARD_WIDTH + SPACING) * index,
              index,
            })}
            onMomentumScrollEnd={(event) => {
              const index = Math.round(event.nativeEvent.contentOffset.x / (CARD_WIDTH + SPACING));
              if (index >= 0 && index < hotspots.length) {
                setSelectedIndex(index);
                focusHotspot(hotspots[index]);
              }
            }}
          />
        </View>
      )}

      <TouchableOpacity style={styles.fab} accessibilityLabel="Center map on my location" onPress={handleRecenter}>
        <Navigation size={sizes.icon} color={colors.accent} />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.raised, paddingTop: 0 },
  map: { width: '100%', height: '100%' },
  topOverlay: {
    position: 'absolute',
    top: 18,
    left: 14,
    right: 14,
  },
  headerCard: { backgroundColor: colors.surface, borderRadius: radius.control, padding: space.md },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.round,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    backgroundColor: 'rgba(0,229,255,0.12)',
  },
  headerBadgeText: {
    marginLeft: space.sm,
    color: colors.link,
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
  },
  updatedText: {
    color: colors.muted,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
  },
  headerTitle: { fontSize: typography.heading.fontSize, lineHeight: typography.heading.lineHeight, color: colors.text, fontWeight: '700', marginTop: space.sm },
  headerSubtitle: {
    marginTop: space.sm,
    color: colors.muted,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
  },
  headerStatsRow: {
    flexDirection: 'row',
    gap: space.md,
    marginTop: space.gutter,
  },
  headerStat: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: radius.control,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
  },
  headerStatValue: {
    color: colors.onAccent,
    fontSize: typography.section.fontSize,
    fontWeight: '700',
  },
  headerStatLabel: {
    marginTop: space.xs,
    color: colors.muted,
    fontSize: typography.caption.fontSize,
  },
  stripContent: {
    paddingTop: space.gutter,
  },
  stripChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.round,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginRight: space.sm,
    maxWidth: 150,
  },
  stripChipActive: {
    backgroundColor: colors.raised,
    borderColor: colors.line,
  },
  stripChipText: {
    marginLeft: space.sm,
    color: colors.muted,
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
  },
  stripChipTextActive: {
    color: colors.text,
  },
  markerContainer: {
    alignItems: 'center',
    maxWidth: 110,
  },
  markerBubble: {
    minWidth: 40,
    height: 40,
    borderRadius: radius.control,
    backgroundColor: colors.raised,
    borderWidth: 2,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
    shadowColor: colors.overlay,
    shadowOpacity: 0,
    shadowRadius: 10,
    elevation: 0,
  },
  topMarkerBubble: {
    width: 48,
    height: 48,
    borderRadius: radius.control,
    borderColor: colors.line,
  },
  activeMarkerBubble: {
    borderColor: colors.line,
    transform: [{ scale: 1.08 }],
  },
  markerCount: {
    color: colors.onAccent,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
  },
  markerLabelPill: {
    marginTop: space.xs,
    backgroundColor: 'rgba(18,18,18,0.8)',
    borderRadius: radius.round,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  markerLabel: {
    color: colors.onAccent,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
    textAlign: 'center',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyOverlay: {
    position: 'absolute',
    left: 18,
    right: 18,
    bottom: 110,
    backgroundColor: 'rgba(18,18,18,0.94)',
    borderRadius: radius.control,
    padding: space.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0,229,255,0.16)',
  },
  emptyTitle: {
    marginTop: space.md,
    color: colors.onAccent,
    fontSize: typography.heading.fontSize,
    fontWeight: '700',
  },
  emptyText: {
    marginTop: space.sm,
    color: colors.muted,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.label.lineHeight,
    textAlign: 'center',
  },
  refreshButton: {
    marginTop: space.gutter,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: radius.round,
    paddingHorizontal: space.gutter,
    paddingVertical: space.md,
  },
  refreshButtonText: {
    marginLeft: space.sm,
    color: colors.text,
    fontWeight: '800',
    fontSize: typography.caption.fontSize,
  },
  bottomSheet: { position: 'absolute', left: 0, right: 0, bottom: 8, backgroundColor: colors.surface, borderRadius: radius.media, paddingTop: space.md },
  bottomSheetHeader: {
    marginHorizontal: space.gutter,
    marginBottom: space.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bottomSheetTitle: { color: colors.text, fontSize: typography.section.fontSize, fontWeight: '600' },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(18,18,18,0.88)',
    borderRadius: radius.round,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderWidth: 1,
    borderColor: 'rgba(0,229,255,0.16)',
  },
  secondaryButtonText: {
    marginLeft: space.sm,
    color: colors.link,
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
  },
  card: {
    width: '100%',
    minHeight: 184,
    backgroundColor: 'rgba(18,18,18,0.95)',
    borderRadius: radius.control,
    marginHorizontal: SPACING / 2,
    padding: space.md,
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  activeCard: {
    borderColor: 'rgba(0,229,255,0.35)',
  },
  cardMediaWrap: {
    position: 'relative',
  },
  cardImage: {
    width: 102,
    height: 156,
    borderRadius: radius.control,
    backgroundColor: colors.raised,
  },
  cardImageFallback: {
    width: 102,
    height: 156,
    borderRadius: radius.control,
    backgroundColor: colors.raised,
  },
  rankBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: radius.round,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  rankBadgeText: {
    color: colors.onAccent,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
  },
  cardContent: {
    flex: 1,
    marginLeft: space.md,
    justifyContent: 'center',
  },
  cardBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: space.md,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,229,255,0.12)',
    borderRadius: radius.round,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  liveBadgeText: {
    marginLeft: space.xs,
    color: colors.link,
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
  },
  scoreBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,184,107,0.12)',
    borderRadius: radius.round,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  scoreBadgeText: {
    marginLeft: space.xs,
    color: colors.muted,
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
  },
  cardTitle: {
    color: colors.onAccent,
    fontSize: typography.heading.fontSize,
    fontWeight: '700',
  },
  cardStatRow: {
    flexDirection: 'row',
    marginTop: space.md,
    marginBottom: space.md,
  },
  cardStatChip: {
    marginRight: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.media,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  cardStatValue: {
    color: colors.onAccent,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
  },
  cardStatLabel: {
    marginTop: 3,
    color: colors.muted,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
  },
  cardPreview: {
    color: colors.muted,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.gutter,
  },
  cardFooterLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: space.md,
  },
  cardFooterText: {
    marginLeft: space.sm,
    color: colors.onAccent,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
  },
  cardCta: {
    color: colors.link,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
  },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 252,
    width: 54,
    height: 54,
    borderRadius: radius.control,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
