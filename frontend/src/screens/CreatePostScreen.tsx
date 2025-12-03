import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  SafeAreaView, Alert, ActivityIndicator, Keyboard, 
  KeyboardAvoidingView, Platform 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import * as Location from 'expo-location';
import { useAuth } from '../context/AuthContext';

// ⚠️ REPLACE WITH YOUR LAPTOP IP
const API_URL = 'http://10.67.94.150:8000'; 

export default function CreatePostScreen({ navigation }: any) {
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [locLoading, setLocLoading] = useState(false);
  
  // State now holds name too!
  const [location, setLocation] = useState<{lat: number, long: number, name: string} | null>(null);
  
  const { userToken } = useAuth(); 

  const toggleLocation = async () => {
    if (location) {
      setLocation(null);
      return;
    }

    setLocLoading(true);
    try {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert("Permission Denied", "Allow location to tag your post.");
        setLocLoading(false); return;
      }

      // 1. Get Coordinates
      let loc = await Location.getCurrentPositionAsync({});
      
      // 2. Get Name (Reverse Geocode)
      let reverseGeocode = await Location.reverseGeocodeAsync({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude
      });

      // 3. Format the Name (e.g., "Wanowrie, Pune")
      let placeName = "Hotspot";
      if (reverseGeocode.length > 0) {
        const place = reverseGeocode[0];
        // Try to get specific area, fall back to city
        placeName = place.district || place.city || place.subregion || "Unknown Location";
        if (place.name && place.name !== placeName) {
            placeName = `${place.name}, ${placeName}`;
        }
      }

      setLocation({ 
        lat: loc.coords.latitude, 
        long: loc.coords.longitude,
        name: placeName 
      });
      
    } catch (err) {
      Alert.alert("Error", "Could not fetch location.");
    }
    setLocLoading(false);
  };

  const handlePost = async () => {
    if (!content.trim()) {
      Alert.alert("Empty Post", "You can't post thin air! 🌬️");
      return;
    }

    setLoading(true);
    try {
      await axios.post(
        `${API_URL}/posts/`, 
        { 
          content: content,
          latitude: location ? location.lat : null,
          longitude: location ? location.long : null,
          location_name: location ? location.name : null // <--- SEND NAME
        },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );

      setLoading(false);
      Alert.alert("Posted! 🎉", "Your thought is now live.");
      setContent('');
      setLocation(null);
      Keyboard.dismiss();
      navigation.navigate('Home');

    } catch (error: any) {
      setLoading(false);
      Alert.alert("Error", "Could not create post.");
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView 
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
        keyboardVerticalOffset={0} 
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="close" size={28} color="#333" />
          </TouchableOpacity>
          <TouchableOpacity onPress={handlePost} disabled={loading} style={[styles.postBtn, !content.trim() && styles.disabledBtn]}>
            {loading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.postBtnText}>Post</Text>}
          </TouchableOpacity>
        </View>

        <View style={styles.inputContainer}>
          <TextInput
            style={styles.input}
            placeholder="What's on your mind? 💭"
            placeholderTextColor="#999"
            multiline
            value={content}
            onChangeText={setContent}
            autoFocus={true}
          />
        </View>

        {/* SHOW LOCATION NAME */}
        {location && (
          <View style={styles.indicatorContainer}>
            <View style={styles.indicatorBadge}>
              <Ionicons name="location" size={14} color="#fff" />
              <Text style={styles.indicatorText}> {location.name}</Text>
              <TouchableOpacity onPress={() => setLocation(null)}>
                <Ionicons name="close-circle" size={16} color="#fff" style={{marginLeft: 5}} />
              </TouchableOpacity>
            </View>
          </View>
        )}

        <View style={styles.toolbar}>
          <TouchableOpacity style={styles.toolBtn}>
            <Ionicons name="image-outline" size={26} color="#999" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.toolBtn} onPress={toggleLocation}>
            {locLoading ? <ActivityIndicator size="small" color="#008080" /> : <Ionicons name={location ? "location" : "location-outline"} size={26} color={location ? "#008080" : "#999"} />}
          </TouchableOpacity>
          <TouchableOpacity style={styles.toolBtn}>
            <Ionicons name="happy-outline" size={26} color="#999" />
          </TouchableOpacity>
          <Text style={styles.charCount}>{content.length}/280</Text>
        </View>

      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  postBtn: { backgroundColor: '#008080', paddingHorizontal: 20, paddingVertical: 8, borderRadius: 20 },
  disabledBtn: { backgroundColor: '#ccc' },
  postBtnText: { color: '#fff', fontWeight: 'bold' },
  inputContainer: { flex: 1, padding: 20 },
  input: { fontSize: 18, color: '#333', textAlignVertical: 'top', height: '100%' },
  indicatorContainer: { paddingHorizontal: 20, paddingBottom: 10, flexDirection: 'row' },
  indicatorBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#008080', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 15 },
  indicatorText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  toolbar: { flexDirection: 'row', alignItems: 'center', padding: 15, borderTopWidth: 1, borderTopColor: '#f0f0f0', backgroundColor: '#fff' },
  toolBtn: { marginRight: 25 },
  charCount: { marginLeft: 'auto', color: '#ccc', fontSize: 12 },
});