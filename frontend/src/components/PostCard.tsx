import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Image, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '../config';

const { width } = Dimensions.get('window');

interface PostCardProps {
  id: number;
  username: string;
  ownerImage?: string | null;
  time: string;
  content?: string;
  likes: number;
  comments: number;
  shoutouts: number;
  isLiked: boolean;
  hasImage: boolean;
  imageUrl?: string;
  hasLocation: boolean;
  locationName?: string;
  originalPost?: any;
  isOwner?: boolean;
  onPraise: () => void;
  onComment: () => void;
  onShoutout: () => void;
  onShare: () => void;
  onOptions: () => void;
  onDelete?: () => void;
}

export default function PostCard(props: PostCardProps) {
  return (
    <View style={styles.card}>
      {/* --- HEADER (Has Padding) --- */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.avatarContainer}>
             {props.ownerImage ? (
                <Image source={{ uri: `${API_URL}${props.ownerImage}` }} style={styles.avatarImage} />
             ) : (
                <View style={styles.avatarPlaceholder}>
                    <Text style={styles.avatarText}>{props.username?.charAt(0).toUpperCase()}</Text>
                </View>
             )}
          </View>

          <View style={styles.userInfo}>
            <Text style={styles.username}>@{props.username}</Text>
            
            {/* MAKE LOCATION TAPABLE */}
            {props.hasLocation && (
               <TouchableOpacity onPress={() => {/* Logic to open map could go here */}}>
                   <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 2}}>
                       <Ionicons name="location-sharp" size={10} color="#008080" />
                       <Text style={styles.location}> {props.locationName}</Text>
                   </View>
               </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={styles.headerRight}>
            <Text style={styles.time}>{props.time}</Text>
            <TouchableOpacity onPress={props.isOwner && props.onDelete ? props.onDelete : props.onOptions}>
                <Ionicons name="ellipsis-horizontal" size={20} color="#999" style={{marginLeft: 10}} />
            </TouchableOpacity>
        </View>
      </View>

      {/* --- CONTENT TEXT (Has Padding) --- */}
      {props.content && (
        <Text style={styles.content}>{props.content}</Text>
      )}

      {/* --- MAIN IMAGE (FULL WIDTH - NO PADDING) --- */}
      {props.hasImage && props.imageUrl && (
        <Image 
          source={{ uri: props.imageUrl }} 
          style={styles.postImage} 
          resizeMode="cover" 
        />
      )}

      {/* --- REPOST CONTAINER (Has Padding) --- */}
      {props.originalPost && (
        <View style={styles.repostWrapper}>
          <View style={styles.repostContainer}>
              <View style={styles.repostHeader}>
                  <Ionicons name="repeat" size={14} color="#666" />
                  <Text style={styles.repostUsername}> @{props.originalPost.owner.username}</Text>
              </View>
              {props.originalPost.content && <Text style={styles.repostContent}>{props.originalPost.content}</Text>}
              {props.originalPost.full_image_url && (
                  <Image 
                      source={{ uri: props.originalPost.full_image_url }} 
                      style={styles.repostImage} 
                  />
              )}
          </View>
        </View>
      )}

      {/* --- FOOTER (Has Padding) --- */}
      <View style={styles.footer}>
        <TouchableOpacity style={styles.iconBtn} onPress={props.onPraise}>
          <Ionicons name={props.isLiked ? "heart" : "heart-outline"} size={26} color={props.isLiked ? "#E91E63" : "#333"} />
          {props.likes > 0 && <Text style={[styles.count, props.isLiked && {color: '#E91E63'}]}>{props.likes}</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={styles.iconBtn} onPress={props.onComment}>
          <Ionicons name="chatbubble-outline" size={24} color="#333" />
          {props.comments > 0 && <Text style={styles.count}>{props.comments}</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={styles.iconBtn} onPress={props.onShoutout}>
          <Ionicons name="repeat-outline" size={26} color="#333" />
          {props.shoutouts > 0 && <Text style={styles.count}>{props.shoutouts}</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={styles.iconBtn} onPress={props.onShare}>
          <Ionicons name="share-social-outline" size={24} color="#333" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    marginBottom: 10,
    // NO PADDING HERE so image touches edges
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0'
  },
  
  // Padding Wrapper for Text Areas
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 15, marginBottom: 10 },
  headerLeft: { flexDirection: 'row', alignItems: 'center' },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  
  avatarContainer: { marginRight: 10 },
  avatarImage: { width: 36, height: 36, borderRadius: 18 },
  avatarPlaceholder: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#E0F2F1', justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#008080', fontWeight: 'bold', fontSize: 14 },
  
  userInfo: { justifyContent: 'center', flex: 1 }, // Takes up remaining space
  username: { fontWeight: '700', fontSize: 14, color: '#262626' },
  location: { fontSize: 11, color: '#888' },
  time: { fontSize: 12, color: '#999' },
  
  content: { fontSize: 15, color: '#262626', lineHeight: 22, marginBottom: 10, paddingHorizontal: 15 },
  
  // EDGE TO EDGE IMAGE
  postImage: { 
    width: '100%', // Full Width
    height: 400,   // Taller like Instagram
    marginBottom: 10,
    backgroundColor: '#f0f0f0' 
    // No borderRadius!
  },
  
  repostWrapper: { paddingHorizontal: 15 },
  repostContainer: { borderWidth: 1, borderColor: '#eee', borderRadius: 8, padding: 10, marginBottom: 10, backgroundColor: '#FAFAFA' },
  repostHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 5 },
  repostUsername: { fontWeight: 'bold', fontSize: 13, color: '#555' },
  repostContent: { fontSize: 13, color: '#444', marginBottom: 5 },
  repostImage: { width: '100%', height: 150, borderRadius: 4, backgroundColor: '#eee' },
  
  footer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, marginTop: 5 },
  iconBtn: { flexDirection: 'row', alignItems: 'center', marginRight: 20 },
  count: { marginLeft: 6, fontWeight: '600', fontSize: 14, color: '#444' }
});