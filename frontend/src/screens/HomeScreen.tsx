import { recordView } from '../utils/activity';
import { space, radius, typography, type Palette } from '../design/tokens';
import { Skeleton, Text, TouchableOpacity, SafeAreaView } from '../design/primitives';
import { useTheme, useStyles } from '../design/Theme';
import { usePostActions } from '../hooks/usePostActions';
import React, { useState, useCallback, useRef } from 'react';
import {
  StyleSheet, View, FlatList, Alert, RefreshControl, ActivityIndicator } from 'react-native';
import { useAuth } from '../context/AuthContext';
import PulseStrip from '../components/PulseStrip';
import BrandHeader from '../components/BrandHeader';
import CampusBuzz from '../components/CampusBuzz';
import axios from 'axios';
import PostCard from '../components/PostCard';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { timeAgo } from '../utils/timeAgo';
import { API_URL } from '../config';
import { FeedViewport, useFeedViewport } from '../components/FeedViewport';

export default function HomeScreen() {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const { userData, userToken } = useAuth();
  const navigation = useNavigation<any>();

  const [tab, setTab] = useState<'for_you' | 'following' | 'campus'>('for_you');
  const viewport = useFeedViewport();
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const generation = useRef(0);
  const pendingMore = useRef(false);
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedError, setFeedError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const fetchPosts = useCallback(async () => {
    const request = ++generation.current;
    setFeedError(false);
    try {
      const response = await axios.get(`${API_URL}/posts/feed`, {
        params: { tab, limit: 30 },
        headers: { Authorization: `Bearer ${userToken}` }
      });
      if (request !== generation.current) return;
      setPosts(response.data);
      if (response.data.length) recordView(userToken, 'feed');
      setHasMore(response.data.length === 30);
    } catch (error) {
      if (request === generation.current) setFeedError(true);
    } finally {
      if (request === generation.current) { setLoading(false); setRefreshing(false); }
    }
  }, [tab, userToken]);


  const actions = usePostActions((id, patch) => setPosts(current => current.map(post => post.id === id ? { ...post, ...patch } : post)));
  useFocusEffect(useCallback(() => { fetchPosts(); return () => { generation.current += 1; }; }, [fetchPosts]));

  const onRefresh = () => { setRefreshing(true); fetchPosts(); };

  const loadMore = async () => {
    if (!hasMore || pendingMore.current || !posts.length) return;
    const request = generation.current;
    pendingMore.current = true; setLoadingMore(true);
    try {
      const result = await axios.get(`${API_URL}/posts/feed`, { params: { tab, limit: 30, before_id: tab === 'for_you' ? Math.min(...posts.map(post => post.id)) : posts.at(-1)?.id }, headers: { Authorization: `Bearer ${userToken}` } });
      if (request !== generation.current) return;
      setPosts(previous => [...previous, ...result.data.filter((post: any) => !previous.some(item => item.id === post.id))]);
      setHasMore(result.data.length === 30);
    } catch { Alert.alert('Feed', 'Could not load more posts.'); }
    finally { pendingMore.current = false; setLoadingMore(false); }
  };

  // --- HANDLERS ---


  const handleDelete = async (postId: number) => {
    try {
      setPosts(prev => prev.filter(p => p.id !== postId));
      await axios.delete(`${API_URL}/posts/${postId}`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
    } catch (e) { onRefresh(); }
  };



  const openComposer = () => navigation.navigate('CreatePost');

  return (
    <SafeAreaView style={styles.container}>
      <BrandHeader />
      <CampusBuzz />
      <View style={{ flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line }}>
        {([['for_you', 'For You'], ['following', 'Following'], ['campus', 'Campus']] as const).map(([key, label]) =>
          <TouchableOpacity accessibilityRole="tab" accessibilityState={{ selected: key === tab }} key={key}
            onPress={() => { if (key !== tab) { setLoading(true); setPosts([]); setTab(key); } }}
            style={{ flex: 1, alignItems: 'center', borderBottomWidth: 2, borderColor: key === tab ? colors.accent : 'transparent' }}>
            <Text style={{ fontWeight: key === tab ? '800' : '500' }}>{label}</Text>
          </TouchableOpacity>)}
      </View>

      {loading ? (
        <View accessibilityLabel="Loading feed" style={{ padding: space.gutter }}><Skeleton style={{ height: 64 }} /><Skeleton style={{ height: 120 }} /><Skeleton style={{ height: 64 }} /></View>
      ) : (
        <FeedViewport.Provider value={viewport.subscribe}>
          <View ref={viewport.viewport} collapsable={false} style={styles.viewport} onLayout={viewport.measure}>
            <FlatList onScroll={viewport.measure} onContentSizeChange={viewport.measure} scrollEventThrottle={16} data={posts} keyExtractor={post => String(post.id)} contentContainerStyle={styles.feed}
              initialNumToRender={8} maxToRenderPerBatch={8} windowSize={7}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
              ListHeaderComponent={tab === 'for_you' ? PulseStrip : undefined}
              ListEmptyComponent={<View style={styles.emptyState}>
                <Text style={styles.emptyText}>{feedError ? 'feed unavailable' : tab === 'campus' ? 'No campus posts' : 'quiet here'}</Text>
                <TouchableOpacity style={styles.emptyButton} onPress={feedError ? fetchPosts : openComposer}>
                  <Text style={styles.emptyButtonText}>{feedError ? 'retry' : 'drop a vibe'}</Text>
                </TouchableOpacity>
              </View>}
              renderItem={({ item: post }) => (
                <PostCard
                  postId={post.id} displayName={post.owner?.full_name} photoUrls={post.photo_urls} poll={post.poll} prompt={post.prompt} category={post.category} rolesNeeded={post.roles_needed} campusOnly={post.campus_only}
                  username={post.owner.username}
                  time={timeAgo(post.created_at)}
                  ownerImage={post.owner.profile_image_url}
                  ownerId={post.owner.id}
                  userType={post.owner.user_type}
                  isVerified={!!(post.owner.is_verified_partner || post.owner.student_verified)}
                  content={post.content}
                  originalPost={post.original_post && {
                    ...post.original_post,
                    full_image_url: post.original_post.image_url ? `${API_URL}${post.original_post.image_url}` : null,
                  }}
                  likes={post.likes_count}
                  comments={post.comments_count}
                  shoutouts={post.shoutouts_count}
                  isLiked={post.is_liked}
                  myReaction={post.my_reaction}
                  onReact={reaction => actions.react(post, reaction)}
                  isSaved={post.is_saved}
                  videoUrl={post.video_url ? `${API_URL}${post.video_url}` : undefined}
                  imageUrl={post.image_url ? `${API_URL}${post.image_url}` : undefined}
                  onUserPress={() => navigation.navigate('UserProfile', { userId: post.owner.id })}
                  onDelete={() => void handleDelete(post.id)}
                  onPraise={() => actions.react(post, post.is_liked ? null : 'like')}
                  onComment={() => navigation.navigate('Comments', { postId: post.id, commentsOnly: true })}
                  onSave={() => actions.save(post)}
                />
              )}
              ListFooterComponent={<View style={{ padding: space.lg, paddingBottom: space.lg }}>{loadingMore ? <ActivityIndicator color={colors.accent} /> : hasMore && posts.length > 0 ? <TouchableOpacity onPress={loadMore}><Text style={{ textAlign: 'center', color: colors.link, fontWeight: '700' }}>Load more posts</Text></TouchableOpacity> : null}</View>}
            />
          </View>
        </FeedViewport.Provider>
      )}
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  viewport: { flex: 1 },
  feed: { flexGrow: 1, paddingBottom: space.lg },
  emptyState: { padding: space.xl, gap: space.sm, alignItems: 'center' },
  emptyText: { ...typography.label, color: colors.muted },
  emptyButton: { backgroundColor: colors.accent, paddingHorizontal: space.gutter, borderRadius: radius.round },
  emptyButtonText: { ...typography.label, color: colors.onAccent },
});
