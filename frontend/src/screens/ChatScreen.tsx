import React, { useState, useEffect, useRef } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  SafeAreaView, FlatList, KeyboardAvoidingView, Platform, Keyboard 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';

export default function ChatScreen({ route, navigation }: any) {
  const { otherUserId, otherUsername } = route.params; // Who are we talking to?
  const { userToken, userData } = useAuth();
  
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const flatListRef = useRef<FlatList>(null);

  // 1. Fetch Messages
  const fetchMessages = async () => {
    try {
      const response = await axios.get(`${API_URL}/chat/${otherUserId}`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setMessages(response.data);
    } catch (error) {
      console.log("Chat Error", error);
    }
  };

  // Poll for new messages every 3 seconds (Simple Real-time)
  useEffect(() => {
    fetchMessages();
    const interval = setInterval(fetchMessages, 3000);
    return () => clearInterval(interval);
  }, []);

  // 2. Send Message
  const handleSend = async () => {
    if (!newMessage.trim()) return;
    
    const tempMsg = {
      id: Math.random(),
      content: newMessage,
      sender_id: parseInt(userData?.user_id || '0'), // Me
      timestamp: new Date().toISOString()
    };
    
    setMessages([...messages, tempMsg]); // Optimistic update
    setNewMessage('');
    
    try {
      await axios.post(`${API_URL}/chat/${otherUserId}`, 
        { content: tempMsg.content },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
      fetchMessages(); // Sync with server
    } catch (e) {
      console.log("Send Failed");
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>@{otherUsername}</Text>
        <View style={{width: 24}} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{flex: 1}} keyboardVerticalOffset={0}>
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id.toString()}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd()}
          renderItem={({ item }) => {
            const isMe = item.sender_id.toString() === userData?.user_id.toString();
            return (
              <View style={[styles.bubbleWrapper, isMe ? styles.meWrapper : styles.themWrapper]}>
                <View style={[styles.bubble, isMe ? styles.meBubble : styles.themBubble]}>
                  <Text style={[styles.msgText, isMe ? styles.meText : styles.themText]}>{item.content}</Text>
                </View>
              </View>
            );
          }}
        />

        <View style={styles.inputBar}>
          <TextInput 
            style={styles.input} 
            placeholder="Say something..." 
            value={newMessage} 
            onChangeText={setNewMessage} 
          />
          <TouchableOpacity onPress={handleSend}>
            <Ionicons name="send" size={24} color="#008080" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderBottomColor: '#eee' },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  
  bubbleWrapper: { flexDirection: 'row', marginVertical: 5, paddingHorizontal: 10 },
  meWrapper: { justifyContent: 'flex-end' },
  themWrapper: { justifyContent: 'flex-start' },
  
  bubble: { padding: 12, borderRadius: 20, maxWidth: '80%' },
  meBubble: { backgroundColor: '#008080', borderBottomRightRadius: 0 },
  themBubble: { backgroundColor: '#f0f0f0', borderBottomLeftRadius: 0 },
  
  msgText: { fontSize: 16 },
  meText: { color: '#fff' },
  themText: { color: '#000' },

  inputBar: { flexDirection: 'row', alignItems: 'center', padding: 10, borderTopWidth: 1, borderTopColor: '#eee' },
  input: { flex: 1, backgroundColor: '#f5f5f5', borderRadius: 20, paddingHorizontal: 15, paddingVertical: 10, marginRight: 10 },
});