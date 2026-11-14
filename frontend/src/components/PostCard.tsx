import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, typography, feedLayout } from '../design/tokens';
import PostAction from '../design/PostAction';
import { sizes, space, actionColumns } from '../design/tokens';
import AccountCategoryIcon from '../identity/AccountCategoryIcon';
import { Avatar } from '../design/primitives';
import ContentImage from './ContentImage';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TouchableOpacity } from '../design/primitives';
import Image from './MediaImage';
import PostVideo from './PostVideo';
import React, { useRef, useState } from 'react';
import { StyleSheet, View, TouchableWithoutFeedback, Animated, Modal, ScrollView, useWindowDimensions } from 'react-native';
import { Icon as Ionicons } from '../design/Icon';
import { GraduationCap, BadgeCheck, Sparkles } from 'lucide-react-native';
import { API_URL } from '../config';

interface PostCardProps {
  id: number;
  username: string;
  ownerId?: number;
  partnerDetails?: string | null;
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

  const { width, height, fontScale } = useWindowDimensions();
  const [cardWidth, setCardWidth] = useState(width);
  const insets = useSafeAreaInsets();
  const columns = actionColumns(cardWidth, fontScale, 4 + Number(!!props.onReact) + Number(!!props.onSave));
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
    <View testID="feed-post" style={styles.card} onLayout={event => setCardWidth(event.nativeEvent.layout.width)}>
      <View style={styles.header}>
        {/* 👇 WRAP THIS SECTION IN TOUCHABLE */}
        <TouchableOpacity style={styles.headerLeft} onPress={props.onUserPress}>
          <View style={styles.avatarContainer}>
             {props.ownerImage ? (
                <Image source={{ uri: `${API_URL}${props.ownerImage}` }} style={styles.avatarImage} />
             ) : (
                <Avatar name={props.username} />
             )}
          </View>

          <View style={styles.userInfo}>
            <View style={styles.identityRow}>
              <Text style={styles.username}>@{props.username}</Text>
              {props.isVerified && (
                <View accessible accessibilityRole="image" accessibilityLabel="Verified account" style={styles.verifiedWrap}>
                  <BadgeCheck size={sizes.metadata} color={colors.accent} strokeWidth={feedLayout.stroke} />
                </View>
              )}
              <AccountCategoryIcon userId={props.ownerId} userType={props.userType} details={props.partnerDetails} />
            </View>

            <View style={styles.byline}>
              {!!props.fullName && <Text style={styles.fullName}>{props.fullName}</Text>}
              <Text style={styles.time}>{props.time}</Text>
            </View>

            {(props.collegeName || props.hasLocation) ? <View style={styles.metaStack}>
              {props.collegeName && (
                <View style={styles.metaPill}>
                  <GraduationCap size={sizes.metadata} color={colors.accent} />
                  <Text style={styles.metaPillText}>{props.collegeName}</Text>
                </View>
              )}
              {props.hasLocation && (
                <View style={styles.metaPill}>
                  <Ionicons name="location-outline" size={sizes.metadata} color={colors.accent} />
                  <Text style={styles.metaPillText}>{props.locationName}</Text>
                </View>
              )}
            </View> : null}
          </View>
        </TouchableOpacity>

        <View style={styles.headerRight}>
            {props.isSaved && <Ionicons name="bookmark" size={sizes.metadata} color={colors.accent} />}
            <TouchableOpacity accessibilityLabel="Post options" onPress={props.isOwner && props.onDelete ? props.onDelete : props.onOptions}>
                <Ionicons name="ellipsis-horizontal" size={sizes.icon} color={colors.muted} />
            </TouchableOpacity>
        </View>
      </View>

