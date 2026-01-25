import React, { useRef, useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Image, Dimensions, TouchableWithoutFeedback, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '../config';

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
  isSaved?: boolean;
  hasImage: boolean;
  imageUrl?: string;
  hasLocation: boolean;
  locationName?: string;
  originalPost?: any;
  isOwner?: boolean;
  
  // 👇 NEW PROP
  onUserPress?: () => void;

  onPraise: () => void;
  onComment: () => void;
  onShoutout: () => void;
  onShare: () => void;
  onOptions: () => void;
  onDelete?: () => void;
  onSave?: () => void;
}

export default function PostCard(props: PostCardProps) {
  const lastTap = useRef<number>(0);
  const [showHeart, setShowHeart] = useState(false);
  const heartScale = useRef(new Animated.Value(0)).current;

  const handleDoubleTap = () => {
    const now = Date.now();
    const DOUBLE_PRESS_DELAY = 300;
    if (now - lastTap.current < DOUBLE_PRESS_DELAY) {
      if (!props.isLiked) {
        props.onPraise();
      }
      setShowHeart(true);
      Animated.sequence([
        Animated.spring(heartScale, { toValue: 1, useNativeDriver: true, speed: 50, bounciness: 10 }),
        Animated.delay(500),
        Animated.timing(heartScale, { toValue: 0, duration: 150, useNativeDriver: true })
      ]).start(() => setShowHeart(false));
    }
    lastTap.current = now;
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        {/* 👇 WRAP THIS SECTION IN TOUCHABLE */}
        <TouchableOpacity style={styles.headerLeft} onPress={props.onUserPress}>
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
            {props.hasLocation && (
               <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 2}}>
                   <Ionicons name="location-sharp" size={10} color="#008080" />
                   <Text style={styles.location}> {props.locationName}</Text>
               </View>
            )}
          </View>
        </TouchableOpacity>

        <View style={styles.headerRight}>
            <Text style={styles.time}>{props.time}</Text>
            {props.isSaved && <Ionicons name="bookmark" size={16} color="#008080" style={{marginLeft: 5}} />}
            <TouchableOpacity onPress={props.isOwner && props.onDelete ? props.onDelete : props.onOptions}>
                <Ionicons name="ellipsis-horizontal" size={20} color="#999" style={{marginLeft: 10}} />
            </TouchableOpacity>
        </View>
      </View>

      {/* REST OF THE COMPONENT (Same as before) */}
      {props.content && <Text style={styles.content}>{props.content}</Text>}
      {props.hasImage && props.imageUrl && (
        <TouchableWithoutFeedback onPress={handleDoubleTap}>
          <View>
            <Image source={{ uri: props.imageUrl.startsWith("http://") ||
              props.imageUrl.startsWith("https://")? props.imageUrl: `${API_URL}${props.imageUrl}`,
            }}
            style={styles.postImage} resizeMode="cover"/>
            {showHeart && (
              <View style={styles.overlayHeart}>
                <Animated.View style={{ transform: [{ scale: heartScale }] }}>
                  <Ionicons name="heart" size={80} color="rgba(255,255,255,0.9)" />
                </Animated.View>
              </View>
            )}
          </View>
        </TouchableWithoutFeedback>
      )}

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
                  source={{ uri:props.originalPost.full_image_url.startsWith("http://") ||
                      props.originalPost.full_image_url.startsWith("https://")? props.originalPost.full_image_url: `${API_URL}${props.originalPost.full_image_url}`,
                  }}style={styles.repostImage}/>
              )}
          </View>
        </View>
      )}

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
        {props.onSave && (
          <TouchableOpacity style={[styles.iconBtn, { marginRight: 0, marginLeft: 'auto' }]} onPress={props.onSave}>
            <Ionicons name={props.isSaved ? "bookmark" : "bookmark-outline"} size={24} color={props.isSaved ? "#008080" : "#333"} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', marginBottom: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 15, marginBottom: 10 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  avatarContainer: { marginRight: 10 },
  avatarImage: { width: 36, height: 36, borderRadius: 18 },
  avatarPlaceholder: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#E0F2F1', justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#008080', fontWeight: 'bold', fontSize: 14 },
  userInfo: { justifyContent: 'center', flex: 1 }, 
  username: { fontWeight: '700', fontSize: 14, color: '#262626' },
  location: { fontSize: 11, color: '#888' },
  time: { fontSize: 12, color: '#999' },
  content: { fontSize: 15, color: '#262626', lineHeight: 22, marginBottom: 10, paddingHorizontal: 15 },
  postImage: { width: '100%', height: 400, marginBottom: 10, backgroundColor: '#f0f0f0' },
  repostWrapper: { paddingHorizontal: 15 },
  repostContainer: { borderWidth: 1, borderColor: '#eee', borderRadius: 8, padding: 10, marginBottom: 10, backgroundColor: '#FAFAFA' },
  repostHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 5 },
  repostUsername: { fontWeight: 'bold', fontSize: 13, color: '#555' },
  repostContent: { fontSize: 13, color: '#444', marginBottom: 5 },
  repostImage: { width: '100%', height: 150, borderRadius: 4, backgroundColor: '#eee' },
  footer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, marginTop: 5 },
  iconBtn: { flexDirection: 'row', alignItems: 'center', marginRight: 20 },
  count: { marginLeft: 6, fontWeight: '600', fontSize: 14, color: '#444' },
  overlayHeart: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center', zIndex: 10 }
});