import React, { useState, useRef } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  SafeAreaView, Alert, ActivityIndicator, Keyboard, 
  KeyboardAvoidingView, Platform, Image, Modal, Dimensions
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import MapView from 'react-native-maps'; 
import { EmojiKeyboard } from 'rn-emoji-keyboard'; // <--- CORRECT IMPORT
import { useAuth } from '../context/AuthContext';
<<<<<<< HEAD
import { API_URL } from '../config';
=======
import { API_URL } from '../config'; 

const { height } = Dimensions.get('window');
>>>>>>> 7485fa343b1a9a2a1101c9617c5760f618e37cc7

export default function CreatePostScreen({ navigation }: any) {
  const { userToken } = useAuth(); 
  
  const [content, setContent] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  
  // Location Logic
  const [location, setLocation] = useState<{lat: number, long: number, name: string} | null>(null);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [mapRegion, setMapRegion] = useState<any>(null);
  const [isLocLoading, setIsLocLoading] = useState(false);
  
  // Emoji Logic
  const [isEmojiOpen, setIsEmojiOpen] = useState(false);

  // --- 1. PICK IMAGE ---
  const pickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      // We use MediaTypeOptions because your version requires it (ignore deprecation warning for now)
      mediaTypes: ImagePicker.MediaTypeOptions.Images, 
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.5,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  // --- 2. LOCATION: OPEN MAP PICKER ---
  const openLocationPicker = async () => {
    if (location) { 
        Alert.alert("Remove Location?", "", [
            { text: "Cancel", style: "cancel" },
            { text: "Remove", style: "destructive", onPress: () => setLocation(null) }
        ]);
        return; 
    }

    setIsLocLoading(true);
    try {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { Alert.alert("Permission Denied"); setIsLocLoading(false); return; }
      
      let loc = await Location.getCurrentPositionAsync({});
      setMapRegion({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        latitudeDelta: 0.005,
        longitudeDelta: 0.005,
      });
      setShowMapPicker(true);
    } catch (err) { Alert.alert("Error", "Could not get GPS."); }
    setIsLocLoading(false);
  };

  // --- 3. LOCATION: CONFIRM SELECTION ---
  const confirmLocation = async () => {
    setShowMapPicker(false);
    
    try {
        let reverseGeocode = await Location.reverseGeocodeAsync({ 
            latitude: mapRegion.latitude, 
            longitude: mapRegion.longitude 
        });
        
        let placeName = "Pinned Location";
        if (reverseGeocode.length > 0) {
            const p = reverseGeocode[0];
            placeName = p.name || p.street || p.district || "Unknown Place";
        }
        
        setLocation({ 
            lat: mapRegion.latitude, 
            long: mapRegion.longitude, 
            name: placeName 
        });
        
    } catch (e) {
        setLocation({ 
            lat: mapRegion.latitude, 
            long: mapRegion.longitude, 
            name: "Custom Pin 📍" 
        });
    }
  };

  // --- 4. SUBMIT POST ---
  const handlePost = async () => {
    if (!content.trim() && !image) {
      Alert.alert("Empty Post", "Add some text or a photo!");
      return;
    }

    setLoading(true);
    try {
      let serverImageUrl = null;

      if (image) {
        const formData = new FormData();
        // @ts-ignore
        formData.append('file', { uri: image, name: 'photo.jpg', type: 'image/jpeg' });

        const uploadRes = await axios.post(`${API_URL}/posts/upload`, formData, {
          headers: { 'Content-Type': 'multipart/form-data', Authorization: `Bearer ${userToken}` }
        });
        serverImageUrl = uploadRes.data.url;
      }

      await axios.post(
        `${API_URL}/posts/`, 
        { 
          content: content,
          image_url: serverImageUrl,
          latitude: location ? location.lat : null,
          longitude: location ? location.long : null,
          location_name: location ? location.name : null
        },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );

      setLoading(false);
      Alert.alert("Posted! 📸", "Your vibe is live.");
      setContent('');
      setLocation(null);
      setImage(null);
      Keyboard.dismiss();
      navigation.navigate('Home');

    } catch (error: any) {
      setLoading(false);
      Alert.alert("Error", "Could not create post.");
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Main Content Area */}
      <View style={{flex: 1}}>
        {/* HEADER */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="close" size={28} color="#333" />
          </TouchableOpacity>
          <TouchableOpacity onPress={handlePost} disabled={loading} style={[styles.postBtn, (!content.trim() && !image) && styles.disabledBtn]}>
            {loading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.postBtnText}>Post</Text>}
          </TouchableOpacity>
        </View>

        {/* INPUT AREA */}
        <View style={styles.inputContainer}>
          <TextInput
            style={styles.input}
            placeholder="What's happening? 💭"
            placeholderTextColor="#999"
            multiline
            value={content}
            onChangeText={setContent}
            onFocus={() => setIsEmojiOpen(false)} // Close emoji if typing
          />
          
          {image && (
            <View style={styles.previewContainer}>
              <Image source={{ uri: image }} style={styles.previewImage} />
              <TouchableOpacity style={styles.removeImgBtn} onPress={() => setImage(null)}>
                <Ionicons name="close-circle" size={24} color="#fff" />
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* LOCATION BADGE */}
        {location && (
          <View style={styles.indicatorContainer}>
            <TouchableOpacity style={styles.indicatorBadge} onPress={() => setLocation(null)}>
              <Ionicons name="location" size={14} color="#fff" style={{marginRight: 4}} />
              <Text style={styles.indicatorText}>{location.name}</Text>
              <Ionicons name="close-circle" size={16} color="rgba(255,255,255,0.8)" style={{marginLeft: 6}} />
            </TouchableOpacity>
          </View>
        )}

        {/* TOOLBAR */}
        <View style={styles.toolbar}>
          <TouchableOpacity style={styles.toolBtn} onPress={pickImage}>
            <Ionicons name={image ? "image" : "image-outline"} size={26} color={image ? "#008080" : "#999"} />
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.toolBtn} onPress={openLocationPicker}>
            {isLocLoading ? (
                <ActivityIndicator size="small" color="#008080" />
            ) : (
                <Ionicons name={location ? "location" : "location-outline"} size={26} color={location ? "#008080" : "#999"} />
            )}
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.toolBtn} 
            onPress={() => {
                Keyboard.dismiss(); 
                setIsEmojiOpen(!isEmojiOpen); 
            }}
          >
            <Ionicons name="happy-outline" size={26} color={isEmojiOpen ? "#008080" : "#999"} />
          </TouchableOpacity>
          
          <Text style={styles.charCount}>{content.length}/280</Text>
        </View>

        {/* EMOJI KEYBOARD (Rendered Conditionally) */}
        {isEmojiOpen && (
            <View style={{height: 300}}>
                <EmojiKeyboard 
                    onEmojiSelected={(emoji) => setContent(prev => prev + emoji.emoji)}
                    categoryPosition="bottom"
                    enableRecentlyUsed={true}
                    enableSearchBar={true}
                    theme={{
                        container: '#ffffff',
                        header: '#ffffff',
                        search: {
                            background: '#f0f0f0',
                            text: '#333333',
                            placeholder: '#999999',
                            icon: '#999999',
                        },
                    }}
                />
            </View>
        )}
      </View>

      {/* --- MAP PICKER MODAL --- */}
      <Modal visible={showMapPicker} animationType="slide">
          <View style={styles.mapContainer}>
              <View style={styles.mapHeader}>
                  <TouchableOpacity onPress={() => setShowMapPicker(false)} style={styles.cancelMapBtn}>
                      <Text style={styles.cancelMapText}>Cancel</Text>
                  </TouchableOpacity>
                  <Text style={styles.mapTitle}>Drag to Pin 📍</Text>
                  <TouchableOpacity onPress={confirmLocation} style={styles.confirmMapBtn}>
                      <Text style={styles.confirmMapText}>Pick Here</Text>
                  </TouchableOpacity>
              </View>

              <View style={{flex: 1, position: 'relative'}}>
                  <MapView 
                      style={styles.map}
                      initialRegion={mapRegion}
                      onRegionChangeComplete={(region) => setMapRegion(region)}
                      showsUserLocation={true}
                  />
                  {/* Fixed Center Pin */}
                  <View style={styles.centerMarker}>
                      <Ionicons name="location" size={40} color="#E91E63" />
                  </View>
              </View>
          </View>
      </Modal>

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
  input: { fontSize: 18, color: '#333', textAlignVertical: 'top', minHeight: 100 },
  
  previewContainer: { marginTop: 20, position: 'relative' },
  previewImage: { width: '100%', height: 200, borderRadius: 10 },
  removeImgBtn: { position: 'absolute', top: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 15 },

  indicatorContainer: { paddingHorizontal: 20, paddingBottom: 10, flexDirection: 'row' },
  indicatorBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#008080', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  indicatorText: { color: '#fff', fontSize: 13, fontWeight: '600' },

  toolbar: { flexDirection: 'row', alignItems: 'center', padding: 15, borderTopWidth: 1, borderTopColor: '#f0f0f0', backgroundColor: '#fff' },
  toolBtn: { marginRight: 25 },
  charCount: { marginLeft: 'auto', color: '#ccc', fontSize: 12 },

  // Map Picker Styles
  mapContainer: { flex: 1, backgroundColor: '#fff' },
  mapHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderBottomColor: '#eee', paddingTop: 50 },
  mapTitle: { fontWeight: 'bold', fontSize: 16 },
  cancelMapBtn: { padding: 5 },
  cancelMapText: { color: '#666', fontSize: 16 },
  confirmMapBtn: { backgroundColor: '#008080', paddingHorizontal: 15, paddingVertical: 8, borderRadius: 20 },
  confirmMapText: { color: '#fff', fontWeight: 'bold' },
  map: { width: '100%', height: '100%' },
  centerMarker: { 
    position: 'absolute', top: '50%', left: '50%', 
    marginTop: -40, marginLeft: -20, 
    zIndex: 10 
  }
});