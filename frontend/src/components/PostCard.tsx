import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions, Image, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const { width } = Dimensions.get('window');

interface PostProps {
  id: number;
  username?: string;
  time?: string;
  content?: string;
  likes?: number;
  comments?: number;
  shoutouts?: number;
  hasImage?: boolean;
  imageUrl?: string;
  hasLocation?: boolean;
  locationName?: string;
  originalPost?: any;
  isLiked?: boolean;
  isOwner?: boolean;
  
  onPraise?: () => void;
  onComment?: () => void;
  onShoutout?: () => void;
  onShare?: () => void;
  onDelete?: () => void;
  onOptions?: () => void;
}

export default function PostCard(props: PostProps) {
  const { 
    username = "User", 
    time = "Just now", 
    content = "", 
    likes = 0, 
    comments = 0, 
    shoutouts = 0,
    isLiked = false,
    hasLocation = false,
    locationName = "Hotspot"
  } = props;

  const avatarLetter = username.charAt(0).toUpperCase();

  return (
    <View style={styles.card}>
      {/* HEADER */}
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{avatarLetter}</Text>
        </View>
        <View style={{flex: 1}}>
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <Text style={styles.username}>@{username}</Text>
            {props.originalPost && <Text style={styles.shoutoutLabel}> shouted out</Text>}
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.time}>{time}</Text>
            {hasLocation && (
              <View style={styles.locationBadge}>
                <Ionicons name="location" size={8} color="#008080" />
                <Text style={styles.locationText}>{locationName}</Text>
              </View>
            )}
          </View>
        </View>
        <TouchableOpacity onPress={props.onOptions} style={{ padding: 5 }}>
          <Ionicons name="ellipsis-horizontal" size={20} color="#888" />
        </TouchableOpacity>
      </View>

      {/* CONTENT */}
      {content ? <Text style={styles.content}>{content}</Text> : null}

      {/* SHOUTOUT */}
      {props.originalPost && (
        <View style={styles.quotedPost}>
          <Text style={styles.quotedUsername}>@{props.originalPost.owner?.username || "User"}</Text>
          <Text style={styles.quotedContent}>{props.originalPost.content || "..."}</Text>
          {props.originalPost.full_image_url && (
             <Image source={{ uri: props.originalPost.full_image_url }} style={styles.quotedImage} resizeMode="cover" />
          )}
        </View>
      )}

      {/* IMAGE (Restored to Full Width) */}
      {props.hasImage && props.imageUrl ? (
        <Image source={{ uri: props.imageUrl }} style={styles.postImage} resizeMode="cover" />
      ) : props.hasImage ? (
        <View style={styles.imagePlaceholder}>
          <Ionicons name="image-outline" size={40} color="#fff" />
        </View>
      ) : null}

      {/* FOOTER */}
      <View style={styles.footer}>
        <TouchableOpacity style={styles.action} onPress={props.onPraise}>
          <Ionicons name={isLiked ? "heart" : "heart-outline"} size={22} color={isLiked ? "red" : "#333"} />
          <Text style={styles.actionText}>{likes}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.action} onPress={props.onComment}>
          <Ionicons name="chatbubble-outline" size={20} color="#333" />
          <Text style={styles.actionText}>{comments}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.action} onPress={props.onShoutout}>
          <Ionicons name="repeat-outline" size={22} color="#333" />
          <Text style={styles.actionText}>{shoutouts}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={{marginLeft: 'auto'}} onPress={props.onShare}>
           <Ionicons name="share-social-outline" size={20} color="#333" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', marginBottom: 10, paddingBottom: 10 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 10 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#e0f2f1', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  avatarText: { fontWeight: 'bold', color: '#008080' },
  username: { fontWeight: 'bold', fontSize: 14 },
  shoutoutLabel: { color: '#888', fontSize: 12 },
  metaRow: { flexDirection: 'row', alignItems: 'center' },
  time: { color: '#888', fontSize: 11, marginRight: 8 },
  locationBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#e0f2f1', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 },
  locationText: { fontSize: 9, color: '#008080', marginLeft: 2, fontWeight: '600' },
  content: { paddingHorizontal: 15, marginBottom: 10, fontSize: 14, color: '#333' },
  
  quotedPost: { marginHorizontal: 15, marginBottom: 10, padding: 10, backgroundColor: '#f9f9f9', borderRadius: 8 },
  quotedUsername: { fontWeight: 'bold', fontSize: 13 },
  quotedContent: { fontSize: 13, color: '#555' },
  quotedImage: { width: '100%', height: 150, borderRadius: 6, marginTop: 5 },

  // RESTORED STYLES
  postImage: { width: width, height: 350, backgroundColor: '#eee', marginBottom: 5 },
  imagePlaceholder: { width: width, height: 250, backgroundColor: '#ddd', justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  
  footer: { flexDirection: 'row', paddingHorizontal: 15, marginTop: 5 },
  action: { flexDirection: 'row', alignItems: 'center', marginRight: 20 },
  actionText: { marginLeft: 4, fontSize: 12, fontWeight: '600', color: '#666' },
});