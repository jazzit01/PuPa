import React, { useState, useEffect, useCallback } from 'react';
import { 
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView, FlatList, Platform 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';
import { useFocusEffect } from '@react-navigation/native';
import { timeAgo } from '../utils/timeAgo';

export default function InboxScreen({ navigation }: any) {
  const { userToken, userData } = useAuth();
  const [chats, setChats] = useState<any[]>([]);

  const fetchInbox = async () => {
    try {
      const response = await axios.get(`${API_URL}/chat/inbox`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setChats(response.data);
    } catch (error) {
      console.log("Inbox Error", error);
    }
  };

  useFocusEffect(useCallback(() => { fetchInbox(); }, []));

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="close" size={28} color="#333" />
        </TouchableOpacity>
        <Text style={styles.title}>Messages</Text>
        <View style={{width: 28}} /> 
      </View>

      <FlatList
        data={chats}
        keyExtractor={(item) => item.other_user_id.toString()}
        renderItem={({ item }) => {
          
          // LOGIC: Did I send the last message?
          const iSentIt = item.last_msg_sender_id.toString() === userData?.user_id.toString();
          
          // LOGIC: Should it be bold? (If I didn't send it, and it's not read)
          // For MVP, since we don't have a "Mark as Read" API yet, we assume all received are unread until clicked
          // Real logic needs backend update to set is_read=True on view.
          const isUnread = !iSentIt && !item.is_read; 

          return (
            <TouchableOpacity 
              style={styles.chatItem} 
              onPress={() => navigation.navigate('Chat', { otherUserId: item.other_user_id, otherUsername: item.username })}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{item.username.charAt(0).toUpperCase()}</Text>
              </View>
              <View style={{flex: 1}}>
                <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
                    <Text style={[styles.username, isUnread && styles.boldText]}>@{item.username}</Text>
                    <Text style={[styles.time, isUnread && styles.boldText]}>{timeAgo(item.timestamp)}</Text>
                </View>
                
                <View style={{flexDirection: 'row', alignItems: 'center'}}>
                    {/* TICK LOGIC */}
                    {iSentIt && (
                        <Ionicons 
                            name={item.is_read ? "checkmark-done" : "checkmark"} 
                            size={16} 
                            color={item.is_read ? "#008080" : "#ccc"} 
                            style={{marginRight: 4}}
                        />
                    )}
                    <Text 
                        style={[styles.preview, isUnread && styles.boldText, isUnread && {color: '#000'}]} 
                        numberOfLines={1}
                    >
                        {item.last_message}
                    </Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="paper-plane-outline" size={50} color="#ccc" />
            <Text style={styles.emptyText}>No messages yet.</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  title: { fontSize: 20, fontWeight: 'bold' },
  
  chatItem: { flexDirection: 'row', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderBottomColor: '#f9f9f9' },
  avatar: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#e0f2f1', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  avatarText: { fontSize: 20, fontWeight: 'bold', color: '#008080' },
  
  username: { fontSize: 16, color: '#333' },
  preview: { color: '#666', marginTop: 2, flex: 1 },
  time: { fontSize: 12, color: '#999' },
  
  boldText: { fontWeight: 'bold' }, // <--- MAKES IT BOLD
  
  empty: { alignItems: 'center', marginTop: 100 },
  emptyText: { fontSize: 18, fontWeight: 'bold', marginTop: 10 },
});