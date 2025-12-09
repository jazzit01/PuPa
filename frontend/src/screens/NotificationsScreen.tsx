import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView, FlatList, 
  ActivityIndicator, Platform, Image, RefreshControl 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';
import { timeAgo } from '../utils/timeAgo';

export default function NotificationsScreen({ navigation }: any) {
  const { userToken } = useAuth();
  const [notifs, setNotifs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchNotifications = async () => {
    try {
      const response = await axios.get(`${API_URL}/users/notifications`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setNotifs(response.data);
    } catch (error) {
      console.log("Notif Error", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { fetchNotifications(); }, []);

  // --- ACTIONS ---
  const handlePress = (item: any) => {
    if (item.type === 'follow') {
        // Go to User Profile
        // We assume sender object has ID. If backend sends full object, use item.sender.id
        // Since we are using standard response, let's assume we can navigate via username lookup or ID
        // Ideally, backend should send sender_id explicitly. 
        // Based on your backend, 'sender' is nested object. 
        // You might need to update backend to ensure sender.id is included or look it up.
        // For now, let's try assuming the frontend has logic or modify backend slightly if needed.
        // ACTUALLY: The safest bet is:
        navigation.navigate('UserProfile', { userId: item.sender.id }); 
    } else if (item.post_id) {
        // Go to Post Details using ID
        navigation.navigate('PostDetails', { postId: item.post_id });
    }
  };

  const renderItem = ({ item }: { item: any }) => {
    let message = "";
    let icon = <Ionicons name="heart" size={16} color="#fff" />;
    let badgeColor = "#E91E63"; // Pink for Like

    if (item.type === 'like') {
        message = "liked your post.";
        badgeColor = "#E91E63";
        icon = <Ionicons name="heart" size={12} color="#fff" />;
    } else if (item.type === 'comment') {
        message = "commented on your post.";
        badgeColor = "#4CAF50"; // Green for Comment
        icon = <Ionicons name="chatbubble" size={12} color="#fff" />;
    } else if (item.type === 'follow') {
        message = "started following you.";
        badgeColor = "#2196F3"; // Blue for Follow
        icon = <Ionicons name="person-add" size={12} color="#fff" />;
    }

    return (
      <TouchableOpacity style={styles.itemContainer} onPress={() => handlePress(item)}>
        {/* AVATAR WITH BADGE */}
        <View style={styles.avatarWrapper}>
            {item.sender.profile_image_url ? (
                <Image source={{ uri: `${API_URL}${item.sender.profile_image_url}` }} style={styles.avatar} />
            ) : (
                <View style={[styles.avatar, styles.placeholderAvatar]}>
                    <Text style={styles.avatarText}>{(item.sender.username || "?").charAt(0).toUpperCase()}</Text>
                </View>
            )}
            
            {/* Small Badge Icon overlay */}
            <View style={[styles.iconBadge, { backgroundColor: badgeColor }]}>
                {icon}
            </View>
        </View>

        {/* TEXT CONTENT */}
        <View style={styles.textContainer}>
            <Text style={styles.mainText}>
                <Text style={styles.username}>@{item.sender.username}</Text> <Text style={styles.actionText}>{message}</Text>
            </Text>
            <Text style={styles.timeText}>{timeAgo(item.created_at)}</Text>
        </View>

        {/* RIGHT SIDE (Follow Button OR Post Preview) */}
        {item.type === 'follow' ? (
            <TouchableOpacity style={styles.followBtn}>
                <Text style={styles.followText}>Follow</Text>
            </TouchableOpacity>
        ) : (
            item.post_image ? (
                <Image source={{ uri: `${API_URL}${item.post_image}` }} style={styles.postPreview} />
            ) : null
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Activity</Text>
        <View style={{width: 24}} /> 
      </View>

      {/* List */}
      {loading ? (
        <View style={styles.center}><ActivityIndicator color="#008080" size="large" /></View>
      ) : (
        <FlatList
          data={notifs}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderItem}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchNotifications(); }} />}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
                <View style={styles.emptyIcon}>
                    <Ionicons name="heart-outline" size={40} color="#ccc" />
                </View>
                <Text style={styles.emptyTitle}>No activity yet</Text>
                <Text style={styles.emptySub}>When people like or comment on your posts, they'll show up here.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  
  header: { 
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', 
    paddingHorizontal: 15, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' 
  },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },

  itemContainer: { 
    flexDirection: 'row', alignItems: 'center', padding: 15, 
    borderBottomWidth: 1, borderBottomColor: '#f8f8f8' 
  },
  
  avatarWrapper: { position: 'relative', marginRight: 15 },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  placeholderAvatar: { backgroundColor: '#e0f2f1', justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#008080', fontWeight: 'bold', fontSize: 18 },
  
  iconBadge: { 
    position: 'absolute', bottom: -2, right: -2, 
    width: 20, height: 20, borderRadius: 10, 
    justifyContent: 'center', alignItems: 'center', 
    borderWidth: 2, borderColor: '#fff' 
  },

  textContainer: { flex: 1, marginRight: 10 },
  mainText: { fontSize: 14, color: '#333', lineHeight: 20 },
  username: { fontWeight: 'bold' },
  actionText: { color: '#444' },
  timeText: { fontSize: 12, color: '#999', marginTop: 2 },

  followBtn: { 
    backgroundColor: '#008080', paddingHorizontal: 15, paddingVertical: 6, 
    borderRadius: 8 
  },
  followText: { color: '#fff', fontSize: 13, fontWeight: '600' },

  postPreview: { width: 44, height: 44, borderRadius: 6, backgroundColor: '#eee' },

  emptyContainer: { alignItems: 'center', marginTop: 60, paddingHorizontal: 40 },
  emptyIcon: { width: 80, height: 80, borderRadius: 40, borderWidth: 2, borderColor: '#eee', justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  emptyTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', marginBottom: 10 },
  emptySub: { textAlign: 'center', color: '#888', lineHeight: 22 }
});