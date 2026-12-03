import { useJoinSquad } from '../hooks/useJoinSquad';
import { useReducedMotion } from '../hooks/useReducedMotion';
import React, { useContext, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { BadgeCheck, Bookmark, Ellipsis, Flame, Heart, MessageCircle, Repeat2, Send } from 'lucide-react-native';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { Avatar, Text, TouchableOpacity } from '../design/primitives';
import PostAction from '../design/PostAction';
import { useStyles, useTheme } from '../design/Theme';
import { actionColumns, type Palette, radius, sizes, space, typography } from '../design/tokens';
import AccountCategoryIcon from '../identity/AccountCategoryIcon';
import MediaImage from './MediaImage';
import PostVideo from './PostVideo';
import FeedPhoto from './FeedPhoto';
import FeedClip from './FeedClip';
import { FeedViewport } from './FeedViewport';

interface PostCardProps {
  postId?: number;
  category?: string;
  rolesNeeded?: string[];
  campusOnly?: boolean;
  username: string;
  ownerId?: number;
  ownerImage?: string | null;
  userType?: string | null;
  isVerified?: boolean;
  time: string;
  content?: string;
  likes: number;
  comments: number;
  shoutouts: number;
  isLiked: boolean;
  isSaved?: boolean;
  myReaction?: string | null;
  onReact?: (reaction: string | null) => void | Promise<void>;
  imageUrl?: string;
  videoUrl?: string;
  originalPost?: any;
  onUserPress?: () => void;
  onPraise: () => void;
  onComment: () => void;
  onShoutout: () => void;
  onShare: () => void;
  onDelete: () => void;
  onSave?: () => void;
}

const reactions: Record<string, string> = { like: '❤️', fire: '🔥', laugh: '😂', celebrate: '🎉', support: '🤝', sad: '😢' };

function Clip({ uri }: { uri: string }) {
  const viewport = useContext(FeedViewport);
  return viewport ? <FeedClip key={uri} uri={uri} /> : <PostVideo key={uri} uri={uri} />;
}

export default function PostCard(props: PostCardProps) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);
  const { width, height, fontScale } = useWindowDimensions();
  const [cardWidth, setCardWidth] = useState(width);
  const lastPhotoPress = useRef(0);
  const burst = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();
  const photoPress = () => {
    const now = Date.now();
    if (now - lastPhotoPress.current >= 300) {
      lastPhotoPress.current = now;
      return;
    }
    lastPhotoPress.current = 0;
    if (!props.isLiked) {
      if (props.onReact) void props.onReact('like');
      else props.onPraise();
    }
    if (reduced) return;
    burst.stopAnimation();
    burst.setValue(0);
    Animated.sequence([
      Animated.timing(burst, { toValue: 1, duration: 175, useNativeDriver: true }),
      Animated.delay(120),
      Animated.timing(burst, { toValue: 2, duration: 230, useNativeDriver: true }),
    ]).start();
  };
  const [menu, setMenu] = useState<'more' | 'reactions' | 'delete' | null>(null);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const { userData } = useAuth();
  const squad = useJoinSquad(props.category === 'collab' ? props.postId : undefined);
  const isOwner = !!props.ownerId && String(props.ownerId) === String(userData?.user_id);
  const canMessage = !!props.ownerId && !isOwner;
  const columns = actionColumns(cardWidth, fontScale, canMessage ? 4 : 3);
  const activity = props.originalPost ? 'shoutout' : props.category === 'collab' ? 'collab' : props.videoUrl ? 'clip' : props.imageUrl ? 'photo'
    : /\b(collab|collaboration)\b/i.test(props.content || '') ? 'collab'
    : /\b(idea|project)\b/i.test(props.content || '') ? 'idea' : 'vibe';
  const glyph: Record<string, string> = { idea: "💡", collab: "🚀", vibe: "🔥", photo: "📷", clip: "▶", shoutout: "↗" };
  const metadata = [`${glyph[activity]} ${activity}`, props.time.replace(/ ago$/, '').replace('Just now', 'now')].filter(Boolean).join(' · ');
  const original = props.originalPost;
  const run = (action: () => void) => { setMenu(null); action(); };

  return <View testID="post-card" style={styles.card} onLayout={event => setCardWidth(event.nativeEvent.layout.width)}>
    <View style={styles.header}>
      <TouchableOpacity accessibilityLabel={`@${props.username}`} style={styles.author} onPress={props.onUserPress}>
        {props.ownerImage ? <MediaImage source={{ uri: `${API_URL}${props.ownerImage}` }} style={styles.avatar} /> : <Avatar name={props.username} />}
        <View style={styles.identity}>
          <View style={styles.handle}>
            <Text numberOfLines={1} style={styles.username}>@{props.username}</Text>
            <AccountCategoryIcon userId={props.ownerId} userType={props.userType} />
            {props.isVerified && <View accessible accessibilityLabel="Verified account"><BadgeCheck size={sizes.metadata} color={colors.link} /></View>}
          </View>
          <Text numberOfLines={1} style={styles.pill}>{metadata}</Text>
        </View>
      </TouchableOpacity>
      <TouchableOpacity accessibilityLabel="Post options" onPress={() => setMenu('more')} style={styles.options}>
        {props.isSaved && <Bookmark size={sizes.metadata} color={colors.link} fill={colors.raised} />}
        <Ellipsis size={sizes.icon} color={colors.muted} />
      </TouchableOpacity>
    </View>
    {!!props.content && <Text style={styles.content}>{props.content}</Text>}
    {props.imageUrl && <Pressable accessible={false} style={styles.media} onPress={photoPress}>
      <FeedPhoto key={props.imageUrl} uri={props.imageUrl} />
      <Animated.View pointerEvents="none" style={[styles.burst, {
        opacity: burst.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
        transform: [{ scale: burst.interpolate({ inputRange: [0, 1, 2], outputRange: [.45, 1, 1.28] }) }],
      }]}><Heart size={84} color="white" fill={colors.reaction} strokeWidth={1.8} /></Animated.View>
    </Pressable>}
    {props.videoUrl && <View style={styles.media}><Clip uri={props.videoUrl} /></View>}
    {original && <View style={styles.quote}>
      <View style={styles.handle}>
        <Text style={styles.quoteAuthor}>@{original.owner.username}</Text>
        <AccountCategoryIcon userId={original.owner.id} userType={original.owner.user_type} />
      </View>
      {!!original.content && <Text style={styles.quoteText}>{original.content}</Text>}
      {original.full_image_url && <FeedPhoto key={original.full_image_url} uri={original.full_image_url} />}
      {original.video_url && <Clip uri={`${API_URL}${original.video_url}`} />}
    </View>}

    {props.category === 'collab' && <View style={styles.squad}>
      {!!props.rolesNeeded?.length && <Text style={styles.roles}>{props.rolesNeeded.join(' · ')}</Text>}
      <TouchableOpacity accessibilityLabel="Join squad" onPress={squad.join} disabled={squad.joining} style={styles.join}>
        <Text style={styles.joinText}>{squad.joining ? 'joining…' : 'join squad'}</Text>
      </TouchableOpacity>
    </View>}
    <View testID="post-actions" style={styles.footer}>
      <PostAction columns={columns} label={props.isLiked ? 'Remove vibe' : 'Vibe'} count={props.likes} onPress={props.onPraise}
        onLongPress={props.onReact ? () => setMenu('reactions') : undefined}
        icon={props.myReaction && props.myReaction !== 'like'
          ? <Text style={{ fontSize: sizes.iconSmall }}>{reactions[props.myReaction]}</Text>
          : <Flame size={sizes.iconSmall} color={props.isLiked ? colors.reaction : colors.muted} fill={props.isLiked ? colors.reaction : 'none'} />} />
      <PostAction columns={columns} label="Reply" count={props.comments} onPress={props.onComment} icon={<MessageCircle size={sizes.iconSmall} color={colors.muted} />} />
      <PostAction columns={columns} label="Shoutout" count={props.shoutouts} onPress={props.onShoutout} icon={<Repeat2 size={sizes.iconSmall} color={colors.muted} />} />
      {canMessage ? <PostAction columns={columns} label={`Message @${props.username}`} onPress={() => navigation.navigate('Chat', { otherUserId: props.ownerId, otherUsername: props.username })} icon={<Send size={sizes.iconSmall} color={colors.muted} />} /> : null}
    </View>

    <Modal transparent visible={menu !== null} animationType="fade" onRequestClose={() => setMenu(null)}>
      <View style={[styles.overlay, { paddingTop: insets.top + space.gutter, paddingBottom: insets.bottom + space.gutter }]}>
        <TouchableOpacity accessibilityLabel="Dismiss post options" style={StyleSheet.absoluteFillObject} onPress={() => setMenu(null)} />
        <ScrollView accessibilityViewIsModal keyboardShouldPersistTaps="handled" style={[styles.sheet, { maxHeight: height - insets.top - insets.bottom - space.xl }]}>
          {menu === 'delete' ? <>
            <Text style={[typography.label, { textAlign: 'center' }]}>Delete this post?</Text>
            <TouchableOpacity style={styles.option} onPress={() => run(props.onDelete)}><Text style={{ color: colors.danger }}>Confirm delete</Text></TouchableOpacity>
          </> : menu === 'reactions' ? <>
            <View style={styles.reactions}>{Object.entries(reactions).map(([key, emoji]) =>
              <TouchableOpacity key={key} accessibilityLabel={key} accessibilityState={{ selected: key === props.myReaction }} onPress={() => run(() => props.onReact?.(key))} style={styles.option}>
                <Text style={typography.brand}>{emoji}</Text>
              </TouchableOpacity>)}</View>
            {props.isLiked && <TouchableOpacity style={styles.option} onPress={() => run(() => props.onReact?.(null))}><Text>remove vibe</Text></TouchableOpacity>}
          </> : <>
            {props.onSave && <TouchableOpacity style={styles.option} onPress={() => run(() => props.onSave?.())}><Text>{props.isSaved ? 'unsave' : 'save'}</Text></TouchableOpacity>}
            {props.onReact && <TouchableOpacity style={styles.option} onPress={() => setMenu('reactions')}><Text>choose vibe</Text></TouchableOpacity>}
            <TouchableOpacity style={styles.option} onPress={() => run(props.onShare)}><Text>share</Text></TouchableOpacity>
            {isOwner && <TouchableOpacity style={styles.option} onPress={() => setMenu('delete')}><Text style={{ color: colors.danger }}>Delete</Text></TouchableOpacity>}
            {!isOwner && !!props.postId && <TouchableOpacity style={styles.option} onPress={() => run(() => navigation.navigate('Safety', {
              target: { type: 'post', id: props.postId, label: 'post' },
            }))}><Text>Report</Text></TouchableOpacity>}
            {canMessage && <TouchableOpacity style={styles.option} onPress={() => run(() => navigation.navigate('Safety', {
              blockOnly: true, target: { type: 'user', id: props.ownerId, label: `@${props.username}` },
            }))}><Text style={{ color: colors.danger }}>Block author</Text></TouchableOpacity>}
          </>}
          <TouchableOpacity style={styles.option} onPress={() => setMenu(null)}><Text style={{ color: colors.link }}>close</Text></TouchableOpacity>
        </ScrollView>
      </View>
    </Modal>
  </View>;
}

