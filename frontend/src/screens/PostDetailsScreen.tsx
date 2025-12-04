import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  SafeAreaView, FlatList, ActivityIndicator, KeyboardAvoidingView, Platform, Alert, Image 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import PostCard from '../components/PostCard';
import { timeAgo } from '../utils/timeAgo';

// ⚠️ REPLACE WITH YOUR LAPTOP IP
const API_URL = 'http://10.67.94.150:8000'; 

export default function PostDetailsScreen({ route, navigation }: any) {
  const { post } = route.params; // Get the post data passed from Home
  const { userToken } = useAuth();
  
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  // --- FETCH COMMENTS ---
  const fetchComments = async () => {
    try {
      // In a real app, we would have a specific endpoint like GET /posts/{id}/comments
      // For this MVP, we re-fetch the feed to get updated data, 
      // OR we just use the data passed. 
      // Let's assume we implement a specific endpoint later. 
      // For now, we simulate an empty list or use what we have.
      setLoading(false); 
    } catch (error) {
      setLoading(false);
    }
  };

  useEffect(() => { fetchComments(); }, []);

  // --- SEND COMMENT ---
  const handleSendComment = async () => {
    if (!newComment.trim()) return;

    setSending(true);
    try {
      await axios.post(`${API_URL}/posts/${post.id}/comment`, 
        { content: newComment },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
      
      // Add to list locally (Optimistic update)
      const newCommentObj = {
        id: Math.random(), // Temp ID
        content: newComment,
        username: "Me", // We can fix this later
        created_at: new Date().toISOString()
      };
      
      setComments([newCommentObj, ...comments]);
      setNewComment('');
      
    } catch (error) {
      Alert.alert("Error", "Failed to comment.");
    } finally {
      setSending(false);
    }
  };

  // --- HEADER ---
  const renderHeader = () => (
    <View style={{ marginBottom: 20 }}>
      {/* Show the Main Post */}
      <PostCard 
        {...post} // Pass all existing props
        onComment={() => {}} // Disable clicking comment again
        onPraise={() => {}} 
        onShoutout={() => {}}
      />
      <Text style={styles.sectionTitle}>Comments</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      
      {/* TOP BAR */}
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Post</Text>
        <View style={{width: 24}} /> 
      </View>

      <KeyboardAvoidingView 
        behavior={Platform.OS === "ios" ? "padding" : "height"} 
        style={{ flex: 1 }} 
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
      >
        <FlatList
          data={comments}
          keyExtractor={(item) => item.id.toString()}
          ListHeaderComponent={renderHeader}
          renderItem={({ item }) => (
            <View style={styles.commentItem}>
              <View style={styles.avatarSmall}>
                <Text style={styles.avatarTextSmall}>{item.username?.[0] || "U"}</Text>
              </View>
              <View style={styles.commentBubble}>
                <Text style={styles.commentUser}>@{item.username || "User"}</Text>
                <Text style={styles.commentText}>{item.content}</Text>
              </View>
            </View>
          )}
          ListEmptyComponent={<Text style={styles.emptyText}>No comments yet. Start the conversation! 💬</Text>}
          contentContainerStyle={{ paddingBottom: 100 }}
        />

        {/* INPUT BOX */}
        <View style={styles.inputBar}>
          <TextInput 
            style={styles.input} 
            placeholder="Write a comment..." 
            value={newComment}
            onChangeText={setNewComment}
          />
          <TouchableOpacity onPress={handleSendComment} disabled={sending}>
            {sending ? <ActivityIndicator color="#008080" /> : <Ionicons name="send" size={24} color="#008080" />}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  navBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 15, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  navTitle: { fontSize: 18, fontWeight: 'bold' },
  
  sectionTitle: { fontSize: 16, fontWeight: 'bold', marginLeft: 15, marginBottom: 10, color: '#666' },
  
  commentItem: { flexDirection: 'row', paddingHorizontal: 15, marginBottom: 15 },
  avatarSmall: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#ddd', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  avatarTextSmall: { fontSize: 12, fontWeight: 'bold' },
  commentBubble: { backgroundColor: '#f0f2f5', padding: 10, borderRadius: 15, flex: 1 },
  commentUser: { fontWeight: 'bold', fontSize: 12, marginBottom: 2 },
  commentText: { fontSize: 14 },
  
  emptyText: { textAlign: 'center', color: '#999', marginTop: 20 },

  inputBar: { flexDirection: 'row', alignItems: 'center', padding: 10, borderTopWidth: 1, borderTopColor: '#f0f0f0', backgroundColor: '#fff' },
  input: { flex: 1, backgroundColor: '#f0f2f5', borderRadius: 20, paddingHorizontal: 15, paddingVertical: 8, marginRight: 10 },
});