import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  SafeAreaView, Alert, ActivityIndicator, Keyboard 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';

// ⚠️ REPLACE WITH YOUR LAPTOP IP
const API_URL = 'http://10.67.94.150:8000'; 

export default function CreatePostScreen({ navigation }: any) {
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const { userToken } = useAuth(); // We need the token to prove who is posting

  const handlePost = async () => {
    if (!content.trim()) {
      Alert.alert("Empty Post", "You can't post thin air! 🌬️");
      return;
    }

    setLoading(true);
    try {
      // 1. Send Data to Backend
      // Note: We send the 'Authorization' header so the backend knows who we are.
      await axios.post(
        `${API_URL}/posts/`, 
        { content: content },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );

      setLoading(false);
      Alert.alert("Posted! 🎉", "Your thought is now live.");
      setContent(''); // Clear the box
      Keyboard.dismiss();
      
      // 2. Go back to Home Feed
      navigation.navigate('Home');

    } catch (error: any) {
      setLoading(false);
      Alert.alert("Error", "Could not create post. Check connection.");
      console.log(error);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      
      {/* HEADER */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>New Post</Text>
        <TouchableOpacity onPress={handlePost} disabled={loading} style={styles.postBtn}>
          {loading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={styles.postBtnText}>Post</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* INPUT AREA */}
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

      {/* TOOLBAR (Placeholder for Future Features) */}
      <View style={styles.toolbar}>
        <TouchableOpacity style={styles.toolBtn}>
          <Ionicons name="image-outline" size={24} color="#008080" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.toolBtn}>
          <Ionicons name="location-outline" size={24} color="#008080" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.toolBtn}>
          <Ionicons name="happy-outline" size={24} color="#008080" />
        </TouchableOpacity>
      </View>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: 40 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  postBtn: { backgroundColor: '#008080', paddingHorizontal: 20, paddingVertical: 8, borderRadius: 20 },
  postBtnText: { color: '#fff', fontWeight: 'bold' },
  
  inputContainer: { flex: 1, padding: 20 },
  input: { fontSize: 18, color: '#333', textAlignVertical: 'top', height: '100%' },
  
  toolbar: {
    flexDirection: 'row',
    padding: 15,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
    backgroundColor: '#fff',
  },
  toolBtn: { marginRight: 20 },
});