const createStyles = (colors: Palette) => StyleSheet.create({
  card: { backgroundColor: colors.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line, paddingTop: space.lg, paddingBottom: space.md, gap: space.md },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.gutter },
  author: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: space.md },
  identity: { flex: 1, minWidth: 0, gap: space.xs },
  handle: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  username: { ...typography.label, fontWeight: '700' },
  avatar: { width: sizes.avatar.feed, height: sizes.avatar.feed, borderRadius: radius.round, backgroundColor: colors.raised },
  pill: { ...typography.caption, color: colors.muted, backgroundColor: colors.raised, alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: space.sm, borderRadius: radius.round },
  options: { alignItems: 'center', flexDirection: 'row', gap: space.xs },
  content: { fontSize: 17, lineHeight: 25, paddingHorizontal: space.gutter },
  media: { marginHorizontal: space.gutter },
  burst: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  quote: { borderLeftWidth: 1, borderColor: colors.line, marginHorizontal: space.gutter, paddingLeft: space.md, gap: space.sm },
  quoteAuthor: { ...typography.label, color: colors.muted },
  quoteText: typography.body,
  squad: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm, marginHorizontal: space.gutter },
  roles: { ...typography.caption, color: colors.muted, flex: 1 },
  join: { alignItems: 'center', borderRadius: radius.round, paddingHorizontal: space.gutter, backgroundColor: colors.accent },
  joinText: { ...typography.label, color: colors.onAccent },
  footer: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: space.sm },
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.overlay },
  sheet: { flexGrow: 0, width: '85%', maxWidth: 380, borderRadius: radius.media, backgroundColor: colors.surface, padding: space.sm },
  reactions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  option: { alignItems: 'center', paddingHorizontal: space.sm },
});
