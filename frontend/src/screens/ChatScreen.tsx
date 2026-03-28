import React, { useState, useEffect, useRef } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  SafeAreaView, FlatList, KeyboardAvoidingView, Platform, 
  Alert, Clipboard, Modal 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';
import { useUnread } from '../context/UnreadContext';

export default function ChatScreen({ route, navigation }: any) {
  const { otherUserId, otherUsername } = route.params;
  const { userToken, userData } = useAuth();
  const { refreshUnread } = useUnread();
  
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [replyingTo, setReplyingTo] = useState<any>(null);
  
  // Custom Modal State
  const [selectedMsg, setSelectedMsg] = useState<any>(null);
  
  const flatListRef = useRef<FlatList>(null);

  const fetchMessages = async () => {
    try {
      const response = await axios.get(`${API_URL}/chat/${otherUserId}`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setMessages(response.data);
      refreshUnread();
    } catch (error) { console.log("Chat Error"); }
  };

  useEffect(() => {
    fetchMessages();
    const interval = setInterval(fetchMessages, 2000);
    return () => clearInterval(interval);
  }, []);

  const handleSend = async () => {
    if (!newMessage.trim()) return;
    
    const payload = { content: newMessage, reply_to_id: replyingTo ? replyingTo.id : null };
    const tempMsg = {
        id: Math.random(), content: newMessage, sender_id: parseInt(userData?.user_id || '0'), 
        timestamp: new Date().toISOString(), reply_to_id: payload.reply_to_id, reaction: null, is_read: false
    };
    
    setMessages(prev => [...prev, tempMsg]);
    setNewMessage('');
    setReplyingTo(null);

    try {
      await axios.post(`${API_URL}/chat/${otherUserId}`, payload, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      fetchMessages();
    } catch (e) {
      setMessages(prev => prev.filter(m => m.id !== tempMsg.id));
      setNewMessage(payload.content);
      Alert.alert("Error", "Message could not be sent.");
    }
  };

  const handleReaction = async (emoji: string) => {
    if (!selectedMsg) return;
    const msgId = selectedMsg.id;
    const newReaction = selectedMsg.reaction === emoji ? null : emoji; // Toggle

    setMessages(prev => prev.map(m => 
      m.id === msgId ? { ...m, reaction: newReaction } : m
    ));
    setSelectedMsg(null);

    try {
      await axios.post(`${API_URL}/chat/message/${msgId}/react`, 
        { reaction: newReaction }, 
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
    } catch (e) { console.log("Reaction Error"); }
  };

  // --- ACTIONS ---
  const handleReply = () => { setReplyingTo(selectedMsg); setSelectedMsg(null); };
  const handleCopy = () => { Clipboard.setString(selectedMsg.content); setSelectedMsg(null); };
  const handleDelete = async () => {
    const msgId = selectedMsg.id;
    setSelectedMsg(null);
    try {
        setMessages(prev => prev.filter(m => m.id !== msgId));
        await axios.delete(`${API_URL}/chat/message/${msgId}`, {
            headers: { Authorization: `Bearer ${userToken}` }
        });
    } catch (e) { Alert.alert("Error", "Could not delete"); }
  };

  const renderItem = ({ item }: { item: any }) => {
    const isMe = item.sender_id.toString() === userData?.user_id.toString();
    const repliedMsg = messages.find(m => m.id === item.reply_to_id);

    return (
      <TouchableOpacity 
        style={[styles.row, isMe ? styles.rowMe : styles.rowThem, { marginBottom: item.reaction ? 15 : 2 }]}
        onLongPress={() => setSelectedMsg(item)}
        activeOpacity={0.8}
      >
        <View style={[styles.bubble, isMe ? styles.bubbleMe : styles.bubbleThem]}>
            {repliedMsg && (
                <View style={styles.replyPreviewBubble}>
                    <View style={styles.replyLine} />
                    <Text style={styles.replyText} numberOfLines={1}>{repliedMsg.content}</Text>
                </View>
            )}

            {/* FIXED: msgText is now defined below */}
            <Text style={[styles.msgText, isMe ? styles.textMe : styles.textThem]}>
                {item.content}
            </Text>

            {item.reaction && (
                <View style={[styles.reactionBadge, isMe ? styles.reactionMe : styles.reactionThem]}>
                    <Text style={styles.reactionEmoji}>{item.reaction}</Text>
                </View>
            )}
            
            <View style={styles.metaRow}>
                <Text style={[styles.timeText, isMe ? {color:'#E0F2F1'} : {color:'#999'}]}>
                    {new Date(item.timestamp).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}
                </Text>
                
                {isMe && (
                    <Ionicons 
                        name={item.is_read ? "checkmark-done" : "checkmark"} 
                        size={14} 
                        color={item.is_read ? "#4FC3F7" : "rgba(255,255,255,0.6)"} 
                        style={{marginLeft: 4}}
                    />
                )}
            </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        {/* FIXED: backBtn is now defined below */}
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={28} color="#008080" />
        </TouchableOpacity>
        <View style={styles.headerInfo}>
            <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarLetter}>{otherUsername.charAt(0).toUpperCase()}</Text>
            </View>
            <Text style={styles.headerTitle}>@{otherUsername}</Text>
        </View>
        <TouchableOpacity><Ionicons name="videocam-outline" size={24} color="#008080" /></TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{flex: 1}}>
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderItem}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd()}
          contentContainerStyle={{paddingVertical: 10}}
        />

        <View style={styles.footer}>
            {replyingTo && (
                <View style={styles.replyBar}>
                    <View>
                        <Text style={styles.replyLabel}>Replying to...</Text>
                        <Text style={styles.replyContent} numberOfLines={1}>{replyingTo.content}</Text>
                    </View>
                    <TouchableOpacity onPress={() => setReplyingTo(null)}>
                        <Ionicons name="close-circle" size={24} color="#666" />
                    </TouchableOpacity>
                </View>
            )}

            <View style={styles.inputContainer}>
                <TextInput 
                    style={styles.input} 
                    placeholder="Vibe check... ✨" 
                    value={newMessage} 
                    onChangeText={setNewMessage}
                    multiline
                />
                <TouchableOpacity onPress={handleSend} style={styles.sendBtn}>
                    <Ionicons name="send" size={20} color="#fff" />
                </TouchableOpacity>
            </View>
        </View>
      </KeyboardAvoidingView>

      {/* --- MODERN OPTIONS MODAL --- */}
      <Modal visible={!!selectedMsg} transparent animationType="slide">
        <TouchableOpacity style={styles.modalOverlay} onPress={() => setSelectedMsg(null)} activeOpacity={1}>
            <View style={styles.modalContent}>
                <View style={styles.modalHandle} />
                
                <View style={styles.emojiRow}>
                    {["❤️", "😂", "🔥", "😮", "😢", "👍"].map(emoji => (
                        <TouchableOpacity key={emoji} onPress={() => handleReaction(emoji)} style={styles.emojiBtn}>
                            <Text style={styles.emojiText}>{emoji}</Text>
                        </TouchableOpacity>
                    ))}
                </View>

                <Text style={styles.modalTitle}>Message Options</Text>
                
                <TouchableOpacity style={styles.optionRow} onPress={handleReply}>
                    <View style={[styles.iconCircle, {backgroundColor: '#E0F2F1'}]}>
                        <Ionicons name="arrow-undo" size={20} color="#008080" />
                    </View>
                    <Text style={styles.optionText}>Reply</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.optionRow} onPress={handleCopy}>
                    <View style={[styles.iconCircle, {backgroundColor: '#FFF3E0'}]}>
                        <Ionicons name="copy" size={20} color="#FF9800" />
                    </View>
                    <Text style={styles.optionText}>Copy Text</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.optionRow} onPress={handleDelete}>
                    <View style={[styles.iconCircle, {backgroundColor: '#FFEBEE'}]}>
                        <Ionicons name="trash" size={20} color="#E91E63" />
                    </View>
                    <Text style={[styles.optionText, {color: '#E91E63'}]}>Delete for me</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.cancelBtn} onPress={() => setSelectedMsg(null)}>
                    <Text style={styles.cancelText}>Nevermind ❌</Text>
                </TouchableOpacity>
            </View>
        </TouchableOpacity>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 10, borderBottomWidth: 1, borderBottomColor: '#f0f0f0', justifyContent: 'space-between' },
  
  // --- ADDED THIS MISSING STYLE ---
  backBtn: { padding: 5 }, 
  
  headerInfo: { flexDirection: 'row', alignItems: 'center' },
  avatarPlaceholder: { width: 35, height: 35, borderRadius: 18, backgroundColor: '#E0F2F1', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  avatarLetter: { color: '#008080', fontWeight: 'bold', fontSize: 16 },
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#333' },

  row: { marginVertical: 2, paddingHorizontal: 12, flexDirection: 'row' },
  rowMe: { justifyContent: 'flex-end' },
  rowThem: { justifyContent: 'flex-start' },
  
  bubble: { maxWidth: '75%', padding: 12, borderRadius: 20, elevation: 1 },
  bubbleMe: { backgroundColor: '#008080', borderBottomRightRadius: 2 },
  bubbleThem: { backgroundColor: '#f0f0f0', borderBottomLeftRadius: 2 },
  
  reactionBadge: { position: 'absolute', bottom: -10, backgroundColor: '#fff', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 12, borderWidth: 1, borderColor: '#f0f0f0', elevation: 2, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 2 },
  reactionMe: { left: -5 },
  reactionThem: { right: -5 },
  reactionEmoji: { fontSize: 14 },

  // --- ADDED THIS MISSING STYLE ---
  msgText: { fontSize: 16, marginBottom: 2, lineHeight: 22 },

  textMe: { color: '#fff' },
  textThem: { color: '#333' },
  
  metaRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', marginTop: 2 },
  timeText: { fontSize: 10 },

  replyPreviewBubble: { borderLeftWidth: 3, borderLeftColor: 'rgba(0,0,0,0.2)', paddingLeft: 8, marginBottom: 6 },
  replyLine: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: 'rgba(0,0,0,0.2)' },
  replyText: { fontSize: 12, color: 'rgba(0,0,0,0.6)' },

  footer: { backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#f0f0f0' },
  replyBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 10, backgroundColor: '#f9f9f9', borderLeftWidth: 4, borderLeftColor: '#008080' },
  replyLabel: { fontSize: 11, color: '#008080', fontWeight: 'bold' },
  replyContent: { fontSize: 13, color: '#666' },
  
  inputContainer: { flexDirection: 'row', alignItems: 'center', padding: 10 },
  input: { flex: 1, backgroundColor: '#f5f5f5', borderRadius: 24, paddingHorizontal: 15, paddingVertical: 12, fontSize: 16, maxHeight: 100 },
  sendBtn: { marginLeft: 10, width: 44, height: 44, borderRadius: 22, backgroundColor: '#008080', justifyContent: 'center', alignItems: 'center' },

  // MODAL STYLES
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 25, borderTopRightRadius: 25, padding: 20, paddingBottom: 40 },
  modalHandle: { width: 40, height: 4, backgroundColor: '#ddd', borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  emojiRow: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: 20, paddingBottom: 15, borderBottomWidth: 1, borderBottomColor: '#f5f5f5' },
  emojiBtn: { padding: 8, backgroundColor: '#f9f9f9', borderRadius: 20 },
  emojiText: { fontSize: 24 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 20, textAlign: 'center', color: '#333' },
  optionRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#f5f5f5' },
  iconCircle: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  optionText: { fontSize: 16, fontWeight: '600', color: '#333' },
  cancelBtn: { marginTop: 20, alignItems: 'center', padding: 10 },
  cancelText: { fontSize: 16, color: '#666', fontWeight: 'bold' }
});
