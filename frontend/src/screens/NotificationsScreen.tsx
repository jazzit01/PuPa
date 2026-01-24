import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, FlatList, Image, TouchableOpacity, 
  SafeAreaView, ActivityIndicator, Platform 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useUnread } from '../context/UnreadContext';
import { API_URL } from '../config';
import { timeAgo } from '../utils/timeAgo';

export default function NotificationsScreen({ navigation }: any) {
  const { userToken } = useAuth();
  const { refreshUnread } = useUnread(); // To update the badge instantly
  
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = async () => {
    try {
      const response = await axios.get(`${API_URL}/users/notifications`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setNotifications(response.data);
      
      // [PuPa FIX] Mark all as read when opening screen
      await axios.post(`${API_URL}/notifications/mark_all_read`, {}, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      
      // Update the global badge count (remove the dot)
      refreshUnread();

      // ✅ FIX: Update UI locally so green highlight disappears
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));

    } catch (error) {
      console.log("Notif Error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const getIcon = (type: string) => {
    switch(type) {
        case 'like': return <Ionicons name="heart" size={20} color="#E91E63" />;
        case 'comment': return <Ionicons name="chatbubble" size={20} color="#008080" />;
        case 'follow': return <Ionicons name="person-add" size={20} color="#2196F3" />;
        default: return <Ionicons name="notifications" size={20} color="#666" />;
    }
  };

  const getMessage = (item: any) => {
    switch(item.type) {
        case 'like': return `liked your post.`;
        case 'comment': return `commented on your post.`;
        case 'follow': return `started following you.`;
        default: return `interacted with you.`;
    }
  };

  const renderItem = ({ item }: { item: any }) => (
    <TouchableOpacity 
      style={[styles.item, !item.is_read && styles.unreadItem]}
      activeOpacity={0.7}
      onPress={() => {
        if (item.post_id) {
            navigation.navigate("PostDetails", { postId: item.post_id });
            // For now, just placeholder or navigation logic
        } else if (item.sender?.id) {
            navigation.navigate("UserProfile", { userId: item.sender.id });
        }
      }}
    >
      {/* Sender Avatar */}
      <Image 
        source={{ uri: item.sender.profile_image_url ? `${API_URL}${item.sender.profile_image_url}` : 'https://via.placeholder.com/50' }} 
        style={styles.avatar} 
      />
      
      {/* Content */}
      <View style={styles.content}>
        <View style={styles.textRow}>
            <Text style={styles.username}>{item.sender.username}</Text>
            <Text style={styles.message}> {getMessage(item)}</Text>
        </View>
        <Text style={styles.time}>{timeAgo(item.created_at)}</Text>
      </View>

      {/* Trailing (Post Preview or Icon) */}
      <View style={styles.trailing}>
        {item.post_image ? (
            <Image source={{ uri: `${API_URL}${item.post_image}` }} style={styles.postPreview} />
        ) : (
            getIcon(item.type)
        )}
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Activity</Text>
        <View style={{width: 24}} /> 
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color="#008080" /></View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderItem}
          ListEmptyComponent={
            <View style={styles.center}>
                <Text style={{color: '#999', marginTop: 50}}>No new activity.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  
  item: { flexDirection: 'row', padding: 15, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#f9f9f9' },
  unreadItem: { backgroundColor: '#F0FDF4' }, // Light green tint for unread
  
  avatar: { width: 44, height: 44, borderRadius: 22, marginRight: 12 },
  content: { flex: 1 },
  textRow: { flexDirection: 'row', flexWrap: 'wrap' },
  username: { fontWeight: 'bold', fontSize: 14, color: '#333' },
  message: { fontSize: 14, color: '#555' },
  time: { fontSize: 12, color: '#999', marginTop: 4 },
  
  trailing: { marginLeft: 10 },
  postPreview: { width: 44, height: 44, borderRadius: 6 }
});