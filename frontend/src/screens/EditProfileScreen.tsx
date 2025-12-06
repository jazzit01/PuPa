import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  SafeAreaView, ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';

export default function EditProfileScreen({ route, navigation }: any) {
  const { currentProfile } = route.params; // Pass current data so we can edit it
  const { userToken } = useAuth();
  
  const [fullName, setFullName] = useState(currentProfile.full_name || '');
  const [bio, setBio] = useState(currentProfile.bio || '');
  const [image, setImage] = useState<string | null>(currentProfile.profile_image_url ? `${API_URL}${currentProfile.profile_image_url}` : null);
  const [loading, setLoading] = useState(false);

  const pickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1], // Square aspect ratio for avatars
      quality: 0.5,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  const handleSave = async () => {
    setLoading(true);
    try {
      let serverImageUrl = currentProfile.profile_image_url; // Default to old image

      // 1. If image changed (it's a local URI), upload it
      if (image && image.startsWith('file')) {
        const formData = new FormData();
        // @ts-ignore
        formData.append('file', { uri: image, name: 'avatar.jpg', type: 'image/jpeg' });

        const uploadRes = await axios.post(`${API_URL}/posts/upload`, formData, {
          headers: { 'Content-Type': 'multipart/form-data', Authorization: `Bearer ${userToken}` }
        });
        serverImageUrl = uploadRes.data.url;
      }

      // 2. Update Profile Data
      await axios.put(`${API_URL}/users/me`, {
        full_name: fullName,
        bio: bio,
        profile_image_url: serverImageUrl
      }, {
        headers: { Authorization: `Bearer ${userToken}` }
      });

      Alert.alert("Success", "Profile Updated!");
      navigation.goBack(); // Go back to Profile

    } catch (error) {
      Alert.alert("Error", "Could not update profile.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Edit Profile</Text>
        <TouchableOpacity onPress={handleSave} disabled={loading}>
          {loading ? <ActivityIndicator color="#008080" /> : <Text style={styles.saveText}>Save</Text>}
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        {/* AVATAR PICKER */}
        <TouchableOpacity style={styles.avatarContainer} onPress={pickImage}>
          {image ? (
            <Image source={{ uri: image }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.placeholder]}>
                <Ionicons name="camera" size={40} color="#fff" />
            </View>
          )}
          <View style={styles.editBadge}>
            <Ionicons name="pencil" size={12} color="#fff" />
          </View>
        </TouchableOpacity>

        {/* INPUTS */}
        <Text style={styles.label}>Full Name / Business Name</Text>
        <TextInput 
          style={styles.input} 
          value={fullName} 
          onChangeText={setFullName} 
        />

        <Text style={styles.label}>Bio</Text>
        <TextInput 
          style={[styles.input, styles.bioInput]} 
          value={bio} 
          onChangeText={setBio} 
          multiline 
          placeholder="Tell us about your vibe..."
          maxLength={150}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderBottomColor: '#eee' },
  title: { fontSize: 18, fontWeight: 'bold' },
  cancelText: { fontSize: 16, color: '#666' },
  saveText: { fontSize: 16, color: '#008080', fontWeight: 'bold' },
  
  content: { padding: 20, alignItems: 'center' },
  avatarContainer: { marginBottom: 30, position: 'relative' },
  avatar: { width: 120, height: 120, borderRadius: 60 },
  placeholder: { backgroundColor: '#ccc', justifyContent: 'center', alignItems: 'center' },
  editBadge: { position: 'absolute', bottom: 5, right: 5, backgroundColor: '#008080', width: 30, height: 30, borderRadius: 15, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#fff' },
  
  label: { alignSelf: 'flex-start', fontSize: 14, fontWeight: '600', color: '#666', marginBottom: 8, marginTop: 15 },
  input: { width: '100%', borderBottomWidth: 1, borderBottomColor: '#ddd', paddingVertical: 10, fontSize: 16 },
  bioInput: { height: 80, textAlignVertical: 'top' },
});