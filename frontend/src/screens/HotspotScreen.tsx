import React, { useState, useCallback, useRef } from 'react';
import { 
  StyleSheet, View, Text, Dimensions, ActivityIndicator, 
  TouchableOpacity, Image, FlatList, Animated, Platform 
} from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import axios from 'axios';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import * as Location from 'expo-location';
import { MapPin, Navigation, RefreshCw } from 'lucide-react-native';
import { API_URL } from '../config';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width * 0.8;
const SPACING = 12;

// Dark mode base with Teal roads/water to match PuPa branding
const DARK_MAP_STYLE = [
  { "elementType": "geometry", "stylers": [{ "color": "#212121" }] },
  { "elementType": "labels.icon", "stylers": [{ "visibility": "off" }] },
  { "elementType": "labels.text.fill", "stylers": [{ "color": "#757575" }] },
  { "elementType": "labels.text.stroke", "stylers": [{ "color": "#212121" }] },
  { "featureType": "administrative", "elementType": "geometry", "stylers": [{ "color": "#757575" }] },
  { "featureType": "poi", "elementType": "labels.text.fill", "stylers": [{ "color": "#757575" }] },
  { "featureType": "poi.park", "elementType": "geometry", "stylers": [{ "color": "#181818" }] },
  { "featureType": "road", "elementType": "geometry.fill", "stylers": [{ "color": "#2c2c2c" }] },
  { "featureType": "road.highway", "elementType": "geometry", "stylers": [{ "color": "#3c3c3c" }] },
  { "featureType": "water", "elementType": "geometry", "stylers": [{ "color": "#000000" }] },
  { "featureType": "transit", "stylers": [{ "visibility": "off" }] }
];

