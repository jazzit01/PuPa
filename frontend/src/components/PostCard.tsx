import Image from './MediaImage';
import PostVideo from './PostVideo';
import React, { useRef, useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, TouchableWithoutFeedback, Animated, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GraduationCap, BadgeCheck, Sparkles } from 'lucide-react-native';
import { API_URL } from '../config';

interface PostCardProps {
  id: number;
  username: string;
  fullName?: string;
  ownerImage?: string | null;
  userType?: string | null;
  collegeName?: string | null;
  isVerified?: boolean;
  highlightReason?: string | null;
  time: string;
  content?: string;
  likes: number;
  comments: number;
  shoutouts: number;
  isLiked: boolean;
  isSaved?: boolean;
  myReaction?: string | null;
  reactionCounts?: Record<string, number>;
  onReact?: (reaction: string | null) => void | Promise<void>;
  hasImage: boolean;
  imageUrl?: string;
  videoUrl?: string;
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

const REACTIONS: Record<string, string> = { like: '❤️', fire: '🔥', laugh: '😂', celebrate: '🎉', support: '🤝', sad: '😢' };
export default function PostCard(props: PostCardProps) {
  const [reactionMenu, setReactionMenu] = useState(false);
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
            <View style={styles.identityRow}>
              <Text style={styles.username}>@{props.username}</Text>
              {props.isVerified && (
                <View style={styles.verifiedWrap}>
                  <BadgeCheck size={14} color="#008080" strokeWidth={2.4} />
                </View>
              )}
              {props.userType === 'partner' && (
                <View style={styles.accountChip}>
                  <Text style={styles.accountChipText}>Business</Text>
                </View>
              )}
            </View>

            {!!props.fullName && <Text style={styles.fullName}>{props.fullName}</Text>}

            <View style={styles.metaStack}>
              {props.collegeName && (
                <View style={styles.metaPill}>
                  <GraduationCap size={11} color="#008080" />
                  <Text style={styles.metaPillText}>{props.collegeName}</Text>
                </View>
              )}
              {props.hasLocation && (
                <View style={styles.metaPill}>
                  <Ionicons name="location-sharp" size={11} color="#008080" />
                  <Text style={styles.metaPillText}>{props.locationName}</Text>
                </View>
              )}
            </View>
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
      {props.highlightReason && (
        <View style={styles.highlightStrip}>
          <Sparkles size={13} color="#008080" />
          <Text style={styles.highlightText}>{props.highlightReason}</Text>
        </View>
      )}
      {props.content && <Text style={styles.content}>{props.content}</Text>}
      {props.videoUrl && <PostVideo uri={props.videoUrl} />}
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
              {props.originalPost.video_url && <PostVideo uri={`${API_URL}${props.originalPost.video_url}`} />}
              {props.originalPost.full_image_url && (
                <Image
                  source={{ uri:props.originalPost.full_image_url.startsWith("http://") ||
                      props.originalPost.full_image_url.startsWith("https://")? props.originalPost.full_image_url: `${API_URL}${props.originalPost.full_image_url}`,
                  }}style={styles.repostImage}/>
              )}
          </View>
        </View>
      )}

      {props.reactionCounts && Object.keys(props.reactionCounts).some(key => key !== 'like') && <Text style={{ color: '#536c60', paddingBottom: 8 }}>{Object.entries(props.reactionCounts).map(([key, count]) => `${REACTIONS[key] || '❤️'} ${count}`).join('  ')}</Text>}
      <Modal visible={reactionMenu} transparent animationType="fade" onRequestClose={() => setReactionMenu(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 24 }}>
          <View accessibilityViewIsModal style={{ padding: 24, backgroundColor: '#fff', borderRadius: 20 }}>
            <Text style={{ fontSize: 20, fontWeight: '700', marginBottom: 20 }}>React to this post</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>{Object.entries(REACTIONS).map(([key, emoji]) => <TouchableOpacity key={key} accessibilityRole="button" accessibilityLabel={key} onPress={() => { setReactionMenu(false); props.onReact?.(key); }} style={{ padding: 12, borderRadius: 12, backgroundColor: key === props.myReaction ? '#d7efe4' : '#f4f7f5' }}><Text style={{ fontSize: 28 }}>{emoji}</Text></TouchableOpacity>)}</View>
            <TouchableOpacity onPress={() => { setReactionMenu(false); props.onReact?.(null); }}><Text style={{ paddingVertical: 18, color: '#9e4133' }}>Remove reaction</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => setReactionMenu(false)}><Text style={{ color: '#007367', fontWeight: '700', paddingVertical: 12 }}>Cancel</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
      <View style={styles.footer}>
        <TouchableOpacity style={styles.iconBtn} onPress={props.onPraise} onLongPress={() => props.onReact && setReactionMenu(true)} accessibilityLabel="Praise post; hold to choose a reaction">
          {props.myReaction && props.myReaction !== 'like' ? <Text style={{ fontSize: 24 }}>{REACTIONS[props.myReaction]}</Text> : <Ionicons name={props.isLiked ? "heart" : "heart-outline"} size={26} color={props.isLiked ? "#E91E63" : "#333"} />}
          {props.likes > 0 && <Text style={[styles.count, props.isLiked && {color: '#E91E63'}]}>{props.likes}</Text>}
        </TouchableOpacity>
        {props.onReact && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Choose a reaction" style={styles.iconBtn} onPress={() => setReactionMenu(true)}><Ionicons name="happy-outline" size={23} color="#536c60" /></TouchableOpacity>}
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
  card: { backgroundColor: '#fff', marginBottom: 12, paddingTop: 12, paddingBottom: 10, borderRadius: 20, borderWidth: 1, borderColor: '#eef0f0', marginHorizontal: 12, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, elevation: 2 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 15, marginBottom: 10 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  avatarContainer: { marginRight: 10 },
  avatarImage: { width: 42, height: 42, borderRadius: 21 },
  avatarPlaceholder: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#E0F2F1', justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#008080', fontWeight: 'bold', fontSize: 14 },
  userInfo: { justifyContent: 'center', flex: 1 }, 
  identityRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  username: { fontWeight: '800', fontSize: 14, color: '#262626' },
  verifiedWrap: { marginLeft: 6 },
  accountChip: { marginLeft: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#EAF7F6' },
  accountChipText: { fontSize: 10, fontWeight: '700', color: '#006D68' },
  fullName: { marginTop: 2, fontSize: 12, color: '#666', fontWeight: '500' },
  metaStack: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 },
  metaPill: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F6FBFB', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4, marginRight: 6, marginBottom: 4 },
  metaPillText: { fontSize: 11, color: '#5F6F6E', marginLeft: 4 },
  time: { fontSize: 12, color: '#999' },
  highlightStrip: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 15, marginBottom: 10, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 12, backgroundColor: '#F0FDFD' },
  highlightText: { marginLeft: 6, fontSize: 12, color: '#00645F', fontWeight: '700' },
  content: { fontSize: 15, color: '#262626', lineHeight: 23, marginBottom: 12, paddingHorizontal: 15 },
  postImage: { width: '100%', height: 420, marginBottom: 12, backgroundColor: '#f0f0f0' },
  repostWrapper: { paddingHorizontal: 15 },
  repostContainer: { borderWidth: 1, borderColor: '#eee', borderRadius: 16, padding: 12, marginBottom: 12, backgroundColor: '#FAFAFA' },
  repostHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 5 },
  repostUsername: { fontWeight: 'bold', fontSize: 13, color: '#555' },
  repostContent: { fontSize: 13, color: '#444', marginBottom: 5 },
  repostImage: { width: '100%', height: 170, borderRadius: 10, backgroundColor: '#eee' },
  footer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, marginTop: 4 },
  iconBtn: { flexDirection: 'row', alignItems: 'center', marginRight: 20 },
  count: { marginLeft: 6, fontWeight: '600', fontSize: 14, color: '#444' },
  overlayHeart: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center', zIndex: 10 }
});
