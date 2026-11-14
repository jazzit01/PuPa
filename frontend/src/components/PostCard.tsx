import ContentImage from './ContentImage';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TouchableOpacity } from '../design/primitives';
import Image from './MediaImage';
import PostVideo from './PostVideo';
import React, { useRef, useState } from 'react';
import { StyleSheet, View, TouchableWithoutFeedback, Animated, Modal } from 'react-native';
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
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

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
                  <BadgeCheck size={14} color={colors.accent} strokeWidth={2.4} />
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
                  <GraduationCap size={11} color={colors.accent} />
                  <Text style={styles.metaPillText}>{props.collegeName}</Text>
                </View>
              )}
              {props.hasLocation && (
                <View style={styles.metaPill}>
                  <Ionicons name="location-sharp" size={11} color={colors.accent} />
                  <Text style={styles.metaPillText}>{props.locationName}</Text>
                </View>
              )}
            </View>
          </View>
        </TouchableOpacity>

        <View style={styles.headerRight}>
            <Text style={styles.time}>{props.time}</Text>
            {props.isSaved && <Ionicons name="bookmark" size={16} color={colors.accent} style={{marginLeft: 5}} />}
            <TouchableOpacity accessibilityLabel="Post options" onPress={props.isOwner && props.onDelete ? props.onDelete : props.onOptions}>
                <Ionicons name="ellipsis-horizontal" size={20} color={colors.muted} style={{marginLeft: 10}} />
            </TouchableOpacity>
        </View>
      </View>

      {/* REST OF THE COMPONENT (Same as before) */}
      {props.highlightReason && (
        <View style={styles.highlightStrip}>
          <Sparkles size={13} color={colors.accent} />
          <Text style={styles.highlightText}>{props.highlightReason}</Text>
        </View>
      )}
      {props.content && <Text style={styles.content}>{props.content}</Text>}
      {props.videoUrl && <PostVideo uri={props.videoUrl} />}
      {props.hasImage && props.imageUrl && (
        <TouchableWithoutFeedback onPress={handleDoubleTap}>
          <View>
            <ContentImage source={{ uri: props.imageUrl.startsWith("http://") ||
              props.imageUrl.startsWith("https://")? props.imageUrl: `${API_URL}${props.imageUrl}`,
            }}
            style={styles.postImage} resizeMode="contain"/>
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
                  <Ionicons name="repeat" size={14} color={colors.muted} />
                  <Text style={styles.repostUsername}> @{props.originalPost.owner.username}</Text>
              </View>
              {props.originalPost.content && <Text style={styles.repostContent}>{props.originalPost.content}</Text>}
              {props.originalPost.video_url && <PostVideo uri={`${API_URL}${props.originalPost.video_url}`} />}
              {props.originalPost.full_image_url && (
                <ContentImage
                  source={{ uri:props.originalPost.full_image_url.startsWith("http://") ||
                      props.originalPost.full_image_url.startsWith("https://")? props.originalPost.full_image_url: `${API_URL}${props.originalPost.full_image_url}`,
                  }}style={styles.repostImage}/>
              )}
          </View>
        </View>
      )}

      {props.reactionCounts && Object.keys(props.reactionCounts).some(key => key !== 'like') && <Text style={{ color: colors.muted, paddingBottom: 8 }}>{Object.entries(props.reactionCounts).map(([key, count]) => `${REACTIONS[key] || '❤️'} ${count}`).join('  ')}</Text>}
      <Modal visible={reactionMenu} transparent animationType="fade" onRequestClose={() => setReactionMenu(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 24 }}>
          <View accessibilityViewIsModal style={{ padding: 24, backgroundColor: colors.surface, borderRadius: 12 }}>
            <Text style={{ fontSize: 20, fontWeight: '700', marginBottom: 20 }}>React to this post</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>{Object.entries(REACTIONS).map(([key, emoji]) => <TouchableOpacity key={key} accessibilityRole="button" accessibilityLabel={key} onPress={() => { setReactionMenu(false); props.onReact?.(key); }} style={{ padding: 12, borderRadius: 12, backgroundColor: key === props.myReaction ? colors.raised : colors.raised }}><Text style={{ fontSize: 26 }}>{emoji}</Text></TouchableOpacity>)}</View>
            <TouchableOpacity onPress={() => { setReactionMenu(false); props.onReact?.(null); }}><Text style={{ paddingVertical: 18, color: colors.danger }}>Remove reaction</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => setReactionMenu(false)}><Text style={{ color: colors.accent, fontWeight: '700', paddingVertical: 12 }}>Cancel</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
      <View style={styles.footer}>
        <TouchableOpacity style={styles.iconBtn} onPress={props.onPraise} onLongPress={() => props.onReact && setReactionMenu(true)} accessibilityLabel="Praise post; hold to choose a reaction">
          {props.myReaction && props.myReaction !== 'like' ? <Text style={{ fontSize: 24 }}>{REACTIONS[props.myReaction]}</Text> : <Ionicons name={props.isLiked ? "heart" : "heart-outline"} size={26} color={props.isLiked ? colors.danger : colors.text} />}
          {props.likes > 0 && <Text style={[styles.count, props.isLiked && {color: colors.danger}]}>{props.likes}</Text>}
        </TouchableOpacity>
        {props.onReact && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Choose a reaction" style={styles.iconBtn} onPress={() => setReactionMenu(true)}><Ionicons name="happy-outline" size={23} color={colors.muted} /></TouchableOpacity>}
        <TouchableOpacity accessibilityLabel="Comment on post" style={styles.iconBtn} onPress={props.onComment}>
          <Ionicons name="chatbubble-outline" size={24} color={colors.text} />
          {props.comments > 0 && <Text style={styles.count}>{props.comments}</Text>}
        </TouchableOpacity>
        <TouchableOpacity accessibilityLabel="Shoutout post" style={styles.iconBtn} onPress={props.onShoutout}>
          <Ionicons name="repeat-outline" size={26} color={colors.text} />
          {props.shoutouts > 0 && <Text style={styles.count}>{props.shoutouts}</Text>}
        </TouchableOpacity>
        <TouchableOpacity accessibilityLabel="Share post" style={styles.iconBtn} onPress={props.onShare}>
          <Ionicons name="share-social-outline" size={24} color={colors.text} />
        </TouchableOpacity>
        {props.onSave && (
          <TouchableOpacity style={[styles.iconBtn, { marginRight: 0, marginLeft: 'auto' }]} accessibilityLabel={props.isSaved ? "Unsave post" : "Save post"} onPress={props.onSave}>
            <Ionicons name={props.isSaved ? "bookmark" : "bookmark-outline"} size={24} color={props.isSaved ? colors.accent : colors.text} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  card: { backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 16 },
  header: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 16, marginBottom: 10, gap: 4 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 },
  headerRight: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  avatarContainer: { marginRight: 10 },
  avatarImage: { width: 42, height: 42, borderRadius: 12 },
  avatarPlaceholder: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.raised, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: colors.accent, fontWeight: 'bold', fontSize: 14 },
  userInfo: { justifyContent: 'center', flex: 1 },
  identityRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  username: { fontWeight: '600', fontSize: 15, color: colors.text, flexShrink: 1 },
  verifiedWrap: { marginLeft: 6 },
  accountChip: { marginLeft: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.raised },
  accountChipText: { fontSize: 12, fontWeight: '700', color: colors.accent },
  fullName: { marginTop: 2, fontSize: 12, color: colors.muted, fontWeight: '500' },
  metaStack: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 },
  metaPill: { flexDirection: 'row', alignItems: 'center', marginRight: 8, marginBottom: 4 },
  metaPillText: { fontSize: 12, color: colors.muted, marginLeft: 4 },
  time: { fontSize: 12, color: colors.muted },
  highlightStrip: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginBottom: 8 },
  highlightText: { marginLeft: 6, fontSize: 12, color: colors.accent, fontWeight: '700' },
  content: { fontSize: 16, color: colors.text, lineHeight: 25, paddingHorizontal: 16, marginBottom: 12 },
  postImage: { width: '100%', aspectRatio: 1, backgroundColor: colors.raised, marginBottom: 8 },
  repostWrapper: { paddingHorizontal: 15 },
  repostContainer: { borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 12, marginBottom: 12, backgroundColor: colors.surface },
  repostHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 5 },
  repostUsername: { fontWeight: 'bold', fontSize: 13, color: colors.text },
  repostContent: { fontSize: 13, color: colors.text, marginBottom: 5 },
  repostImage: { width: '100%', height: 170, borderRadius: 10, backgroundColor: colors.raised },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', paddingHorizontal: 8, gap: 0 },
  iconBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, minWidth: 48, minHeight: 48 },
  count: { marginLeft: 6, fontWeight: '600', fontSize: 14, color: colors.text },
  overlayHeart: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center', zIndex: 10 }
});
