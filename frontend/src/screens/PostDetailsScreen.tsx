import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  SafeAreaView, FlatList, ActivityIndicator, KeyboardAvoidingView, Platform, Alert, Keyboard 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import PostCard from '../components/PostCard';
import { timeAgo } from '../utils/timeAgo';
import { API_URL } from '../config'; // <--- USING CENTRAL CONFIG

export default function PostDetailsScreen({ route, navigation }: any) {
  // Safe destructuring in case params are missing
  const post = route.params?.post;
  const { userToken } = useAuth();
  
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  // If no post data passed, go back
  if (!post) {
    navigation.goBack();
    return null;
  }

  const fetchComments = async () => {
    try {
      const response = await axios.get(`${API_URL}/posts/${post.id}/comments`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setComments(response.data);
    } catch (error) {
      console.log("Error fetching comments", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchComments(); }, []);

  const handleSendComment = async () => {
    if (!newComment.trim()) return;
    setSending(true);
    try {
      await axios.post(`${API_URL}/posts/${post.id}/comment`, 
        { content: newComment },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
      setNewComment('');
      Keyboard.dismiss();
      fetchComments(); // Refresh list
    } catch (error) {
      Alert.alert("Error", "Failed to comment.");
    } finally {
      setSending(false);
    }
  };

  const renderHeader = () => (
    <View style={{ marginBottom: 20 }}>
      {/* Re-render the post here so user sees context */}
      <PostCard 
        {...post} 
        onComment={() => {}} // Disable recursion
        onPraise={() => {}} 
        onShoutout={() => {}}
        onOptions={() => {}}
      />
      <View style={styles.divider}>
        <Text style={styles.sectionTitle}>Comments</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Conversation</Text>
        <View style={{width: 24}} /> 
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <FlatList
          data={comments}
          keyExtractor={(item) => item.id.toString()}
          ListHeaderComponent={renderHeader}
          renderItem={({ item }) => (
            <View style={styles.commentItem}>
              <View style={styles.avatarSmall}>
                <Text style={styles.avatarTextSmall}>{item.username?.charAt(0).toUpperCase() || "U"}</Text>
              </View>
              <View style={styles.commentBubble}>
                <View style={{flexDirection:'row', justifyContent:'space-between'}}>
                    <Text style={styles.commentUser}>@{item.username}</Text>
                    <Text style={styles.commentTime}>{timeAgo(item.created_at)}</Text>
                </View>
                <Text style={styles.commentText}>{item.content}</Text>
              </View>
            </View>
          )}
          ListEmptyComponent={!loading ? <Text style={styles.emptyText}>No comments yet. Start the vibe! 💬</Text> : null}
          contentContainerStyle={{ paddingBottom: 100 }}
        />

        <View style={styles.inputBar}>
          <TextInput 
            style={styles.input} 
            placeholder="Add a comment..." 
            value={newComment}
            onChangeText={setNewComment}
            multiline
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
  navTitle: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  divider: { paddingHorizontal: 15, marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: 'bold', color: '#666' },
  commentItem: { flexDirection: 'row', paddingHorizontal: 15, marginBottom: 15 },
  avatarSmall: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#e0f2f1', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  avatarTextSmall: { fontSize: 12, fontWeight: 'bold', color: '#008080' },
  commentBubble: { backgroundColor: '#f0f2f5', padding: 12, borderRadius: 15, flex: 1, borderTopLeftRadius: 2 },
  commentUser: { fontWeight: 'bold', fontSize: 13, marginBottom: 2, color: '#333' },
  commentTime: { fontSize: 10, color: '#999' },
  commentText: { fontSize: 14, color: '#444', lineHeight: 20 },
  emptyText: { textAlign: 'center', color: '#999', marginTop: 20 },
  inputBar: { flexDirection: 'row', alignItems: 'center', padding: 10, borderTopWidth: 1, borderTopColor: '#f0f0f0', backgroundColor: '#fff' },
  input: { flex: 1, backgroundColor: '#f0f2f5', borderRadius: 20, paddingHorizontal: 15, paddingVertical: 10, marginRight: 10, maxHeight: 100 },
});