export default function HotspotScreen() {
  const { userToken } = useAuth();
  const navigation = useNavigation();
  
  const [posts, setPosts] = useState<any[]>([]);
  const [filteredPosts, setFilteredPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [showSearchBtn, setShowSearchBtn] = useState(false);
  
  const mapRef = useRef<MapView>(null); 
  const flatListRef = useRef<FlatList>(null);

  const fetchHotspots = async () => {
    setLoading(true);
    setShowSearchBtn(false);
    try {
      const response = await axios.get(`${API_URL}/posts/feed`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      const withLoc = response.data.filter((p: any) => p.location_lat && p.location_long);
      setPosts(withLoc);
      applyFilter(withLoc, selectedCategory);
    } catch (error) {
      console.log("Hotspot Error", error);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchHotspots(); }, []));

  const applyFilter = (data: any[], category: string) => {
    if (category === "All") {
      setFilteredPosts(data);
    } else {
      setFilteredPosts(data.filter(p => p.content.toLowerCase().includes(category.toLowerCase())));
    }
  };

  const handleFilterPress = (category: string) => {
    setSelectedCategory(category);
    applyFilter(posts, category);
  };

  const onScrollToIndex = (index: number) => {
    const post = filteredPosts[index];
    if (post) {
      mapRef.current?.animateToRegion({
        latitude: post.location_lat,
        longitude: post.location_long,
        latitudeDelta: 0.005,
        longitudeDelta: 0.005,
      });
    }
  };

  const handleRecenter = async () => {
    let { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return;
    let loc = await Location.getCurrentPositionAsync({});
    mapRef.current?.animateToRegion({
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      latitudeDelta: 0.02,
      longitudeDelta: 0.02,
    });
  };

  const handleRegionChange = () => {
    if (!showSearchBtn && !loading) setShowSearchBtn(true);
  };

  const renderCard = ({ item }: { item: any }) => (
    <TouchableOpacity 
      style={styles.card} 
      // @ts-ignore
      onPress={() => navigation.navigate('PostDetails', { post: item })}
    >
      <Image 
        source={{ uri: item.image_url ? `${API_URL}${item.image_url}` : `${API_URL}${item.owner.profile_image_url}` }} 
        style={styles.cardImage} 
      />
      <View style={styles.cardContent}>
        <View style={styles.userRow}>
          <Text style={styles.cardTitle} numberOfLines={1}>@{item.owner.username}</Text>
          <Text style={styles.timeText}>🔥 Now</Text>
        </View>
        <Text style={styles.cardDesc} numberOfLines={2}>{item.content}</Text>
        <View style={styles.cardFooter}>
            <MapPin size={12} color="#00E5FF" /> 
            <Text style={styles.cardLoc} numberOfLines={1}>{item.location_name || "Unknown Spot"}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={PROVIDER_GOOGLE}
        customMapStyle={DARK_MAP_STYLE} // <--- THE VIBE
        showsUserLocation={true}
        showsMyLocationButton={false}
        onRegionChangeComplete={handleRegionChange}
        initialRegion={{
          latitude: 18.5204, longitude: 73.8567,
          latitudeDelta: 0.05, longitudeDelta: 0.05,
        }}
      >
        {filteredPosts.map((post) => (
          <Marker
            key={post.id}
            coordinate={{ latitude: post.location_lat, longitude: post.location_long }}
            onPress={() => {
                const index = filteredPosts.findIndex(p => p.id === post.id);
                if (index !== -1 && flatListRef.current) {
                    flatListRef.current.scrollToIndex({ index, animated: true });
                }
            }}
          >
            <View style={styles.markerContainer}>
                <View style={[styles.markerBubble, selectedCategory !== "All" && styles.activeMarker]}>
                  {post.owner.profile_image_url ? (
                        <Image source={{ uri: `${API_URL}${post.owner.profile_image_url}` }} style={styles.markerAvatar} />
                  ) : (
                        <View style={styles.defaultAvatar} />
                  )}
                </View>
                <View style={styles.markerArrow} />
            </View>
          </Marker>
        ))}
      </MapView>

      {/* TOP FILTERS - Glassmorphism Style */}
      <View style={styles.topContainer}>
        <FlatList
          horizontal
          data={["All", "Food", "Study", "Events", "Chill"]}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 15 }}
          keyExtractor={(item) => item}
          renderItem={({ item }) => (
            <TouchableOpacity 
              style={[styles.chip, selectedCategory === item && styles.activeChip]}
              onPress={() => handleFilterPress(item)}
            >
              <Text style={[styles.chipText, selectedCategory === item && styles.activeChipText]}>{item}</Text>
            </TouchableOpacity>
          )}
        />
      </View>

      {/* SEARCH THIS AREA */}
      {showSearchBtn && (
        <TouchableOpacity style={styles.searchAreaBtn} onPress={fetchHotspots}>
            {loading ? <ActivityIndicator size="small" color="#fff" /> : (
                <>
                    <RefreshCw size={14} color="#fff" style={{marginRight: 6}} />
                    <Text style={styles.searchAreaText}>Search this area</Text>
                </>
            )}
        </TouchableOpacity>
      )}

      {/* BOTTOM CAROUSEL */}
      <Animated.View style={styles.carouselContainer}>
        <FlatList
            ref={flatListRef}
            data={filteredPosts}
            horizontal
            pagingEnabled
            snapToInterval={CARD_WIDTH + SPACING}
            decelerationRate="fast"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: (width - CARD_WIDTH) / 2 }}
            keyExtractor={(item) => item.id.toString()}
            renderItem={renderCard}
            getItemLayout={(data, index) => (
                {length: CARD_WIDTH + SPACING, offset: (CARD_WIDTH + SPACING) * index, index}
            )}
            onMomentumScrollEnd={(ev) => {
                const index = Math.round(ev.nativeEvent.contentOffset.x / (CARD_WIDTH + SPACING));
                onScrollToIndex(index);
            }}
        />
      </Animated.View>

      {/* FAB */}
      <TouchableOpacity style={styles.fab} onPress={handleRecenter}>
        <Navigation size={24} color="#00E5FF" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  map: { width: '100%', height: '100%' },
  
  // GLASS FILTERS
  topContainer: { position: 'absolute', top: 60, width: '100%', height: 50 },
  chip: { 
    backgroundColor: 'rgba(255,255,255,0.85)', // Frosted look
    paddingHorizontal: 18, paddingVertical: 10, 
    borderRadius: 25, marginRight: 10,
    shadowColor: '#000', shadowOpacity: 0.3, elevation: 5,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)'
  },
  activeChip: { backgroundColor: '#00E5FF', borderColor: '#00E5FF' }, // Neon Teal
  chipText: { fontWeight: '700', color: '#222' },
  activeChipText: { color: '#000' },

  // NEON SEARCH BUTTON
  searchAreaBtn: {
    position: 'absolute', top: 120, alignSelf: 'center',
    backgroundColor: '#333', flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 25,
    borderWidth: 1, borderColor: '#555',
    elevation: 6, shadowColor: '#000', shadowOpacity: 0.5
  },
  searchAreaText: { fontWeight: '700', color: '#fff', fontSize: 13 },

  // NEON MARKERS
  markerContainer: { alignItems: 'center' },
  markerBubble: {
    backgroundColor: '#fff', padding: 2, borderRadius: 25,
    borderWidth: 3, borderColor: '#00E5FF', // Neon border
    elevation: 10, shadowColor: '#00E5FF', shadowOpacity: 0.6, shadowRadius: 8
  },
  activeMarker: { borderColor: '#FF4081', transform: [{scale: 1.2}] }, // Neon Pink for active
  markerAvatar: { width: 40, height: 40, borderRadius: 20 },
  defaultAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#333' },
  markerArrow: {
    width: 0, height: 0,
    borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 8,
    borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#00E5FF',
    marginTop: -2, elevation: 4
  },

  // DARK MODE CARDS
  carouselContainer: { position: 'absolute', bottom: 40, width: '100%' },
  card: {
    width: CARD_WIDTH, height: 110, backgroundColor: '#1E1E1E', // Dark Card
    borderRadius: 20, marginHorizontal: SPACING / 2,
    flexDirection: 'row', padding: 12,
    shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 10, elevation: 8,
    borderWidth: 1, borderColor: '#333'
  },
  cardImage: { width: 85, height: 85, borderRadius: 15, backgroundColor: '#333' },
  cardContent: { flex: 1, marginLeft: 12, justifyContent: 'center' },
  userRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  cardTitle: { fontWeight: 'bold', fontSize: 15, color: '#fff' },
  timeText: { fontSize: 10, color: '#FF4081', fontWeight: 'bold' },
  cardDesc: { fontSize: 12, color: '#aaa', marginBottom: 8 },
  cardFooter: { flexDirection: 'row', alignItems: 'center' },
  cardLoc: { fontSize: 11, color: '#00E5FF', marginLeft: 4, fontWeight: '700' },

  // FAB
  fab: {
    position: 'absolute', bottom: 170, right: 20,
    backgroundColor: '#222', width: 50, height: 50, borderRadius: 25,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: '#444',
    elevation: 8, shadowColor: '#000', shadowOpacity: 0.5
  }
});