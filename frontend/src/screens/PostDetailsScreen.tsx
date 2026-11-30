import { sizes, space, radius, typography } from '../design/tokens';
import AccountCategoryIcon from '../identity/AccountCategoryIcon';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TextInput, TouchableOpacity, SafeAreaView } from '../design/primitives';
import { usePostActions } from '../hooks/usePostActions';
import React, { useState, useEffect, useRef } from 'react';
import type { TextInput as NativeTextInput } from 'react-native';
import { usePostReply } from '../hooks/usePostReply';
import { addReply, flattenReplies, type PostReply } from '../utils/postReplies';
import {
  StyleSheet, View, Modal, Pressable, FlatList, ActivityIndicator, KeyboardAvoidingView, Platform, Alert, Share } from 'react-native';
import { Icon as Ionicons } from '../design/Icon';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import PostCard from '../components/PostCard';
import { timeAgo } from '../utils/timeAgo';
import { API_URL } from '../config';

export default function PostDetailsScreen({ route, navigation }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const { userToken, userData } = useAuth();

  // Handle both scenarios: Passed Object OR Passed ID
  const commentsOnly = route.params?.commentsOnly === true;
  const initialPost = route.params?.post;
  const postId = route.params?.postId || initialPost?.id;

  const [post, setPost] = useState<any>(null);
  const [comments, setComments] = useState<PostReply[]>([]);
  const [newComment, setNewComment] = useState('');

  const [replyToCommentId, setReplyToCommentId] = useState<number | null>(null);
  const [replyToUsername, setReplyToUsername] = useState<string | null>(null);

  const [loading, setLoading] = useState(true); // Load if no data yet
  const composer = useRef<NativeTextInput>(null);
  const draft = useRef('');
  const reply = usePostReply(postId);

  // 1. Fetch Data (Post + Comments)
  const fetchData = async () => {
    try {
      // Recheck server privacy even if navigation supplied a cached post.
      {
          const postRes = await axios.get(`${API_URL}/posts/${postId}`, {
              headers: { Authorization: `Bearer ${userToken}` }
          });
          setPost(postRes.data);
      }

      // Always fetch comments
      const commentsRes = await axios.get(`${API_URL}/posts/${postId}/comments`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setComments(commentsRes.data);
    } catch (error) {
      console.log("Error loading post");
      Alert.alert("Error", "Could not load post details.");
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  };


  const actions = usePostActions((id, patch) => setPost((current: any) => current?.id === id ? { ...current, ...patch } : current));
  useEffect(() => {
      if (postId) {
        fetchData();
      } else {
        setLoading(false);
      }
  }, [postId]);

  const handleSendComment = () => {
    const content = newComment.trim();
    const parentId = replyToCommentId;
    const parentUsername = replyToUsername;
    void reply.send(content, parentId, () => {
      draft.current = '';
      setNewComment('');
      setReplyToCommentId(null);
      setReplyToUsername(null);
    }, confirmed => {
      setComments(current => addReply(current, confirmed));
      setPost((current: any) => current ? { ...current, comments_count: current.comments_count + 1 } : current);
    }, () => {
      if (!draft.current) {
        draft.current = content;
        setNewComment(content);
        setReplyToCommentId(parentId);
        setReplyToUsername(parentUsername);
      }
    });
  };

  const handleShoutout = async () => {
    if (!post) return;

    Alert.alert("Shoutout", "Repost this?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Yes",
        onPress: async () => {
          try {
            await axios.post(`${API_URL}/posts/${post.id}/shoutout`, {}, {
              headers: { Authorization: `Bearer ${userToken}` }
            });
            setPost((prev: any) => prev ? ({ ...prev, shoutouts_count: prev.shoutouts_count + 1 }) : prev);
          } catch (error) {
            Alert.alert("Error", "Could not create shoutout.");
          }
        }
      }
    ]);
  };

  const handleOptions = () => {
    if (!post) return;
    const isOwner = String(userData?.user_id) === String(post.owner?.id);
    if (isOwner) {
      Alert.alert("Options", "", [
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            Alert.alert("Delete Post", "This post will be removed permanently.", [
              { text: "Cancel", style: "cancel" },
              {
                text: "Delete",
                style: "destructive",
                onPress: async () => {
                  try {
                    await axios.delete(`${API_URL}/posts/${post.id}`, {
                      headers: { Authorization: `Bearer ${userToken}` }
                    });
                    navigation.goBack();
                  } catch (error: any) {
                    Alert.alert("Error", error.response?.data?.detail || "Could not delete post.");
                  }
                }
              }
            ]);
          }
        },
        { text: "Save", onPress: () => actions.save(post) },
        { text: "Cancel", style: "cancel" }
      ]);
    } else {
      Alert.alert("Options", "", [
        { text: "Report", onPress: () => navigation.navigate('Safety' as never, { target: { type: 'post', id: post.id, label: `post #${post.id}` } } as never) },
        { text: "Save", onPress: () => actions.save(post) },
        { text: "Cancel", style: "cancel" }
      ]);
    }
  };

  const handleShare = async () => {
    if (!post) return;
    try {
      await Share.share({
        message: `Check out this post by @${post.owner?.username}: ${post.content} - via WSON`,
      });
    } catch (error) {
      console.log(error);
    }
  };

  const renderHeader = () => {
      if (!post) return null;

      let formattedOriginal = null;
      if (post.original_post) {
          formattedOriginal = {
              ...post.original_post,
              full_image_url: post.original_post.image_url ? `${API_URL}${post.original_post.image_url}` : null
          };
      }

      return (
        <View style={{ marginBottom: space.lg }}>
          <PostCard
                  postId={post.id} category={post.category} rolesNeeded={post.roles_needed} campusOnly={post.campus_only}
            username={post.owner?.username || "User"}
            ownerImage={post.owner?.profile_image_url}
            ownerId={post.owner?.id} userType={post.owner?.user_type}
            collegeName={post.owner?.college_name}
            isVerified={!!post.owner?.is_verified_partner}
            time={timeAgo(post.created_at)}
            content={post.content}
            originalPost={formattedOriginal}
            likes={post.likes_count}
            comments={post.comments_count + Number(!!reply.pending)}
            shoutouts={post.shoutouts_count}
            isLiked={post.is_liked}
        myReaction={post.my_reaction} onReact={reaction => actions.react(post, reaction)}
            isSaved={post.is_saved}
            videoUrl={post.video_url ? `${API_URL}${post.video_url}` : undefined}
            imageUrl={post.image_url ? `${API_URL}${post.image_url}` : undefined}
            locationName={post.location_name}

            // Interaction Handlers (Simplified for Detail View)
            onComment={() => composer.current?.focus()}
            onPraise={() => actions.react(post, post.is_liked ? null : 'like')}
            onShoutout={handleShoutout}
            onShare={handleShare}
            onOptions={handleOptions}
            onSave={() => actions.save(post)}
          />
          <View style={styles.divider}>
            <Text style={styles.sectionTitle}>Comments</Text>
          </View>
        </View>
      );
  };

  if (loading && !commentsOnly) {
      return <View style={styles.center}><ActivityIndicator size="large" color={colors.accent} /></View>;
  }

  const screen = (
    <SafeAreaView edges={commentsOnly ? ['bottom', 'left', 'right'] : undefined} style={commentsOnly ? styles.sheet : styles.container}>
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityLabel="Go back">
          <Ionicons name={commentsOnly ? "close" : "arrow-back"} size={sizes.icon} color={colors.text} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={styles.navTitle}>{commentsOnly ? 'Replies' : 'Post'}</Text>
        <View style={{ width: sizes.control }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : Platform.OS === "android" ? "height" : undefined} style={{ flex: 1 }}>
        <FlatList
          data={flattenReplies(reply.pending ? addReply(comments, reply.pending) : comments)}
          keyExtractor={(item) => item.id.toString()}
          ListHeaderComponent={commentsOnly ? undefined : renderHeader}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          renderItem={({ item }) => {
            const isOwner = post?.owner?.username === item.username;
            return (
            <View style={[styles.commentItem, { marginLeft: Math.min(item.depth, 3) * space.md }]} >
              <View style={styles.avatarSmall}>
                <Text style={styles.avatarTextSmall}>
                  {item.username?.charAt(0).toUpperCase() || "U"}
                </Text>
              </View>

              <View style={styles.commentBubble}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: 'center' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={styles.commentUser}>@{item.username}</Text><AccountCategoryIcon userId={item.user_id} />
                    {isOwner && (
                      <View style={{ backgroundColor: colors.raised, borderRadius: 4, paddingHorizontal: space.sm, paddingVertical: 2, marginLeft: space.sm }}>
                        <Text style={{ fontSize: typography.caption.fontSize, color: colors.link, fontWeight: 'bold' }}>Author</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.commentTime}>{timeAgo(item.created_at)}</Text>
                </View>

                <Text style={styles.commentText}>{item.content}</Text>

                {/* ✅ ACTIONS ROW (Praise / Reply / Remove) */}
                {typeof item.id === 'number' && <View style={styles.commentActionsRow}>
                  {/* 🔥 PRAISE */}
                  <TouchableOpacity
                    style={[styles.commentActionBtn, { flexDirection: 'row', alignItems: 'center' }]}
                    onPress={async () => {
                      try {
                        if (item.is_liked) {
                          await axios.delete(
                            `${API_URL}/posts/comments/${item.id}/praise`,
                            { headers: { Authorization: `Bearer ${userToken}` } }
                          );
                        } else {
                          await axios.post(
                            `${API_URL}/posts/comments/${item.id}/praise`,
                            {},
                            { headers: { Authorization: `Bearer ${userToken}` } }
                          );
                        }
                        fetchData();
                      } catch {
                        Alert.alert("Error", "Could not praise this comment");
                      }
                    }}
                  >
                    <Ionicons name={item.is_liked ? "heart" : "heart-outline"} size={sizes.metadata} color={item.is_liked ? colors.danger : colors.muted} />
                    <Text style={[styles.commentActionText, { marginLeft: space.xs, color: item.is_liked ? colors.danger : colors.text }]}>{item.likes_count || 0}</Text>
                  </TouchableOpacity>

                  {/* 💬 REPLY */}
                  <TouchableOpacity
                    style={styles.commentActionBtn}
                    onPress={() => {
                      setReplyToCommentId(Number(item.id));
                      setReplyToUsername(item.username);
                      composer.current?.focus();
                    }}
                  >
                    <Text style={styles.commentActionText}>Reply</Text>
                  </TouchableOpacity>

                  {/* 🧹 REMOVE */}
                  <TouchableOpacity
                    style={styles.commentActionBtn}
                    onPress={async () => {
                      try {
                        await axios.delete(`${API_URL}/posts/comments/${item.id}`, {
                          headers: { Authorization: `Bearer ${userToken}` },
                        });
                        fetchData();
                      } catch {
                        Alert.alert("Not allowed", "You can’t remove this comment");
                      }
                    }}
                  >
                    <Text style={[styles.commentActionText, { color: colors.danger }]}>
                      Remove
                    </Text>
                  </TouchableOpacity>
                </View>}
              </View>
            </View>
            );
          }}
          ListEmptyComponent={loading ? <ActivityIndicator style={{ marginTop: space.lg }} color={colors.accent} /> : <Text style={styles.emptyText}>no replies yet</Text>}
          contentContainerStyle={{ paddingBottom: space.gutter }}
        />

        <View>
          {replyToUsername && (
            <View style={styles.replyBanner}>
              <Text style={styles.replyBannerText}>Replying to @{replyToUsername}</Text>
              <TouchableOpacity accessibilityLabel="Cancel reply" onPress={() => { setReplyToCommentId(null); setReplyToUsername(null); }}>
                <Ionicons name="close" size={sizes.metadata} color={colors.muted} />
              </TouchableOpacity>
            </View>
          )}
          <View style={styles.inputBar}><TextInput
            ref={composer}
            style={styles.input}
            placeholder={replyToUsername ? `Reply to @${replyToUsername}...` : "Add a comment..."}
            value={newComment}
            onChangeText={value => { draft.current = value; setNewComment(value); }}
            multiline
          />
          <TouchableOpacity onPress={handleSendComment} disabled={loading || !!reply.pending || !newComment.trim()} accessibilityLabel="Send comment">
            <Ionicons name="send" size={sizes.icon} color={colors.accent} />
          </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
  if (!commentsOnly) return screen;
  return <Modal transparent visible animationType="fade" onRequestClose={() => navigation.goBack()} statusBarTranslucent>
    <View accessibilityViewIsModal style={styles.overlay}>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss replies" style={styles.backdrop} onPress={() => navigation.goBack()} />
      {screen}
    </View>
  </Modal>;
}

const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, paddingTop: 0 },
  overlay: { flex: 1, backgroundColor: colors.overlay },
  backdrop: { flexBasis: '22%', width: '100%' },
  sheet: { flex: 1, zIndex: 1, backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  navBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.gutter, paddingVertical: space.xs, minHeight: sizes.header, borderBottomWidth: 1, borderBottomColor: colors.line },
  navTitle: { fontSize: typography.heading.fontSize, fontWeight: 'bold', color: colors.text },
  divider: { paddingHorizontal: space.gutter, marginBottom: space.md },
  sectionTitle: { fontSize: typography.body.fontSize, fontWeight: 'bold', color: colors.muted },
  commentItem: { flexDirection: 'row', paddingHorizontal: space.gutter, marginBottom: space.gutter },
  avatarSmall: { width: sizes.avatar.feed, height: sizes.avatar.feed, borderRadius: radius.round, backgroundColor: colors.raised, justifyContent: 'center', alignItems: 'center', marginRight: space.md },
  avatarTextSmall: { fontSize: typography.caption.fontSize, fontWeight: 'bold', color: colors.link },
  commentBubble: { paddingTop: space.xs, paddingBottom: space.sm, flex: 1, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  commentUser: { fontWeight: 'bold', fontSize: typography.caption.fontSize, marginBottom: 2, color: colors.text },
  commentTime: { fontSize: typography.caption.fontSize, color: colors.muted },
  commentText: { fontSize: typography.label.fontSize, color: colors.text, lineHeight: typography.label.lineHeight },
  emptyText: { textAlign: 'center', color: colors.muted, marginTop: space.lg },
  inputBar: { flexDirection: 'row', alignItems: 'center', padding: space.md, borderTopWidth: 1, borderTopColor: colors.control, backgroundColor: colors.surface },
  input: { flex: 1, backgroundColor: colors.raised, borderRadius: radius.control, paddingHorizontal: space.gutter, paddingVertical: space.md, marginRight: space.md, maxHeight: 100 },
  replyBanner: {
    marginHorizontal: space.gutter,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.media,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  replyBannerText: { color: colors.text, fontSize: typography.caption.fontSize, fontWeight: '600' },
  commentActionsRow: {  flexDirection: "row", marginTop: space.sm,  alignItems: "center",},
  commentActionBtn: {  paddingVertical: space.xs, marginRight: space.gutter },
  commentActionText: {  fontSize: typography.caption.fontSize,  color: colors.text,  fontWeight: "600",},
});