      {/* REST OF THE COMPONENT (Same as before) */}
      {props.highlightReason && (
        <View style={styles.highlightStrip}>
          <Sparkles size={sizes.metadata} color={colors.accent} />
          <Text style={styles.highlightText}>{props.highlightReason}</Text>
        </View>
      )}
      {props.content && <Text style={styles.content}>{props.content}</Text>}
      {props.videoUrl && <PostVideo uri={props.videoUrl} />}
      {props.hasImage && props.imageUrl && (
        <TouchableWithoutFeedback onPress={handleDoubleTap}>
          <View>
            <ContentImage accessible accessibilityLabel={`Photo posted by @${props.username}`} source={{ uri: props.imageUrl.startsWith("http://") ||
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
          <View testID="nested-repost" style={styles.repostContainer}>
              <View style={styles.repostHeader}>
                  <Ionicons name="repeat" size={sizes.metadata} color={colors.muted} />
                  <Text style={styles.repostUsername}>@{props.originalPost.owner.username}</Text><AccountCategoryIcon userId={props.originalPost.owner.id} userType={props.originalPost.owner.user_type} />
              </View>
              {props.originalPost.content && <Text style={styles.repostContent}>{props.originalPost.content}</Text>}
              {props.originalPost.video_url && <PostVideo uri={`${API_URL}${props.originalPost.video_url}`} />}
              {props.originalPost.full_image_url && (
                <ContentImage accessible accessibilityLabel="Shared post photo"
                  source={{ uri:props.originalPost.full_image_url.startsWith("http://") ||
                      props.originalPost.full_image_url.startsWith("https://")? props.originalPost.full_image_url: `${API_URL}${props.originalPost.full_image_url}`,
                  }}style={styles.repostImage}/>
              )}
          </View>
        </View>
      )}

      {props.reactionCounts && Object.keys(props.reactionCounts).some(key => key !== 'like') && <Text style={styles.reactionSummary}>{Object.entries(props.reactionCounts).map(([key, count]) => `${REACTIONS[key] || '❤️'} ${count}`).join('  ')}</Text>}
      <Modal visible={reactionMenu} transparent animationType="fade" onRequestClose={() => setReactionMenu(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', paddingHorizontal: space.lg, paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.lg }}>
          <ScrollView accessibilityViewIsModal keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, maxHeight: height - insets.top - insets.bottom - space.lg * 2, padding: space.lg, backgroundColor: colors.surface, borderRadius: radius.control }}>
            <Text style={{ fontSize: typography.heading.fontSize, fontWeight: '700', marginBottom: space.lg }}>React to this post</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.gutter }}>{Object.entries(REACTIONS).map(([key, emoji]) => <TouchableOpacity key={key} accessibilityRole="button" accessibilityLabel={key} onPress={() => { setReactionMenu(false); props.onReact?.(key); }} style={{ padding: space.md, borderRadius: radius.control, backgroundColor: key === props.myReaction ? colors.raised : colors.raised }}><Text style={{ fontSize: typography.brand.fontSize }}>{emoji}</Text></TouchableOpacity>)}</View>
            <TouchableOpacity onPress={() => { setReactionMenu(false); props.onReact?.(null); }}><Text style={{ paddingVertical: space.gutter, color: colors.danger }}>Remove reaction</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => setReactionMenu(false)}><Text style={{ color: colors.link, fontWeight: '700', paddingVertical: space.md }}>Cancel</Text></TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
      <View style={styles.footer} testID="post-actions">
        <PostAction columns={columns} label="Praise post; hold to choose a reaction" count={props.likes} onPress={props.onPraise} onLongPress={() => props.onReact && setReactionMenu(true)} icon={props.myReaction && props.myReaction !== 'like' ? <Text allowFontScaling={false} style={{ fontSize: sizes.iconSmall, lineHeight: sizes.icon, includeFontPadding: false }}>{REACTIONS[props.myReaction]}</Text> : <Ionicons name={props.isLiked ? 'heart' : 'heart-outline'} size={sizes.icon} color={props.isLiked ? colors.reaction : colors.text} />} />
        {props.onReact && <PostAction columns={columns} label="Choose a reaction" onPress={() => setReactionMenu(true)} icon={<Ionicons name="happy-outline" size={sizes.icon} color={colors.muted} />} />}
        <PostAction columns={columns} label="Comment on post" count={props.comments} onPress={props.onComment} icon={<Ionicons name="chatbubble-outline" size={sizes.icon} color={colors.text} />} />
        <PostAction columns={columns} label="Shoutout post" count={props.shoutouts} onPress={props.onShoutout} icon={<Ionicons name="repeat-outline" size={sizes.icon} color={colors.text} />} />
        <PostAction columns={columns} label="Share post" onPress={props.onShare} icon={<Ionicons name="share-social-outline" size={sizes.icon} color={colors.text} />} />
        {props.onSave && <PostAction columns={columns} label={props.isSaved ? 'Unsave post' : 'Save post'} onPress={props.onSave} icon={<Ionicons name={props.isSaved ? 'bookmark' : 'bookmark-outline'} size={sizes.icon} color={props.isSaved ? colors.accent : colors.text} />} />}
      </View> </View>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  card: { backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.line, paddingTop: space.md, paddingBottom: space.xs },
  header: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: space.gutter, marginBottom: space.md, gap: space.xs },
  headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 },
  headerRight: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  avatarContainer: { marginRight: space.md, alignSelf: 'flex-start', marginTop: space.xs },
  avatarImage: { width: sizes.avatar.feed, height: sizes.avatar.feed, borderRadius: radius.round },
  userInfo: { justifyContent: 'center', flex: 1 },
  identityRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  username: { fontWeight: '600', fontSize: typography.body.fontSize, color: colors.text, flexShrink: 1 },
  verifiedWrap: { marginLeft: space.sm },
  byline: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.sm, alignItems: 'baseline', marginTop: space.xs },
  fullName: { fontSize: typography.caption.fontSize, color: colors.muted, fontWeight: '500' },
  metaStack: { flexDirection: 'row', flexWrap: 'wrap', marginTop: space.xs, gap: space.xs },
  metaPill: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%', flexShrink: 1 },
  metaPillText: { flexShrink: 1, fontSize: typography.caption.fontSize, color: colors.muted, marginLeft: space.xs },
  time: { fontSize: typography.caption.fontSize, color: colors.muted },
  highlightStrip: { flexDirection: 'row', alignItems: 'center', marginHorizontal: space.gutter, marginBottom: space.sm },
  highlightText: { flexShrink: 1, marginLeft: space.sm, fontSize: typography.caption.fontSize, color: colors.link, fontWeight: '700' },
  content: { fontSize: typography.body.fontSize, color: colors.text, lineHeight: typography.body.lineHeight, paddingHorizontal: space.gutter, marginBottom: space.md },
  postImage: { width: '100%', aspectRatio: 1, backgroundColor: colors.raised, marginBottom: space.sm },
  repostWrapper: { paddingHorizontal: space.gutter },
  repostContainer: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.media, padding: space.md, marginBottom: space.md, backgroundColor: colors.surface },
  repostHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs, marginBottom: space.sm },
  repostUsername: { flexShrink: 1, fontWeight: '600', fontSize: typography.caption.fontSize, color: colors.text },
  repostContent: { ...typography.body, color: colors.text, marginBottom: space.sm },
  repostImage: { width: '100%', borderRadius: radius.control, backgroundColor: colors.raised },
  reactionSummary: { ...typography.caption, color: colors.muted, paddingHorizontal: space.gutter, paddingBottom: space.xs },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', paddingHorizontal: space.sm, gap: 0 },
  iconBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.sm, minWidth: 48, minHeight: sizes.control },
  count: { marginLeft: space.sm, fontWeight: '600', fontSize: typography.label.fontSize, color: colors.text },
  overlayHeart: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center', zIndex: 10 }
});
