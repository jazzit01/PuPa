import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const { width } = Dimensions.get('window');

interface PostProps {
  id: number; // <--- ✅ FIXED: Added this line so TypeScript stops complaining
  username: string;
  time: string;
  content: string;
  
  // Stats
  likes: number;
  comments: number;
  shoutouts?: number; 
  
  // Media & Location
  hasImage?: boolean;
  imageUrl?: string;
  hasLocation?: boolean;
  locationName?: string;
  
  // Shoutout Logic
  originalPost?: any; 

  // State
  isLiked?: boolean;

  // Actions
  onPraise?: () => void;
  onComment?: () => void;
  onShoutout?: () => void;
  onShare?: () => void;
}

export default function PostCard({ 
  id, username, time, content, 
  likes, comments, shoutouts = 0,
  hasImage, imageUrl, hasLocation, locationName,
  originalPost, 
  isLiked,
  onPraise, onComment, onShoutout, onShare
}: PostProps) {
  
  return (
    <View style={styles.card}>
      {/* 1. HEADER */}
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{username.charAt(0).toUpperCase()}</Text>
        </View>
        <View style={{flex: 1}}>
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <Text style={styles.username}>@{username}</Text>
            {originalPost && <Text style={styles.shoutoutLabel}> shouted out</Text>}
          </View>
          
          <View style={styles.metaRow}>
            <Text style={styles.time}>{time}</Text>
            {hasLocation && (
              <View style={styles.locationBadge}>
                <Ionicons name="location" size={8} color="#008080" />
                <Text style={styles.locationText}>
                  {locationName || "Hotspot"}
                </Text>
              </View>
            )}
          </View>
        </View>
        
        <TouchableOpacity>
          <Ionicons name="ellipsis-horizontal" size={18} color="#888" />
        </TouchableOpacity>
      </View>

      {/* 2. MAIN CONTENT */}
      {content ? <Text style={styles.content}>{content}</Text> : null}
      
      {/* 3. SHOUTOUT CONTENT */}
      {originalPost && (
        <View style={styles.quotedPost}>
          <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 5}}>
            <Text style={styles.quotedUsername}>@{originalPost.owner.username}</Text>
            <Text style={styles.time}> • Original</Text>
          </View>
          {originalPost.content ? <Text style={styles.quotedContent}>{originalPost.content}</Text> : null}
          
          {/* Show Image in Repost */}
          {originalPost.full_image_url && (
             <Image 
                source={{ uri: originalPost.full_image_url }} 
                style={styles.quotedImage} 
                resizeMode="cover" 
             />
          )}
        </View>
      )}

      {/* 4. MAIN IMAGE */}
      {hasImage && imageUrl ? (
        <Image source={{ uri: imageUrl }} style={styles.postImage} resizeMode="cover" />
      ) : hasImage ? (
        <View style={styles.imagePlaceholder}>
          <Ionicons name="image-outline" size={40} color="#fff" />
        </View>
      ) : null}

      {/* 5. FOOTER */}
      <View style={styles.footer}>
        
        <TouchableOpacity style={styles.action} onPress={onPraise}>
          <Ionicons 
            name={isLiked ? "heart" : "heart-outline"} 
            size={22} 
            color={isLiked ? "red" : "#333"} 
          />
          <Text style={[styles.actionText, {color: isLiked ? 'red' : '#555'}]}>
            {likes > 0 ? likes : ''}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.action} onPress={onComment}>
          <Ionicons name="chatbubble-outline" size={20} color="#333" />
          <Text style={styles.actionText}>{comments > 0 ? comments : ''}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.action} onPress={onShoutout}>
          <Ionicons name="repeat-outline" size={22} color="#333" />
          <Text style={styles.actionText}>{shoutouts > 0 ? shoutouts : ''}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={{marginLeft: 'auto'}} onPress={onShare}>
           <Ionicons name="share-social-outline" size={20} color="#333" />
        </TouchableOpacity>

      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', marginBottom: 10, borderBottomWidth: 1, borderBottomColor: '#f0f0f0', paddingBottom: 10 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 10 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#e0f2f1', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  avatarText: { fontWeight: 'bold', color: '#008080', fontSize: 14 },
  username: { fontWeight: 'bold', fontSize: 14, color: '#333' },
  shoutoutLabel: { color: '#888', fontSize: 12 },
  
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  time: { color: '#888', fontSize: 11, marginRight: 8 },
  locationBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#e0f2f1', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 },
  locationText: { fontSize: 9, color: '#008080', marginLeft: 2, fontWeight: '600' },

  content: { paddingHorizontal: 15, marginBottom: 10, fontSize: 14, lineHeight: 20, color: '#333' },
  
  quotedPost: { marginHorizontal: 15, marginBottom: 10, padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#eee', backgroundColor: '#f9f9f9' },
  quotedUsername: { fontWeight: 'bold', fontSize: 13 },
  quotedContent: { fontSize: 13, color: '#555', marginBottom: 5 },
  quotedImage: { width: '100%', height: 150, borderRadius: 6, marginTop: 5 },

  postImage: { width: width, height: 350, backgroundColor: '#eee', marginBottom: 5 },
  imagePlaceholder: { width: width, height: 250, backgroundColor: '#ddd', justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  
  footer: { flexDirection: 'row', paddingHorizontal: 15, marginTop: 5, alignItems: 'center' },
  action: { flexDirection: 'row', alignItems: 'center', marginRight: 20 },
  actionText: { marginLeft: 4, fontSize: 12, fontWeight: '600', color: '#666' },
});