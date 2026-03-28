import React, { useState, useRef } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  SafeAreaView, Alert, ActivityIndicator, Keyboard, 
  KeyboardAvoidingView, Platform, Image, Modal, Dimensions
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image as ImageIcon, Sparkles, MapPin, SmilePlus } from 'lucide-react-native';
import axios from 'axios';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import MapView from 'react-native-maps'; 
import { EmojiKeyboard } from 'rn-emoji-keyboard'; 
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';

export default function CreatePostScreen({ navigation }: any) {
  const { userToken } = useAuth(); 
  const MAX_POST_LENGTH = 280;
  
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
  const promptIdeas = ['A campus thought', 'A late-night update', 'A clean image drop'];

  // --- 1. PICK IMAGE ---
  const pickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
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
            name: "Custom Pin" 
        });
    }
  };

  // --- 4. SUBMIT POST ---
  const handlePost = async () => {
    if (!content.trim() && !image) {
      Alert.alert("Empty Post", "Add some text or a photo!");
      return;
    }

    if (content.length > MAX_POST_LENGTH) {
      Alert.alert("Too Long", `Keep the text within ${MAX_POST_LENGTH} characters.`);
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
      Alert.alert("Posted", "Your post is now live.");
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
          <View style={styles.heroPanel}>
            <View style={styles.heroBadge}>
              <Sparkles size={14} color="#008080" />
              <Text style={styles.heroBadgeText}>Create Something Worth Opening</Text>
            </View>
            <Text style={styles.heroTitle}>Strong text. Clean image. Sharp location. Nothing extra.</Text>
            <View style={styles.promptRow}>
              {promptIdeas.map((idea) => (
                <TouchableOpacity key={idea} style={styles.promptChip} onPress={() => setContent((prev) => prev ? prev : `${idea}...`)}>
                  <Text style={styles.promptChipText}>{idea}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <TextInput
            style={styles.input}
            placeholder="Say something people will stop for."
            placeholderTextColor="#999"
            multiline
            value={content}
            onChangeText={(text) => setContent(text.slice(0, MAX_POST_LENGTH))}
            onFocus={() => setIsEmojiOpen(false)} // Close emoji if typing
          />
          
          {image && (
            <View style={styles.previewContainer}>
              <Image source={{ uri: image }} style={styles.previewImage} />
              <View style={styles.previewBadge}>
                <ImageIcon size={14} color="#fff" />
                <Text style={styles.previewBadgeText}>Image attached</Text>
              </View>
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
            <View style={styles.toolIconWrap}>
              <ImageIcon size={20} color={image ? "#008080" : "#999"} />
            </View>
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.toolBtn} onPress={openLocationPicker}>
            {isLocLoading ? (
                <ActivityIndicator size="small" color="#008080" />
            ) : (
                <View style={styles.toolIconWrap}>
                  <MapPin size={20} color={location ? "#008080" : "#999"} />
                </View>
            )}
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.toolBtn} 
            onPress={() => {
                Keyboard.dismiss(); 
                setIsEmojiOpen(!isEmojiOpen); 
            }}
          >
            <View style={styles.toolIconWrap}>
              <SmilePlus size={20} color={isEmojiOpen ? "#008080" : "#999"} />
            </View>
          </TouchableOpacity>
          
          <Text style={[styles.charCount, content.length > MAX_POST_LENGTH - 30 && styles.charCountWarn]}>
            {content.length}/{MAX_POST_LENGTH}
          </Text>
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
                  <Text style={styles.mapTitle}>Drag to pin</Text>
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
  heroPanel: { marginBottom: 18, padding: 18, borderRadius: 22, backgroundColor: '#FAFAFA', borderWidth: 1, borderColor: '#ECEEEE' },
  heroBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', backgroundColor: '#F0FDFD', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 12 },
  heroBadgeText: { marginLeft: 6, fontSize: 12, fontWeight: '700', color: '#006863' },
  heroTitle: { fontSize: 22, lineHeight: 28, fontWeight: '900', color: '#1F2727' },
  promptRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 },
  promptChip: { backgroundColor: '#fff', borderRadius: 999, borderWidth: 1, borderColor: '#ECEEEE', paddingHorizontal: 12, paddingVertical: 8, marginRight: 8, marginBottom: 8 },
  promptChipText: { fontSize: 12, fontWeight: '600', color: '#4D5A5A' },
  input: { fontSize: 18, color: '#333', textAlignVertical: 'top', minHeight: 120, lineHeight: 27 },
  
  previewContainer: { marginTop: 20, position: 'relative' },
  previewImage: { width: '100%', height: 240, borderRadius: 18 },
  previewBadge: { position: 'absolute', left: 12, top: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  previewBadgeText: { marginLeft: 6, color: '#fff', fontSize: 12, fontWeight: '700' },
  removeImgBtn: { position: 'absolute', top: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 15 },

  indicatorContainer: { paddingHorizontal: 20, paddingBottom: 10, flexDirection: 'row' },
  indicatorBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#008080', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  indicatorText: { color: '#fff', fontSize: 13, fontWeight: '600' },

  toolbar: { flexDirection: 'row', alignItems: 'center', padding: 15, borderTopWidth: 1, borderTopColor: '#f0f0f0', backgroundColor: '#fff' },
  toolBtn: { marginRight: 25 },
  toolIconWrap: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#F7FAFA', justifyContent: 'center', alignItems: 'center' },
  charCount: { marginLeft: 'auto', color: '#99A1A8', fontSize: 12, fontWeight: '700' },
  charCountWarn: { color: '#D97706' },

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
