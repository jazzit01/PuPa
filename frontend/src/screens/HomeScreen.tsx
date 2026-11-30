import { recordView } from '../utils/activity';
import { space, radius, typography, type Palette } from '../design/tokens';
import { Skeleton, Text, TouchableOpacity, SafeAreaView } from '../design/primitives';
import { useTheme, useStyles } from '../design/Theme';
import { usePostActions } from '../hooks/usePostActions';
import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  StyleSheet, View, FlatList, Animated, Alert, RefreshControl, ActivityIndicator, Share } from 'react-native';
import { useAuth } from '../context/AuthContext';
import BrandHeader from '../components/BrandHeader';
import { useReducedMotion } from '../hooks/useReducedMotion';
import axios from 'axios';
import PostCard from '../components/PostCard';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { timeAgo } from '../utils/timeAgo';
import { API_URL } from '../config';
import { useFeedLocation } from '../hooks/useFeedLocation';
import { FeedViewport, useFeedViewport } from '../components/FeedViewport';

const tabs = ['For You', 'Campus', 'Nearby'] as const;
type Feed = typeof tabs[number];

export default function HomeScreen() {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const { userData, userToken } = useAuth();
  const navigation = useNavigation<any>();

  const location = useFeedLocation();
  const viewport = useFeedViewport();

  const [mode, setMode] = useState<Feed>('For You');
  const [tabsWidth, setTabsWidth] = useState(0);
  const reducedMotion = useReducedMotion();
  const indicator = useRef(new Animated.Value(0)).current;
  const latitude = location.coordinates?.latitude;
  const longitude = location.coordinates?.longitude;
  const { campusId } = location;
  const missing = mode === 'Campus' ? !campusId : mode === 'Nearby' && latitude === undefined;
  const feedParams = useCallback(() => ({
    mode: 'for_you', limit: 30,
    ...(mode === 'Campus' ? { campus_id: campusId } : {}),
    ...(mode === 'Nearby' ? { latitude, longitude, radius_km: 5 } : {}),
  }), [mode, campusId, latitude, longitude]);
  useEffect(() => {
    const offset = tabs.indexOf(mode) * tabsWidth / tabs.length;
    if (reducedMotion) { indicator.setValue(offset); return; }
    const animation = Animated.spring(indicator, { toValue: offset, useNativeDriver: true, overshootClamping: true });
    animation.start();
    return () => animation.stop();
  }, [indicator, mode, reducedMotion, tabsWidth]);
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
    if (missing) {
      setPosts([]); setLoading(false); setRefreshing(false); setHasMore(false);
      return;
    }
    try {
      const response = await axios.get(`${API_URL}/posts/feed`, {
        params: feedParams(),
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
  }, [userToken, feedParams, missing]);


  const actions = usePostActions((id, patch) => setPosts(current => current.map(post => post.id === id ? { ...post, ...patch } : post)));
  useFocusEffect(useCallback(() => { fetchPosts(); return () => { generation.current += 1; }; }, [fetchPosts]));

  const onRefresh = () => { setRefreshing(true); fetchPosts(); };

  const loadMore = async () => {
    if (missing || !hasMore || pendingMore.current || !posts.length) return;
    const request = generation.current;
    pendingMore.current = true; setLoadingMore(true);
    try {
      const result = await axios.get(`${API_URL}/posts/feed`, { params: { ...feedParams(), before_id: Math.min(...posts.map(post => post.id)) }, headers: { Authorization: `Bearer ${userToken}` } });
      if (request !== generation.current) return;
      setPosts(previous => [...previous, ...result.data.filter((post: any) => !previous.some(item => item.id === post.id))]);
      setHasMore(result.data.length === 30);
    } catch { Alert.alert('Feed', 'Could not load more posts.'); }
    finally { pendingMore.current = false; setLoadingMore(false); }
  };

  // --- HANDLERS ---
  const handleShoutout = async (postId: number) => {
    Alert.alert("Shoutout", "Repost this?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Yes", onPress: async () => {
          try {
            await axios.post(`${API_URL}/posts/${postId}/shoutout`, {}, {
              headers: { Authorization: `Bearer ${userToken}` }
            });
            onRefresh();
          } catch (e) { Alert.alert("Error", "Failed"); }
        }
      }
    ]);
  };

  const handleDelete = async (postId: number) => {
    try {
      setPosts(prev => prev.filter(p => p.id !== postId));
      await axios.delete(`${API_URL}/posts/${postId}`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
    } catch (e) { onRefresh(); }
  };

  const handleOptions = (post: any) => {
    const isOwner = String(userData?.user_id) === String(post.owner.id);
    if (isOwner) {
      Alert.alert("Options", "", [
        { text: "Delete", style: "destructive", onPress: () => handleDelete(post.id) },
        { text: "Save", onPress: () => actions.save(post) },
        { text: "Cancel", style: "cancel" }
      ]);
    } else {
      Alert.alert("Options", "", [
        { text: "Report", onPress: () => navigation.navigate('Safety', { target: { type: 'post', id: post.id, label: `post #${post.id}` } }) },
        { text: "Save", onPress: () => actions.save(post) },
        { text: "Cancel", style: "cancel" }
      ]);
    }
  };

  const handleShare = async (content: string) => {
    try { await Share.share({ message: `Check this out: ${content}` }); } catch (e) {}
  };

  const openComposer = () => navigation.navigate('CreatePost');

  const distance = (post: any) => {
    const origin = location.coordinates;
    const lat = post.latitude ?? post.location_lat;
    const lng = post.longitude ?? post.location_long;
    if (!origin || !Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
    const rad = Math.PI / 180;
    const haversine = Math.sin((lat - origin.latitude) * rad / 2) ** 2
      + Math.cos(origin.latitude * rad) * Math.cos(lat * rad) * Math.sin((lng - origin.longitude) * rad / 2) ** 2;
    const km = 12742 * Math.asin(Math.sqrt(Math.min(1, haversine)));
    return km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)} km`;
  };

  return (
    <SafeAreaView style={styles.container}>
      <BrandHeader location={location} />
      <View accessibilityRole="tablist" style={styles.feedIntro} onLayout={event => setTabsWidth(event.nativeEvent.layout.width)}>
        {tabs.map(feed => <TouchableOpacity key={feed} accessibilityRole="tab"
          accessibilityState={{ selected: mode === feed }} style={styles.feedTab}
          onPress={() => { if (mode !== feed) { generation.current += 1; setLoading(true); setMode(feed); } }}>
          <Text style={[styles.feedTitle, { color: mode === feed ? colors.text : colors.muted }]}>{feed}</Text>
        </TouchableOpacity>)}
        <Animated.View pointerEvents="none" style={[styles.indicator, { width: tabsWidth / tabs.length, transform: [{ translateX: indicator }] }]}>
          <View style={styles.indicatorLine} />
        </Animated.View>
      </View>

      {loading ? (
        <View accessibilityLabel="Loading feed" style={{ padding: space.gutter }}><Skeleton style={{ height: 64 }} /><Skeleton style={{ height: 120 }} /><Skeleton style={{ height: 64 }} /></View>
      ) : (
        <FeedViewport.Provider value={viewport.subscribe}>
          <View ref={viewport.viewport} collapsable={false} style={styles.viewport} onLayout={viewport.measure}>
            <FlatList onScroll={viewport.measure} onContentSizeChange={viewport.measure} scrollEventThrottle={16} data={posts} keyExtractor={post => String(post.id)} contentContainerStyle={styles.feed}
              initialNumToRender={8} maxToRenderPerBatch={8} windowSize={7}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
              ListEmptyComponent={<View style={styles.emptyState}>
                <Text style={styles.emptyText}>{feedError ? 'feed unavailable' : missing ? mode === 'Nearby' ? 'location off' : 'campus unset' : 'quiet here'}</Text>
                <TouchableOpacity style={styles.emptyButton} onPress={feedError ? fetchPosts : missing
                  ? mode === 'Nearby' ? () => void location.locate(true) : () => navigation.navigate('StudentVerification')
                  : openComposer}>
                  <Text style={styles.emptyButtonText}>{feedError ? 'retry' : missing ? mode === 'Nearby' ? 'use location' : 'verify campus' : 'drop a vibe'}</Text>
                </TouchableOpacity>
              </View>}
              renderItem={({ item: post }) => (
                <PostCard
                  postId={post.id} category={post.category} rolesNeeded={post.roles_needed} campusOnly={post.campus_only}
                  username={post.owner.username}
                  time={timeAgo(post.created_at)}
                  ownerImage={post.owner.profile_image_url}
                  ownerId={post.owner.id}
                  userType={post.owner.user_type}
                  collegeName={post.owner.college_name}
                  isVerified={!!post.owner.is_verified_partner}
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
                  locationName={post.location_name}
                  distance={distance(post)}
                  onUserPress={() => navigation.navigate('UserProfile', { userId: post.owner.id })}
                  onOptions={() => handleOptions(post)}
                  onPraise={() => actions.react(post, post.is_liked ? null : 'like')}
                  onComment={() => navigation.navigate('Comments', { postId: post.id, commentsOnly: true })}
                  onShoutout={() => handleShoutout(post.id)}
                  onShare={() => handleShare(post.content || 'WSON post')}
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
  feedIntro: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  feedTab: { flex: 1, alignItems: 'center' },
  feedTitle: { ...typography.label, fontWeight: '700' },
  indicator: { position: 'absolute', bottom: 0, alignItems: 'center' },
  indicatorLine: { width: '65%', height: 3, borderRadius: 2, backgroundColor: colors.accent },
  emptyState: { padding: space.xl, gap: space.sm, alignItems: 'center' },
  emptyText: { ...typography.label, color: colors.muted },
  emptyButton: { backgroundColor: colors.accent, paddingHorizontal: space.gutter, borderRadius: radius.round },
  emptyButtonText: { ...typography.label, color: colors.onAccent },
});
