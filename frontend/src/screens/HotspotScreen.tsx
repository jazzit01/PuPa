import React, { useCallback, useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Dimensions,
  ActivityIndicator,
  TouchableOpacity,
  Image,
  FlatList,
  SafeAreaView,
  Platform,
} from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import axios from 'axios';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import * as Location from 'expo-location';
import { Flame, MapPin, Navigation, RefreshCw, TrendingUp } from 'lucide-react-native';
import { API_URL } from '../config';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width * 0.84;
const SPACING = 12;
const DEFAULT_REGION = {
  latitude: 18.5204,
  longitude: 73.8567,
  latitudeDelta: 0.08,
  longitudeDelta: 0.08,
};

const DARK_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#212121' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#757575' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#212121' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#757575' }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#757575' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#181818' }] },
  { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: '#2c2c2c' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3c3c3c' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#000000' }] },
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

export default function HotspotScreen() {
  const { userToken } = useAuth();
  const navigation = useNavigation();

  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loadError, setLoadError] = useState('');

  const mapRef = useRef<MapView>(null);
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

      if (nextHotspots.length > 0) {
        setTimeout(() => focusHotspot(nextHotspots[0]), 150);
      }
    } catch (error) {
      console.log('Hotspot fetch error', error);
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
        style={[styles.card, isActive && styles.activeCard]}
        activeOpacity={0.92}
        onPress={() => {
          handleSelectHotspot(index);
          // @ts-ignore
          navigation.navigate('HotspotArea', { locationName: item.location_name });
        }}
      >
        {imageUri ? <Image source={{ uri: imageUri }} style={styles.cardImage} /> : <View style={styles.cardImageFallback} />}

        <View style={styles.cardContent}>
          <View style={styles.cardBadgeRow}>
            <View style={styles.liveBadge}>
              <Flame size={12} color="#00E5FF" />
              <Text style={styles.liveBadgeText}>Last 60 min</Text>
            </View>
            <View style={styles.scoreBadge}>
              <TrendingUp size={12} color="#FFB86B" />
              <Text style={styles.scoreBadgeText}>{item.activity_score}</Text>
            </View>
          </View>

          <Text style={styles.cardTitle} numberOfLines={1}>
            {item.location_name}
          </Text>
          <Text style={styles.cardMeta}>
            {item.post_count} active posts in this area
          </Text>
          <Text style={styles.cardPreview} numberOfLines={2}>
            {topPost?.content || 'Open the hotspot to view the strongest post from this area.'}
          </Text>

          <View style={styles.cardFooter}>
            <MapPin size={12} color="#00E5FF" />
            <Text style={styles.cardFooterText} numberOfLines={1}>
              @{topPost?.owner?.username || 'pupa'}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const selectedHotspot = hotspots[selectedIndex];

  return (
    <SafeAreaView style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={PROVIDER_GOOGLE}
        customMapStyle={DARK_MAP_STYLE}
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
              <View style={[styles.markerBubble, selectedIndex === index && styles.activeMarkerBubble]}>
                <Text style={styles.markerCount}>{hotspot.post_count}</Text>
              </View>
              <Text style={styles.markerLabel} numberOfLines={1}>
                {hotspot.location_name}
              </Text>
            </View>
          </Marker>
        ))}
      </MapView>

      <View style={styles.topOverlay}>
        <View style={styles.headerCard}>
          <View style={styles.headerBadge}>
            <Flame size={14} color="#00E5FF" />
            <Text style={styles.headerBadgeText}>Hotspot Live Feed</Text>
          </View>
          <Text style={styles.headerTitle}>Where the city is most active right now.</Text>
          <Text style={styles.headerSubtitle}>
            Areas are ranked by posts and engagement in the last 60 minutes.
          </Text>

          {selectedHotspot && (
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
                <Text style={styles.headerStatValue}>{hotspots.length}</Text>
                <Text style={styles.headerStatLabel}>Areas</Text>
              </View>
            </View>
          )}
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#00E5FF" />
        </View>
      ) : loadError ? (
        <View style={styles.emptyOverlay}>
          <Flame size={28} color="#00E5FF" />
          <Text style={styles.emptyTitle}>Hotspot needs a retry.</Text>
          <Text style={styles.emptyText}>{loadError}</Text>
          <TouchableOpacity style={styles.refreshButton} onPress={fetchHotspots}>
            <RefreshCw size={16} color="#000" />
            <Text style={styles.refreshButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : hotspots.length === 0 ? (
        <View style={styles.emptyOverlay}>
          <Flame size={28} color="#00E5FF" />
          <Text style={styles.emptyTitle}>No live hotspot yet.</Text>
          <Text style={styles.emptyText}>
            Once location-tagged posts start moving, this map will surface the hottest areas automatically.
          </Text>
          <TouchableOpacity style={styles.refreshButton} onPress={fetchHotspots}>
            <RefreshCw size={16} color="#000" />
            <Text style={styles.refreshButtonText}>Refresh</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.bottomSheet}>
          <View style={styles.bottomSheetHeader}>
            <Text style={styles.bottomSheetTitle}>Top Areas</Text>
            <TouchableOpacity style={styles.secondaryButton} onPress={fetchHotspots}>
              <RefreshCw size={14} color="#00E5FF" />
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

      <TouchableOpacity style={styles.fab} onPress={handleRecenter}>
        <Navigation size={22} color="#00E5FF" />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000', paddingTop: Platform.OS === 'android' ? 18 : 0 },
  map: { width: '100%', height: '100%' },
  topOverlay: {
    position: 'absolute',
    top: 18,
    left: 14,
    right: 14,
  },
  headerCard: {
    backgroundColor: 'rgba(16,16,16,0.88)',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(0,229,255,0.16)',
  },
  headerBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(0,229,255,0.12)',
  },
  headerBadgeText: {
    marginLeft: 6,
    color: '#C6F9FF',
    fontSize: 11,
    fontWeight: '800',
  },
  headerTitle: {
    marginTop: 12,
    color: '#FFF',
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '900',
  },
  headerSubtitle: {
    marginTop: 8,
    color: '#9EB0B2',
    fontSize: 13,
    lineHeight: 19,
  },
  headerStatsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  headerStat: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  headerStatValue: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '900',
  },
  headerStatLabel: {
    marginTop: 4,
    color: '#93A4A7',
    fontSize: 11,
  },
  markerContainer: {
    alignItems: 'center',
    maxWidth: 110,
  },
  markerBubble: {
    minWidth: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#121212',
    borderWidth: 2,
    borderColor: '#00E5FF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    shadowColor: '#00E5FF',
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 8,
  },
  activeMarkerBubble: {
    borderColor: '#FFB86B',
    transform: [{ scale: 1.08 }],
  },
  markerCount: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '900',
  },
  markerLabel: {
    marginTop: 4,
    color: '#FFF',
    fontSize: 10,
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
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0,229,255,0.16)',
  },
  emptyTitle: {
    marginTop: 12,
    color: '#FFF',
    fontSize: 19,
    fontWeight: '900',
  },
  emptyText: {
    marginTop: 8,
    color: '#93A4A7',
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
  },
  refreshButton: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#00E5FF',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  refreshButtonText: {
    marginLeft: 8,
    color: '#000',
    fontWeight: '800',
    fontSize: 12,
  },
  bottomSheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 24,
  },
  bottomSheetHeader: {
    marginHorizontal: 18,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bottomSheetTitle: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '900',
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(18,18,18,0.88)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: 'rgba(0,229,255,0.16)',
  },
  secondaryButtonText: {
    marginLeft: 6,
    color: '#00E5FF',
    fontSize: 12,
    fontWeight: '800',
  },
  card: {
    width: CARD_WIDTH,
    minHeight: 162,
    backgroundColor: 'rgba(18,18,18,0.95)',
    borderRadius: 24,
    marginHorizontal: SPACING / 2,
    padding: 12,
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  activeCard: {
    borderColor: 'rgba(0,229,255,0.35)',
  },
  cardImage: {
    width: 96,
    height: 136,
    borderRadius: 18,
    backgroundColor: '#232323',
  },
  cardImageFallback: {
    width: 96,
    height: 136,
    borderRadius: 18,
    backgroundColor: '#1F1F1F',
  },
  cardContent: {
    flex: 1,
    marginLeft: 12,
    justifyContent: 'center',
  },
  cardBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,229,255,0.12)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  liveBadgeText: {
    marginLeft: 5,
    color: '#C6F9FF',
    fontSize: 10,
    fontWeight: '800',
  },
  scoreBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,184,107,0.12)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  scoreBadgeText: {
    marginLeft: 5,
    color: '#FFD7A0',
    fontSize: 10,
    fontWeight: '800',
  },
  cardTitle: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '900',
  },
  cardMeta: {
    marginTop: 4,
    color: '#00E5FF',
    fontSize: 12,
    fontWeight: '700',
  },
  cardPreview: {
    marginTop: 10,
    color: '#AAB5B6',
    fontSize: 12,
    lineHeight: 18,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  cardFooterText: {
    marginLeft: 6,
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
  },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 230,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#111',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
