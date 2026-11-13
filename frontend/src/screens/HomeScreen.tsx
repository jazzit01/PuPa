import CampusHighlights from '../components/CampusHighlights';
import { usePostReaction } from '../hooks/usePostReaction';
import React, { useState, useCallback, useRef } from 'react';
import { 
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView, 
  FlatList, Platform, Alert, RefreshControl, ActivityIndicator, Share
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { Heart, MessageCircle, PenSquare, Image as ImageIcon, Sparkles } from 'lucide-react-native'; 
import axios from 'axios';
import PostCard from '../components/PostCard';
import TrendingPill from '../components/TrendingPill'; 
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { timeAgo } from '../utils/timeAgo';
import { API_URL } from '../config';
import { useUnread } from '../context/UnreadContext';

export default function HomeScreen() {
  const { userData, userToken } = useAuth();
  const navigation = useNavigation<any>();
  
  // Get Badge Counts
  const { unreadChat, unreadNotif } = useUnread();

  const [mode, setMode] = useState<'for_you' | 'following'>('for_you');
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
      const response = await axios.get(`${API_URL}/posts/feed?mode=${mode}&limit=30`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      if (request !== generation.current) return;
      setPosts(response.data);
      setHasMore(response.data.length === 30);
    } catch (error) {
      if (request === generation.current) setFeedError(true);
    } finally {
      if (request === generation.current) { setLoading(false); setRefreshing(false); }
    }
  }, [userToken, mode]);

  const handleReaction = usePostReaction(updated => setPosts(current => current.map(post => post.id === updated.id ? updated : post)));

  useFocusEffect(useCallback(() => { fetchPosts(); return () => { generation.current += 1; }; }, [fetchPosts]));

  const onRefresh = () => { setRefreshing(true); fetchPosts(); };

  const loadMore = async () => {
    if (!hasMore || pendingMore.current || !posts.length) return;
    const request = generation.current;
    pendingMore.current = true; setLoadingMore(true);
    try {
      const result = await axios.get(`${API_URL}/posts/feed?mode=${mode}&limit=30&before_id=${Math.min(...posts.map(post => post.id))}`, { headers: { Authorization: `Bearer ${userToken}` } });
      if (request !== generation.current) return;
      setPosts(previous => [...previous, ...result.data.filter((post: any) => !previous.some(item => item.id === post.id))]);
      setHasMore(result.data.length === 30);
    } catch { Alert.alert('Feed', 'Could not load more posts.'); }
    finally { pendingMore.current = false; setLoadingMore(false); }
  };

  // --- HANDLERS ---
  const handlePraise = async (postId: number) => {
    const targetPost = posts.find(p => p.id === postId);
    if (!targetPost) return;

    const wasLiked = !!targetPost.is_liked;
    const previousLikesCount = targetPost.likes_count;

    try {
      setPosts(currentPosts => 
        currentPosts.map(p => 
          p.id === postId ? { ...p, is_liked: !wasLiked, likes_count: wasLiked ? previousLikesCount - 1 : previousLikesCount + 1 } : p
        )
      );
      await axios.post(`${API_URL}/posts/${postId}/praise`, {}, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
    } catch (e) {
      setPosts(currentPosts =>
        currentPosts.map(p =>
          p.id === postId ? { ...p, is_liked: wasLiked, likes_count: previousLikesCount } : p
        )
      );
      Alert.alert("Error", "Could not update praise.");
    }
  };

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

  const handleSave = async (postId: number) => {
    // Optimistic Update
    setPosts(current => current.map(p => 
      p.id === postId ? { ...p, is_saved: !p.is_saved } : p
    ));

    try {
      await axios.post(`${API_URL}/posts/${postId}/save`, {}, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
    } catch (e) {
      // Revert on failure
      setPosts(current => current.map(p => 
        p.id === postId ? { ...p, is_saved: !p.is_saved } : p
      ));
      Alert.alert("Error", "Could not save post.");
    }
  };

  const handleOptions = (post: any) => {
    const isOwner = String(userData?.user_id) === String(post.owner.id);
    if (isOwner) {
      Alert.alert("Options", "", [
        { text: "Delete", style: "destructive", onPress: () => handleDelete(post.id) },
        { text: "Save", onPress: () => handleSave(post.id) },
        { text: "Cancel", style: "cancel" }
      ]);
    } else {
      Alert.alert("Options", "", [
        { text: "Report", onPress: () => navigation.navigate('Safety' as never, { target: { type: 'post', id: post.id, label: `post #${post.id}` } } as never) },
        { text: "Save", onPress: () => handleSave(post.id) },
        { text: "Cancel", style: "cancel" }
      ]);
    }
  };

  const handleShare = async (content: string) => {
    try { await Share.share({ message: `Check this out: ${content}` }); } catch (e) {}
  };

  const handleInboxPress = () => {
    // @ts-ignore
    navigation.navigate('Inbox');
  };

  const handleNotificationPress = () => {
    // @ts-ignore
    navigation.navigate('Notifications');
  };

  const openComposer = () => {
    // @ts-ignore
    navigation.navigate('Create');
  };

  const imageCount = posts.filter((post) => !!post.image_url).length;
  const textCount = posts.filter((post) => post.content && !post.image_url).length;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.brandText}>WSON</Text>
        <TrendingPill compact={true} />

        <View style={styles.headerIcons}>
          {/* ACTIVITY ICON (DOT BADGE) */}
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Activity notifications" style={styles.iconBtn} onPress={handleNotificationPress}>
            <View>
              <Heart size={26} color="#333" strokeWidth={2} />
              {unreadNotif > 0 && <View style={styles.dotBadge} />}
            </View>
          </TouchableOpacity>
          
          {/* CHAT ICON (NUMBER BADGE) */}
          <TouchableOpacity style={styles.iconBtn} onPress={handleInboxPress}>
            <View>
              <MessageCircle size={26} color="#333" strokeWidth={2} />
              {unreadChat > 0 && (
                <View style={styles.numberBadge}>
                  <Text style={styles.badgeText}>
                    {unreadChat > 99 ? '99+' : unreadChat}
                  </Text>
                </View>
              )}
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color="#008080" /></View>
      ) : (
        <FlatList data={posts} keyExtractor={post => String(post.id)} contentContainerStyle={styles.feed}
          initialNumToRender={8} maxToRenderPerBatch={8} windowSize={7}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListHeaderComponent={<>
          <TouchableOpacity style={styles.composeCard} onPress={openComposer} activeOpacity={0.9}>
            <View style={styles.composeIconWrap}>
              <PenSquare size={18} color="#008080" />
            </View>
            <View style={styles.composeCopy}>
              <Text style={styles.composeTitle}>Start a post</Text>
              <Text style={styles.composeSubtitle}>Ask a question or share something useful.</Text>
            </View>
            <View style={styles.composeCta}>
              <Text style={styles.composeCtaText}>Create</Text>
            </View>
          </TouchableOpacity>

          <CampusHighlights />
          {feedError && <TouchableOpacity onPress={fetchPosts}><Text style={styles.emptyText}>Could not load your feed. Tap to retry.</Text></TouchableOpacity>}
          <View style={styles.feedIntro}>
            <View style={{ flexDirection: 'row', gap: 24 }}>
              {(['for_you', 'following'] as const).map(feed => <TouchableOpacity key={feed} accessibilityRole="tab" accessibilityState={{ selected: mode === feed }} onPress={() => { if (mode !== feed) { generation.current += 1; setLoading(true); setMode(feed); } }}>
                <Text style={[styles.feedTitle, { color: mode === feed ? '#008080' : '#94A3A4' }]}>{feed === 'for_you' ? 'For You' : 'Following'}</Text>
              </TouchableOpacity>)}
            </View>
            <Text style={styles.feedSubtitle}>Ranked by follows, freshness, post momentum, and topics you follow.</Text>
          </View>

          {posts.length === 0 && !feedError && (
            <View style={styles.emptyState}>
              <Sparkles size={28} color="#A7B4B3" />
              <Text style={styles.emptyTitle}>Your first conversations start here.</Text>
              <Text style={styles.emptyText}>Find students in Explore, browse campus opportunities above, or introduce yourself with a short post.</Text>
              <TouchableOpacity style={styles.emptyButton} onPress={openComposer}>
                <Text style={styles.emptyButtonText}>Create First Post</Text>
              </TouchableOpacity>
            </View>
          )}

          </>}
          renderItem={({ item: post }) => {
            let formattedOriginal = null;
            if (post.original_post) {
                formattedOriginal = {
                    ...post.original_post,
                    full_image_url: post.original_post.image_url ? `${API_URL}${post.original_post.image_url}` : null
                };
            }
            return (
              <PostCard 
                key={post.id}
                id={post.id}
                username={post.owner.username}
                fullName={post.owner.full_name}
                time={timeAgo(post.created_at)}
                ownerImage={post.owner.profile_image_url}
                userType={post.owner.user_type}
                collegeName={post.owner.college_name}
                isVerified={!!post.owner.is_verified_partner}
                highlightReason={
                  post.matched_topics?.length
                    ? `Because you follow ${post.matched_topics[0]}`
                    : post.owner_is_followed
                    ? 'From someone you follow'
                    : post.same_college && post.owner.college_name
                    ? `${post.owner.college_name} circle`
                    : post.engagement_score >= 8
                    ? 'Trending right now'
                    : post.owner.is_verified_partner
                    ? 'Verified partner spotlight'
                    : post.owner.user_type === 'partner'
                      ? 'Business update'
                      : post.owner.college_name
                        ? `${post.owner.college_name} pulse`
                        : null
                }
                content={post.content}
                originalPost={formattedOriginal}
                likes={post.likes_count}
                comments={post.comments_count}
                shoutouts={post.shoutouts_count}
                isLiked={post.is_liked}
        myReaction={post.my_reaction} reactionCounts={post.reaction_counts} onReact={reaction => handleReaction(post.id, reaction)}
                isSaved={post.is_saved}
                videoUrl={post.video_url ? `${API_URL}${post.video_url}` : undefined}
        hasImage={!!post.image_url}
                imageUrl={post.image_url ? `${API_URL}${post.image_url}` : undefined}
                hasLocation={!!post.location_lat} 
                locationName={post.location_name}
                onUserPress={() => { 
                    // @ts-ignore
                    navigation.navigate('UserProfile', { userId: post.owner.id }) 
                }}
                onOptions={() => handleOptions(post)}
                onPraise={() => handlePraise(post.id)}
                // @ts-ignore
                onComment={() => navigation.navigate('PostDetails', { postId: post.id })}
                onShoutout={() => handleShoutout(post.id)}
                onShare={() => handleShare(post.content || "Check this out!")}
                onSave={() => handleSave(post.id)}
              />
            );
          }}
          ListFooterComponent={<View style={{ padding: 24, paddingBottom: 100 }}>{loadingMore ? <ActivityIndicator color="#008080" /> : hasMore && posts.length > 0 ? <TouchableOpacity onPress={loadMore}><Text style={{ textAlign: 'center', color: '#008080', fontWeight: '700' }}>Load more posts</Text></TouchableOpacity> : null}</View>}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  header: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    paddingHorizontal: 20, 
    paddingBottom: 15, 
    borderBottomWidth: 1, 
    borderBottomColor: '#f0f0f0' 
  },
  brandText: { fontSize: 24, fontWeight: '900', color: '#008080', letterSpacing: -1 },
  headerIcons: { flexDirection: 'row' },
  iconBtn: { marginLeft: 15 },
  feed: { flexGrow: 1, backgroundColor: '#f8f8f8', paddingBottom: 24 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  heroBlock: { marginHorizontal: 14, marginTop: 14, padding: 18, borderRadius: 22, backgroundColor: '#FCFCFC', borderWidth: 1, borderColor: '#ECEEEE' },
  heroCopy: { marginBottom: 16 },
  heroBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', backgroundColor: '#F0FDFD', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 12 },
  heroBadgeText: { marginLeft: 6, fontSize: 12, fontWeight: '700', color: '#006863' },
  heroTitle: { fontSize: 24, lineHeight: 30, fontWeight: '900', color: '#1D2424' },
  heroSubtitle: { marginTop: 8, fontSize: 14, lineHeight: 21, color: '#667085' },
  heroStats: { flexDirection: 'row', gap: 10 },
  heroStatCard: { flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#EEF1F1', borderRadius: 18, padding: 14 },
  heroStatValue: { marginTop: 10, fontSize: 22, fontWeight: '900', color: '#182020' },
  heroStatLabel: { marginTop: 4, fontSize: 12, color: '#667085' },
  composeCard: { marginHorizontal: 14, marginTop: 14, marginBottom: 8, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: '#EDEEEE', padding: 16, flexDirection: 'row', alignItems: 'center' },
  composeIconWrap: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#EAF7F6', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  composeCopy: { flex: 1 },
  composeTitle: { fontSize: 16, fontWeight: '800', color: '#202828' },
  composeSubtitle: { marginTop: 3, fontSize: 13, color: '#667085' },
  composeCta: { backgroundColor: '#008080', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  composeCtaText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  feedIntro: { marginHorizontal: 18, marginTop: 14, marginBottom: 8 },
  feedTitle: { fontSize: 18, fontWeight: '900', color: '#202828' },
  feedSubtitle: { marginTop: 4, fontSize: 13, color: '#667085' },
  emptyState: { marginHorizontal: 14, marginTop: 10, padding: 22, alignItems: 'center', borderRadius: 20, backgroundColor: '#FCFCFC', borderWidth: 1, borderColor: '#ECEEEE' },
  emptyTitle: { marginTop: 12, fontSize: 18, fontWeight: '800', color: '#222', textAlign: 'center' },
  emptyText: { marginTop: 8, fontSize: 13, lineHeight: 20, color: '#667085', textAlign: 'center' },
  emptyButton: { marginTop: 16, backgroundColor: '#008080', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 },
  emptyButtonText: { color: '#fff', fontWeight: '700' },

  // [PuPa FIX] NEW BADGE STYLES
  dotBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FF3B30',
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  numberBadge: {
    position: 'absolute',
    top: -5,
    right: -6,
    backgroundColor: '#FF3B30',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' }
});
