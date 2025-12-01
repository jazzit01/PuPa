import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const { width } = Dimensions.get('window');

interface PostProps {
  username: string;
  time: string;
  content: string;
  likes: number;
  comments: number;
  hasImage?: boolean; // <--- NEW OPTIONAL PROP
}

export default function PostCard({ username, time, content, likes, comments, hasImage }: PostProps) {
  return (
    <View style={styles.card}>
      {/* HEADER */}
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{username.charAt(0).toUpperCase()}</Text>
        </View>
        <View>
          <Text style={styles.username}>@{username}</Text>
          <Text style={styles.time}>{time}</Text>
        </View>
        <TouchableOpacity style={{ marginLeft: 'auto' }}>
          <Ionicons name="ellipsis-horizontal" size={20} color="#888" />
        </TouchableOpacity>
      </View>

      {/* BODY TEXT */}
      <Text style={styles.content}>{content}</Text>
      
      {/* IMAGE (CONDITIONAL RENDER) */}
      {/* Only show this gray box if hasImage is TRUE */}
      {hasImage && (
        <View style={styles.imagePlaceholder}>
          <Ionicons name="image-outline" size={40} color="#fff" />
        </View>
      )}

      {/* FOOTER */}
      <View style={styles.footer}>
        <View style={styles.action}>
          <Ionicons name="heart-outline" size={24} color="#333" />
          <Text style={styles.actionText}>{likes}</Text>
        </View>

        <View style={styles.action}>
          <Ionicons name="chatbubble-outline" size={22} color="#333" />
          <Text style={styles.actionText}>{comments}</Text>
        </View>

        <View style={styles.action}>
          <Ionicons name="paper-plane-outline" size={22} color="#333" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
    paddingBottom: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
  },
  avatar: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: '#e0f2f1',
    justifyContent: 'center', alignItems: 'center', marginRight: 10
  },
  avatarText: { fontWeight: 'bold', color: '#008080' },
  username: { fontWeight: 'bold', fontSize: 14 },
  time: { color: '#888', fontSize: 12 },
  content: { paddingHorizontal: 15, marginBottom: 10, fontSize: 15, lineHeight: 22, color: '#333' },
  imagePlaceholder: {
    width: width,
    height: 250,
    backgroundColor: '#ddd', // Gray box
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  footer: { flexDirection: 'row', paddingHorizontal: 15, marginTop: 5 },
  action: { flexDirection: 'row', alignItems: 'center', marginRight: 20 },
  actionText: { marginLeft: 5, fontSize: 14, fontWeight: '600', color: '#555' },
});