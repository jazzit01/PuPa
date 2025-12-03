import React, { useState, useCallback, useRef } from 'react';
import { StyleSheet, View, Text, Dimensions, ActivityIndicator, TouchableOpacity, Alert } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import axios from 'axios';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';

// ⚠️ REPLACE WITH YOUR LAPTOP IP
const API_URL = 'http://10.67.94.150:8000'; 

// PUNE DEFAULT
const PUNE_REGION = {
  latitude: 18.5204,
  longitude: 73.8567,
  latitudeDelta: 0.0922,
  longitudeDelta: 0.0421,
};

export default function HotspotScreen() {
  const { userToken } = useAuth();
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const mapRef = useRef<MapView>(null); 

  const fetchHotspots = async () => {
    try {
      const response = await axios.get(`${API_URL}/posts/feed`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      // Filter: Only keep posts that actually have GPS data
      const geoPosts = response.data.filter((p: any) => p.location_lat && p.location_long);
      setPosts(geoPosts);
    } catch (error) {
      console.log("Map Error:", error);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchHotspots();
    }, [])
  );

  const handleRecenter = async () => {
    try {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert("Permission Denied", "Allow location to see where you are.");
        return;
      }
      let loc = await Location.getCurrentPositionAsync({});
      
      mapRef.current?.animateToRegion({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        latitudeDelta: 0.01, 
        longitudeDelta: 0.01,
      }, 1000);

    } catch (err) {
      console.log(err);
    }
  };

  return (
    <View style={styles.container}>
      {loading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color="#008080" />
        </View>
      ) : (
        <MapView
          ref={mapRef}
          style={styles.map}
          provider={PROVIDER_GOOGLE}
          initialRegion={PUNE_REGION}
          showsUserLocation={true}
          showsMyLocationButton={false} 
        >
          {posts.map((post) => (
            <Marker
              key={post.id}
              coordinate={{
                latitude: post.location_lat,
                longitude: post.location_long,
              }}
              title={`@${post.owner.username}`}
              description={post.content}
              pinColor="#008080"
            />
          ))}
        </MapView>
      )}
      
      <View style={styles.titleBox}>
        <Text style={styles.titleText}>PuPa Hotspots 🔥</Text>
      </View>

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
  
  titleBox: {
    position: 'absolute',
    top: 60,
    alignSelf: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    elevation: 5,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 5,
  },
  titleText: { fontWeight: 'bold', color: '#008080', fontSize: 16 },

  fab: {
    position: 'absolute',
    bottom: 100, 
    right: 20,
    backgroundColor: '#fff',
    width: 50, height: 50,
    borderRadius: 25,
    justifyContent: 'center', alignItems: 'center',
    elevation: 5,
    shadowColor: '#000', shadowOpacity: 0.3, shadowOffset: {width:0, height:2}, shadowRadius: 3,
  }
});