import React, { useState, useCallback, useRef } from 'react';
import { 
  StyleSheet, View, Text, Dimensions, ActivityIndicator, 
  TouchableOpacity, Image, Platform 
} from 'react-native';
import MapView, { Marker, Callout, PROVIDER_GOOGLE } from 'react-native-maps';
import axios from 'axios';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '../config';

// DEFAULT: Pune City Center
const PUNE_REGION = {
  latitude: 18.5204,
  longitude: 73.8567,
  latitudeDelta: 0.05,
  longitudeDelta: 0.05,
};

export default function HotspotScreen() {
  const { userToken } = useAuth();
  const navigation = useNavigation();
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const mapRef = useRef<MapView>(null); 

  // 1. Fetch Posts with Location Data
  const fetchHotspots = async () => {
    try {
      const response = await axios.get(`${API_URL}/posts/feed`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      // Filter: Only keep posts that actually have coordinates
      const withLoc = response.data.filter((p: any) => p.location_lat && p.location_long);
      setPosts(withLoc);
    } catch (error) {
      console.log("Hotspot Error", error);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => {
    fetchHotspots();
  }, []));

  // 2. Locate User & Zoom In
  const handleRecenter = async () => {
    let { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return;
    
    let loc = await Location.getCurrentPositionAsync({});
    mapRef.current?.animateToRegion({
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      latitudeDelta: 0.02, // Zoom in closer
      longitudeDelta: 0.02,
    });
  };

  return (
    <View style={styles.container}>
      {loading ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#008080" /></View>
      ) : (
        <MapView
          ref={mapRef}
          style={styles.map}
          provider={PROVIDER_GOOGLE}
          initialRegion={PUNE_REGION}
          showsUserLocation={true}
          showsMyLocationButton={false} // We use our custom FAB
        >
          {posts.map((post) => (
            <Marker
              key={post.id}
              coordinate={{
                latitude: post.location_lat,
                longitude: post.location_long,
              }}
            >
              {/* CUSTOM MARKER: User Avatar or Flame */}
              <View style={styles.markerContainer}>
                 <View style={styles.markerBubble}>
                    {post.owner.profile_image_url ? (
                         <Image 
                           source={{ uri: `${API_URL}${post.owner.profile_image_url}` }} 
                           style={styles.markerAvatar} 
                         />
                    ) : (
                         <Ionicons name="flame" size={20} color="#ff6f00" />
                    )}
                 </View>
                 <View style={styles.markerArrow} />
              </View>

              {/* CUSTOM CALLOUT: The "Popup" when clicked */}
              <Callout tooltip onPress={() => {
                  // @ts-ignore
                  navigation.navigate('PostDetails', { post });
              }}>
                <View style={styles.calloutContainer}>
                  <Text style={styles.calloutUser}>@{post.owner.username}</Text>
                  <Text style={styles.calloutText} numberOfLines={2}>{post.content}</Text>
                  {post.image_url && (
                    <Image 
                      source={{ uri: `${API_URL}${post.image_url}` }} 
                      style={styles.calloutImage} 
                    />
                  )}
                  <Text style={styles.calloutFooter}>Tap to view</Text>
                </View>
              </Callout>
            </Marker>
          ))}
        </MapView>
      )}
      
      {/* Floating Header */}
      <View style={styles.titleBox}>
        <Text style={styles.titleText}>PuPa Hotspots 🔥</Text>
      </View>

      {/* Recenter Button */}
      <TouchableOpacity style={styles.fab} onPress={handleRecenter}>
        <Ionicons name="locate" size={28} color="#008080" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  map: { width: Dimensions.get('window').width, height: Dimensions.get('window').height },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  
  // Header
  titleBox: {
    position: 'absolute', top: 60, alignSelf: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 20, paddingVertical: 10,
    borderRadius: 25, elevation: 5,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 5,
  },
  titleText: { fontSize: 16, fontWeight: 'bold', color: '#008080' },
  
  // Custom Marker
  markerContainer: { alignItems: 'center' },
  markerBubble: {
    backgroundColor: '#fff', padding: 5, borderRadius: 20,
    elevation: 4, shadowColor: '#000', shadowOpacity: 0.3, shadowOffset: { width: 0, height: 2 }
  },
  markerAvatar: { width: 30, height: 30, borderRadius: 15 },
  markerArrow: {
    width: 0, height: 0,
    backgroundColor: 'transparent',
    borderStyle: 'solid',
    borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 8,
    borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#fff',
    marginTop: -2,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 2,
  },

  // Callout (Popup)
  calloutContainer: {
    width: 200, backgroundColor: '#fff', borderRadius: 10, padding: 10,
    alignItems: 'center', elevation: 5, marginBottom: 5
  },
  calloutUser: { fontWeight: 'bold', color: '#008080', marginBottom: 4 },
  calloutText: { fontSize: 12, color: '#333', textAlign: 'center', marginBottom: 5 },
  calloutImage: { width: 180, height: 100, borderRadius: 8, marginBottom: 5 },
  calloutFooter: { fontSize: 10, color: '#999', marginTop: 2 },

  // FAB
  fab: {
    position: 'absolute', bottom: 110, right: 20,
    backgroundColor: '#fff', width: 50, height: 50, borderRadius: 25,
    justifyContent: 'center', alignItems: 'center',
    elevation: 5, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 5,
  }
});