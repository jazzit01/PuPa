import { useJoinSquad } from '../hooks/useJoinSquad';
import { useReducedMotion } from '../hooks/useReducedMotion';
import React, { useContext, useEffect, useRef, useState } from 'react';
import { Animated, Linking, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { BadgeCheck, Bookmark, Ellipsis, Heart, MessageCircle, Repeat2, Send, Share2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import axios from 'axios';
import PostPromptCard, { type PostPrompt } from './PostPromptCard';
import PostPollCard, { type Poll } from './PostPollCard';
import { useToast } from '../context/ToastContext';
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
  displayName?: string;
  photoUrls?: string[];
  prompt?: PostPrompt | null;
  poll?: Poll | null;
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
  const pendingTap = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [photo, setPhoto] = useState<string>();
  const [photoZoomed, setPhotoZoomed] = useState(false);
  const closePhoto = () => {
    setPhoto(undefined);
    setPhotoZoomed(false);
  };
  const burst = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();
  useEffect(() => () => clearTimeout(pendingTap.current), []);
  const haptic = () => { if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {}); };
  const photoPress = (uri: string) => {
    if (!pendingTap.current) {
      pendingTap.current = setTimeout(() => { pendingTap.current = undefined; setPhoto(uri); }, 280);
      return;
    }
    clearTimeout(pendingTap.current); pendingTap.current = undefined;
    haptic();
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
  const [menu, setMenu] = useState<'more' | 'reactions' | 'delete' | 'repost' | null>(null);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const { userData, userToken } = useAuth();
  const toast = useToast();
  const squad = useJoinSquad(props.category === 'collab' ? props.postId : undefined);
  const isOwner = !!props.ownerId && String(props.ownerId) === String(userData?.user_id);
  const canMessage = !!props.ownerId && !isOwner;
  const columns = actionColumns(cardWidth, fontScale, canMessage ? 5 : 4);
  const photos = props.photoUrls?.length ? props.photoUrls.map(url => API_URL + url) : props.imageUrl ? [props.imageUrl] : [];
  const [reposts, setReposts] = useState(0);
  const reposting = useRef(false);
  async function repost() {
    if (!props.postId || reposting.current) return;
    reposting.current = true;
    setReposts(count => count + 1);
    try {
      await axios.post(`${API_URL}/posts/${props.postId}/shoutout`, {}, { headers: { Authorization: `Bearer ${userToken}` } });
      toast('reposted');
    } catch { setReposts(count => count - 1); toast('repost failed'); }
    finally { reposting.current = false; }
  }
  async function share(whatsapp = false) {
    if (!props.postId) return;
    const message = [props.content?.trim(), `https://wson.app/p/${props.postId}`].filter(Boolean).join('\n\n');
    try {
      if (whatsapp) await Linking.openURL('https://wa.me/?text=' + encodeURIComponent(message));
      else if (Platform.OS !== 'web') await Share.share({ message });
      else if (navigator.share) await navigator.share({ text: message });
      else { await navigator.clipboard.writeText(message); toast('link copied'); }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) toast('share unavailable');
    }
  }
  async function openMention(mention: string) {
    try {
      const { data } = await axios.get(`${API_URL}/users/by-username/${encodeURIComponent(mention)}`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      navigation.navigate('UserProfile', { userId: data.id });
    } catch { toast('account unavailable'); }
  }
  const original = props.originalPost;
  const run = (action: () => void) => { setMenu(null); action(); };

  return <View testID="post-card" style={styles.card} onLayout={event => setCardWidth(event.nativeEvent.layout.width)}>
    <View style={styles.header}>
      <TouchableOpacity accessibilityLabel={`@${props.username}`} style={styles.author} onPress={props.onUserPress ?? (props.ownerId ? () => navigation.navigate('UserProfile', { userId: props.ownerId }) : undefined)}>
        {props.ownerImage ? <MediaImage source={{ uri: `${API_URL}${props.ownerImage}` }} style={styles.avatar} /> : <Avatar name={props.username} />}
        <View style={styles.identity}>
          <View style={styles.handle}>
            <Text numberOfLines={1} style={styles.username}>{props.displayName || `@${props.username}`}</Text>
            <AccountCategoryIcon userId={props.ownerId} userType={props.userType} />
            {props.isVerified && <View accessible accessibilityLabel="Verified account"><BadgeCheck size={sizes.metadata} color={colors.accent} /></View>}
          </View>
          <Text numberOfLines={1} style={styles.pill}>{props.time}</Text>
        </View>
      </TouchableOpacity>
      <TouchableOpacity accessibilityLabel="Post options" onPress={() => setMenu('more')} style={styles.options}>
        {props.isSaved && <Bookmark size={sizes.metadata} color={colors.link} fill={colors.raised} />}
        <Ellipsis size={sizes.icon} color={colors.muted} />
      </TouchableOpacity>
    </View>
    {!!props.content && <Text style={styles.content}>{props.content.split(/([#@][\p{L}\p{N}_.]+[\p{L}\p{N}_]|[#@][\p{L}\p{N}_])/u).map((part, index) =>
      /^[@#]/.test(part) && index % 2 === 1 ? <Text key={index} accessibilityRole="link" style={{ color: colors.link, fontWeight: '700' }}
        onPress={() => part[0] === '#' ? navigation.navigate('TopicFeed', { topicName: part.slice(1) }) : void openMention(part.slice(1))}>{part}</Text> : part)}</Text>}
    {photos.length > 0 && <View style={styles.media}>
      {photos.length === 1 ? <Pressable accessibilityLabel="Open photo" onPress={() => photoPress(photos[0])}>
        <FeedPhoto key={photos[0]} uri={photos[0]} />
      </Pressable> : <View style={styles.album}>
        {photos.map((uri, index) => <Pressable key={uri} accessibilityLabel={`Open photo ${index + 1}`}
          onPress={() => photoPress(uri)} style={{ width: '50%', height: photos.length === 2 || (photos.length === 3 && index === 0) ? '100%' : '50%',
            position: photos.length === 3 && index === 2 ? 'absolute' : 'relative', right: photos.length === 3 && index === 2 ? 0 : undefined, bottom: photos.length === 3 && index === 2 ? 0 : undefined }}>
          <MediaImage source={{ uri }} resizeMode="cover" style={StyleSheet.absoluteFillObject} />
        </Pressable>)}
      </View>}
      <Animated.View pointerEvents="none" style={[styles.burst, {
        opacity: burst.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
        transform: [{ scale: burst.interpolate({ inputRange: [0, 1, 2], outputRange: [.45, 1, 1.28] }) }],
      }]}><Heart size={84} color="white" fill={colors.reaction} strokeWidth={1.8} /></Animated.View>
    </View>}
    {props.prompt && props.postId && <PostPromptCard key={props.postId} id={props.postId} prompt={props.prompt} />}
    {props.poll && props.postId && <PostPollCard key={props.postId} id={props.postId} poll={props.poll} />}
    {props.videoUrl && <View style={styles.media}><Clip uri={props.videoUrl} /></View>}
    {original && <View style={styles.quote}>
      <View style={styles.handle}>
        <Text accessibilityRole="link" onPress={() => navigation.navigate('UserProfile', { userId: original.owner.id })} style={styles.quoteAuthor}>@{original.owner.username}</Text>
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
      <PostAction columns={columns} label={props.isLiked ? 'Remove vibe' : 'Vibe'} count={props.likes} onPress={() => { haptic(); props.onPraise(); }}
        onLongPress={props.onReact ? () => setMenu('reactions') : undefined}
        icon={props.myReaction && props.myReaction !== 'like'
          ? <Text style={{ fontSize: sizes.iconSmall }}>{reactions[props.myReaction]}</Text>
          : <Heart size={sizes.iconSmall} color={props.isLiked ? colors.reaction : colors.muted} fill={props.isLiked ? colors.reaction : 'none'} />} />
      <PostAction columns={columns} label="Takes" count={props.comments} onPress={props.onComment} icon={<MessageCircle size={sizes.iconSmall} color={colors.muted} />} />
      <PostAction columns={columns} label="Shoutout" count={props.shoutouts + reposts} onPress={() => setMenu('repost')} icon={<Repeat2 size={sizes.iconSmall} color={colors.muted} />} />
      {canMessage ? <PostAction columns={columns} label={`Ping @${props.username}`} onPress={() => navigation.navigate('Chat', { otherUserId: props.ownerId, otherUsername: props.username })} icon={<Send size={sizes.iconSmall} color={colors.muted} />} /> : null}
      <PostAction columns={columns} label="Share" onPress={() => void share()} icon={<Share2 size={sizes.iconSmall} color={colors.muted} />} />
    </View>

    <Modal visible={!!photo} animationType="fade" onRequestClose={closePhoto}>
      <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom, backgroundColor: colors.background }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: space.gutter }}>
          <TouchableOpacity accessibilityRole="button" onPress={closePhoto}><Text>Close photo</Text></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" onPress={() => setPhotoZoomed(value => !value)}><Text>{photoZoomed ? 'Zoom out' : 'Zoom in'}</Text></TouchableOpacity>
        </View>
        {!!photo && <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
          <ScrollView horizontal scrollEnabled={photoZoomed}>
            <MediaImage source={{ uri: photo }} resizeMode="contain" style={{ width: width * (photoZoomed ? 2 : 1), height: height * (photoZoomed ? 1.56 : .78) }} />
          </ScrollView>
        </ScrollView>}
      </View>
    </Modal>
    <Modal transparent visible={menu !== null} animationType="fade" onRequestClose={() => setMenu(null)}>
      <View style={[styles.overlay, { paddingTop: insets.top + space.gutter, paddingBottom: insets.bottom + space.gutter }]}>
        <TouchableOpacity accessibilityLabel="Dismiss post options" style={StyleSheet.absoluteFillObject} onPress={() => setMenu(null)} />
        <ScrollView accessibilityViewIsModal keyboardShouldPersistTaps="handled" style={[styles.sheet, { maxHeight: height - insets.top - insets.bottom - space.xl }]}>
          {menu === 'repost' ? <>
            <TouchableOpacity style={styles.option} onPress={() => run(() => void repost())}><Text>Shoutout</Text></TouchableOpacity>
            <TouchableOpacity style={styles.option} onPress={() => run(() => navigation.navigate('CreatePost', {
              quote: { id: props.postId, username: props.username, content: props.content },
            }))}><Text>Quote</Text></TouchableOpacity>
          </> : menu === 'delete' ? <>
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
            <TouchableOpacity style={styles.option} onPress={() => run(() => void share())}><Text>share</Text></TouchableOpacity>
            <TouchableOpacity style={styles.option} onPress={() => run(() => void share(true))}><Text>Share to WhatsApp</Text></TouchableOpacity>
            {props.postId && <TouchableOpacity style={styles.option} onPress={() => run(() => navigation.navigate('Inbox', { sharePing: { shared_post_id: props.postId } }))}><Text>Share via Ping</Text></TouchableOpacity>}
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
  pill: { ...typography.caption, color: colors.muted },
  options: { alignItems: 'center', flexDirection: 'row', gap: space.xs },
  content: { fontSize: 15, lineHeight: 21.75, paddingHorizontal: space.gutter },
  media: { marginHorizontal: space.gutter, overflow: 'hidden', borderRadius: 14 },
  album: { flexDirection: 'row', flexWrap: 'wrap', aspectRatio: 16 / 9 },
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
