import React, { useState, useCallback } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity, FlatList,
  ActivityIndicator, SafeAreaView, Platform, RefreshControl, Image, Alert
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';
import { timeAgo } from '../utils/timeAgo';
import { useFocusEffect } from '@react-navigation/native';

export default function InboxScreen({ navigation }: any) {
  const { userToken, userData } = useAuth();
  const [conversations, setConversations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchInbox = async () => {
    try {
      const response = await axios.get(`${API_URL}/chat/inbox`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setConversations(response.data);
    } catch (error) {
      console.log("Inbox Error", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchInbox();
      const interval = setInterval(fetchInbox, 5000);
      return () => clearInterval(interval);
    }, [])
  );

  const handleDeleteConversation = (item: any) => {
    Alert.alert(
      "Delete Conversation",
      `Delete all messages with ${item.username}?`,
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Delete", 
          style: "destructive", 
          onPress: async () => {
            try {
              await axios.delete(`${API_URL}/chat/conversation/${item.other_user_id}`, {
                headers: { Authorization: `Bearer ${userToken}` }
              });
              fetchInbox(); // Refresh list immediately
            } catch (e) {
              Alert.alert("Error", "Could not delete chat");
            }
          } 
        }
      ]
    );
  };

  const renderItem = ({ item }: { item: any }) => {
    const isMe = item.last_msg_sender_id === userData?.user_id;
    // Bold if I am NOT the sender AND it is NOT read
    const isUnread = !isMe && !item.is_read; 

    return (
      <TouchableOpacity 
        style={styles.item} 
        onPress={() => navigation.navigate('Chat', { otherUserId: item.other_user_id, otherUsername: item.username })}
        onLongPress={() => handleDeleteConversation(item)}
      >
        {/* Avatar */}
        <View style={styles.avatarContainer}>
            {item.profile_image_url ? (
                <Image source={{ uri: `${API_URL}${item.profile_image_url}` }} style={styles.avatarImage} />
            ) : (
                <View style={styles.avatarPlaceholder}>
                    <Text style={styles.avatarText}>{item.username.charAt(0).toUpperCase()}</Text>
                </View>
            )}
        </View>

        <View style={styles.content}>
          <View style={styles.topRow}>
            {/* Show Full Name if available, else Username */}
            <Text style={[styles.name, isUnread && styles.boldText]}>
                {item.full_name || `@${item.username}`}
            </Text>
            <Text style={styles.time}>{timeAgo(item.timestamp)}</Text>
          </View>
          
          <View style={styles.msgRow}>
            <Text style={[styles.message, isUnread ? styles.boldText : styles.readText]} numberOfLines={1}>
                {isMe ? "You: " : ""}{item.last_message}
            </Text>
            {isUnread && <View style={styles.dot} />}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Messages</Text>
        <TouchableOpacity onPress={() => navigation.navigate('HomeTabs', { screen: 'Explore' })}>
            <Ionicons name="create-outline" size={24} color="#333" /> 
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color="#008080" /></View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.other_user_id.toString()}
          renderItem={renderItem}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchInbox(); }} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="chatbubbles-outline" size={50} color="#ccc" />
              <Text style={styles.emptyText}>No messages yet.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderBottomColor: '#eee' },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  
  item: { flexDirection: 'row', padding: 15, borderBottomWidth: 1, borderBottomColor: '#f9f9f9', alignItems: 'center' },
  
  avatarContainer: { marginRight: 15 },
  avatarImage: { width: 50, height: 50, borderRadius: 25 },
  avatarPlaceholder: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#e0f2f1', justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 20, color: '#008080', fontWeight: 'bold' },
  
  content: { flex: 1 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  msgRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  
  name: { fontSize: 16, color: '#333' },
  boldText: { fontWeight: 'bold', color: '#000' },
  readText: { color: '#666' },
  
  time: { fontSize: 12, color: '#999' },
  message: { fontSize: 14, flex: 1, marginRight: 10 },
  
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#008080' },
  
  empty: { alignItems: 'center', marginTop: 100 },
  emptyText: { fontSize: 18, fontWeight: 'bold', color: '#333', marginTop: 10 }
});
