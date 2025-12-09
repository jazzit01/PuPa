import React, { useState, useEffect, useCallback } from 'react';
import { StyleSheet, View, Text, ActivityIndicator } from 'react-native';
import MapView, { Marker, Callout } from 'react-native-maps';
import * as Location from 'expo-location';
import axios from 'axios';
import { useFocusEffect } from '@react-navigation/native';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';

export default function HotspotScreen() {
  const { userToken } = useAuth();
  const [location, setLocation] = useState<any>(null);
  const [hotspots, setHotspots] = useState<any[]>([]);

  // 1. Get User Location (Simple)
  useEffect(() => {
    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      
      let loc = await Location.getCurrentPositionAsync({});
      setLocation({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        latitudeDelta: 0.0922,
        longitudeDelta: 0.0421,
      });
    })();
  }, []);

  // 2. Fetch Pins (The Sprint 4 Logic)
  const fetchHotspots = async () => {
    try {
      console.log("Fetching Hotspots...");
      const res = await axios.get(`${API_URL}/posts/feed`, { 
        headers: { Authorization: `Bearer ${userToken}` }
      });
      
      // Filter posts that have a location
      const validPins = res.data.filter((p: any) => p.location_lat && p.location_long);
      
      console.log(`Pins Found: ${validPins.length}`);
      setHotspots(validPins);
    } catch (e) { 
        console.log("Map Error:", e); 
    }
  };

  useFocusEffect(useCallback(() => { fetchHotspots(); }, []));

  return (
    <View style={styles.container}>
      {location ? (
        <MapView 
            style={styles.map} 
            initialRegion={location}
            showsUserLocation={true}
        >
            {hotspots.map((h) => (
                <Marker
                    key={h.id}
                    coordinate={{ 
                      latitude: Number(h.location_lat), 
                      longitude: Number(h.location_long) 
                    }}
                    pinColor="teal"
                >
                    <Callout>
                        <View style={{width: 150, padding: 5}}>
                            <Text style={{fontWeight:'bold', color:'#008080'}}>@{h.owner.username}</Text>
                            <Text numberOfLines={2}>{h.content}</Text>
                        </View>
                    </Callout>
                </Marker>
            ))}
        </MapView>
      ) : (
        <View style={styles.center}><ActivityIndicator size="large" color="#008080" /></View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { width: '100%', height: '100%' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' }
});