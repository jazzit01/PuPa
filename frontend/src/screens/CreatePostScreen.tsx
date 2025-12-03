import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  SafeAreaView, Alert, ActivityIndicator, Keyboard, 
  KeyboardAvoidingView, Platform, Image 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker'; // <--- NEW TOOL
import { useAuth } from '../context/AuthContext';

// ⚠️ REPLACE WITH YOUR LAPTOP IP
const API_URL = 'http://10.67.94.150:8000'; 

export default function CreatePostScreen({ navigation }: any) {
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [locLoading, setLocLoading] = useState(false);
  
  const [location, setLocation] = useState<{lat: number, long: number, name: string} | null>(null);
  const [image, setImage] = useState<string | null>(null); // Stores local URI of selected image
  
  const { userToken } = useAuth(); 

  // --- 1. PICK IMAGE ---
  const pickImage = async () => {
    // No permissions request is necessary for launching the image library
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.5, // Compress a bit to save speed
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  // --- 2. LOCATION LOGIC ---
  const toggleLocation = async () => {
    if (location) { setLocation(null); return; }
    setLocLoading(true);
    try {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { Alert.alert("Permission Denied"); setLocLoading(false); return; }
      let loc = await Location.getCurrentPositionAsync({});
      let reverseGeocode = await Location.reverseGeocodeAsync({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
      
      let placeName = "Hotspot";
      if (reverseGeocode.length > 0) {
        const place = reverseGeocode[0];
        placeName = place.district || place.city || place.subregion || "Unknown";
      }
      setLocation({ lat: loc.coords.latitude, long: loc.coords.longitude, name: placeName });
    } catch (err) { Alert.alert("Error", "Could not fetch location."); }
    setLocLoading(false);
  };

  // --- 3. SUBMIT POST ---
  const handlePost = async () => {
    if (!content.trim() && !image) {
      Alert.alert("Empty Post", "Add some text or a photo!");
      return;
    }

    setLoading(true);
    try {
      let serverImageUrl = null;

      // A. If there is an image, upload it first
      if (image) {
        const formData = new FormData();
        // @ts-ignore
        formData.append('file', {
          uri: image,
          name: 'photo.jpg',
          type: 'image/jpeg',
        });

        const uploadRes = await axios.post(`${API_URL}/posts/upload`, formData, {
          headers: { 
            'Content-Type': 'multipart/form-data',
            Authorization: `Bearer ${userToken}`
          }
        });
        serverImageUrl = uploadRes.data.url; // Get the backend path (/uploads/uuid.jpg)
      }

      // B. Create the Post with the URL
      await axios.post(
        `${API_URL}/posts/`, 
        { 
          content: content,
          image_url: serverImageUrl, // Send the path to DB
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
      console.log(error);
      Alert.alert("Error", "Could not create post.");
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }} keyboardVerticalOffset={0}>
        
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="close" size={28} color="#333" />
          </TouchableOpacity>
          <TouchableOpacity onPress={handlePost} disabled={loading} style={[styles.postBtn, (!content.trim() && !image) && styles.disabledBtn]}>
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
          
          {/* IMAGE PREVIEW */}
          {image && (
            <View style={styles.previewContainer}>
              <Image source={{ uri: image }} style={styles.previewImage} />
              <TouchableOpacity style={styles.removeImgBtn} onPress={() => setImage(null)}>
                <Ionicons name="close-circle" size={24} color="#fff" />
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* ATTACHMENT BADGE */}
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
          {/* IMAGE BUTTON */}
          <TouchableOpacity style={styles.toolBtn} onPress={pickImage}>
            <Ionicons name={image ? "image" : "image-outline"} size={26} color={image ? "#008080" : "#999"} />
          </TouchableOpacity>
          
          {/* LOCATION BUTTON */}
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
  input: { fontSize: 18, color: '#333', textAlignVertical: 'top', minHeight: 100 },
  
  // Image Preview
  previewContainer: { marginTop: 20, position: 'relative' },
  previewImage: { width: '100%', height: 200, borderRadius: 10 },
  removeImgBtn: { position: 'absolute', top: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 15 },

  indicatorContainer: { paddingHorizontal: 20, paddingBottom: 10, flexDirection: 'row' },
  indicatorBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#008080', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 15 },
  indicatorText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  toolbar: { flexDirection: 'row', alignItems: 'center', padding: 15, borderTopWidth: 1, borderTopColor: '#f0f0f0', backgroundColor: '#fff' },
  toolBtn: { marginRight: 25 },
  charCount: { marginLeft: 'auto', color: '#ccc', fontSize: 12 },
});