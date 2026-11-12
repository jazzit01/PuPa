import { usePostReaction } from '../hooks/usePostReaction';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import axios from 'axios';
import { ArrowLeft, Flame, MapPin, Sparkles, TrendingUp } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';
import PostCard from '../components/PostCard';
import { timeAgo } from '../utils/timeAgo';

function getAreaMood(activityScore: number) {
  if (activityScore >= 30) return 'Boiling';
  if (activityScore >= 18) return 'Loud';
  if (activityScore >= 10) return 'Rising';
  return 'Warm';
}

export default function HotspotAreaScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { userToken, userData } = useAuth();
  const locationName = route.params?.locationName || '';

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [area, setArea] = useState<{ location_name: string; post_count: number; activity_score: number; posts: any[] }>({
    location_name: locationName,
    post_count: 0,
    activity_score: 0,
    posts: [],
  });

  const fetchArea = useCallback(async () => {
    setError('');
    try {
      const response = await axios.get(
        `${API_URL}/posts/hotspots/${encodeURIComponent(locationName)}`,
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
      setArea(response.data);
    } catch (fetchError) {
      console.log('Hotspot area error', fetchError);
      setError('We could not load this hotspot right now.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [locationName, userToken]);

  const handleReaction = usePostReaction(fetchArea);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      fetchArea();
    }, [fetchArea])
  );

  const syncPosts = (updater: (posts: any[]) => any[]) => {
    setArea((prev) => ({ ...prev, posts: updater(prev.posts) }));
  };

  const topCreator = useMemo(() => {
    const counts = new Map<string, { username: string; count: number }>();
    area.posts.forEach((post) => {
      const username = post.owner?.username;
      if (!username) return;
      const existing = counts.get(username);
      counts.set(username, { username, count: (existing?.count || 0) + 1 });
    });
    return [...counts.values()].sort((a, b) => b.count - a.count)[0] || null;
  }, [area.posts]);

  const handlePraise = async (postId: number) => {
    const targetPost = area.posts.find((post) => post.id === postId);
    if (!targetPost) return;

    const wasLiked = !!targetPost.is_liked;
    const previousLikes = targetPost.likes_count;

    syncPosts((posts) =>
      posts.map((post) =>
        post.id === postId
          ? { ...post, is_liked: !wasLiked, likes_count: wasLiked ? previousLikes - 1 : previousLikes + 1 }
          : post
      )
    );

    try {
      await axios.post(
        `${API_URL}/posts/${postId}/praise`,
        {},
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
    } catch {
      syncPosts((posts) =>
        posts.map((post) =>
          post.id === postId ? { ...post, is_liked: wasLiked, likes_count: previousLikes } : post
        )
      );
      Alert.alert('Error', 'Could not update praise.');
    }
  };

  const handleSave = async (postId: number) => {
    syncPosts((posts) => posts.map((post) => (post.id === postId ? { ...post, is_saved: !post.is_saved } : post)));
    try {
      await axios.post(
        `${API_URL}/posts/${postId}/save`,
        {},
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
    } catch {
      syncPosts((posts) => posts.map((post) => (post.id === postId ? { ...post, is_saved: !post.is_saved } : post)));
      Alert.alert('Error', 'Could not save post.');
    }
  };

  const handleDelete = async (postId: number) => {
    const previousPosts = area.posts;
    syncPosts((posts) => posts.filter((post) => post.id !== postId));
    try {
      await axios.delete(`${API_URL}/posts/${postId}`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
    } catch {
      setArea((prev) => ({ ...prev, posts: previousPosts }));
    }
  };

  const handleShoutout = async (postId: number) => {
    Alert.alert('Shoutout', 'Repost this?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Yes',
        onPress: async () => {
          try {
            await axios.post(
              `${API_URL}/posts/${postId}/shoutout`,
              {},
              { headers: { Authorization: `Bearer ${userToken}` } }
            );
            fetchArea();
          } catch {
            Alert.alert('Error', 'Could not repost this.');
          }
        },
      },
    ]);
  };

  const handleOptions = (post: any) => {
    const isOwner = String(userData?.user_id) === String(post.owner?.id);
    if (isOwner) {
      Alert.alert('Options', '', [
        { text: 'Delete', style: 'destructive', onPress: () => handleDelete(post.id) },
        { text: 'Save', onPress: () => handleSave(post.id) },
        { text: 'Cancel', style: 'cancel' },
      ]);
      return;
    }

    Alert.alert('Options', '', [
      { text: 'Save', onPress: () => handleSave(post.id) },
      { text: 'Report', onPress: () => navigation.navigate('Safety' as never, { target: { type: 'post', id: post.id, label: `post #${post.id}` } } as never) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleShare = async (content: string) => {
    try {
      await Share.share({ message: `Check this out: ${content}` });
    } catch {}
  };

  const buildHighlightReason = (post: any) => {
    if (post.matched_topics?.length) return `Because you follow ${post.matched_topics[0]}`;
    if (post.owner_is_followed) return 'From someone you follow';
    if (post.same_college && post.owner?.college_name) return `${post.owner.college_name} circle`;
    return `Trending in ${area.location_name}`;
  };

  const renderPost = (post: any) => {
    const formattedOriginal = post.original_post
      ? {
          ...post.original_post,
          full_image_url: post.original_post.image_url ? `${API_URL}${post.original_post.image_url}` : null,
        }
      : null;

    return (
      <PostCard
        key={post.id}
        id={post.id}
        username={post.owner.username}
        fullName={post.owner.full_name}
        ownerImage={post.owner.profile_image_url}
        userType={post.owner.user_type}
        collegeName={post.owner.college_name}
        isVerified={!!post.owner.is_verified_partner}
        highlightReason={buildHighlightReason(post)}
        time={timeAgo(post.created_at)}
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
          navigation.navigate('UserProfile', { userId: post.owner.id });
        }}
        onOptions={() => handleOptions(post)}
        onPraise={() => handlePraise(post.id)}
        onComment={() => {
          // @ts-ignore
          navigation.navigate('PostDetails', { post });
        }}
        onShoutout={() => handleShoutout(post.id)}
        onShare={() => handleShare(post.content || 'Check this out!')}
        onSave={() => handleSave(post.id)}
      />
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color="#203030" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Area Feed</Text>
        <TouchableOpacity style={styles.refreshBadge} onPress={fetchArea}>
          <Text style={styles.refreshBadgeText}>Refresh</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchArea(); }} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroBadge}>
              <Flame size={14} color="#008080" />
              <Text style={styles.heroBadgeText}>Live Area</Text>
            </View>
            <View style={styles.moodPill}>
              <Sparkles size={12} color="#008080" />
              <Text style={styles.moodPillText}>{getAreaMood(area.activity_score)}</Text>
            </View>
          </View>

          <Text style={styles.heroTitle}>{area.location_name}</Text>
          <Text style={styles.heroSubtitle}>Every live post from this zone, stacked by energy and relevance.</Text>

          <View style={styles.heroStats}>
            <View style={styles.heroStatCard}>
              <MapPin size={15} color="#008080" />
              <Text style={styles.heroStatValue}>{area.post_count}</Text>
              <Text style={styles.heroStatLabel}>Posts</Text>
            </View>
            <View style={styles.heroStatCard}>
              <TrendingUp size={15} color="#008080" />
              <Text style={styles.heroStatValue}>{area.activity_score}</Text>
              <Text style={styles.heroStatLabel}>Momentum</Text>
            </View>
            <View style={styles.heroStatCard}>
              <Flame size={15} color="#008080" />
              <Text style={styles.heroStatValue}>{topCreator ? `@${topCreator.username}` : '--'}</Text>
              <Text style={styles.heroStatLabel}>Top voice</Text>
            </View>
          </View>
        </View>

        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator size="large" color="#008080" />
            <Text style={styles.stateText}>Loading area feed...</Text>
          </View>
        ) : error ? (
          <View style={styles.stateCard}>
            <Text style={styles.stateTitle}>This area did not load.</Text>
            <Text style={styles.stateText}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={fetchArea}>
              <Text style={styles.retryButtonText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : area.posts.length === 0 ? (
          <View style={styles.stateCard}>
            <Text style={styles.stateTitle}>No live posts yet in {area.location_name}</Text>
            <Text style={styles.stateText}>Once people start posting from here, this feed will light up.</Text>
          </View>
        ) : (
          <>
            <View style={styles.feedIntro}>
              <Text style={styles.feedTitle}>Live stack</Text>
              <Text style={styles.feedSubtitle}>What this area is saying right now.</Text>
            </View>
            {area.posts.map(renderPost)}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F6F7F7',
  },
  headerTitle: { fontSize: 17, fontWeight: '900', color: '#202828' },
  refreshBadge: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#F0FDFD',
  },
  refreshBadgeText: {
    color: '#006A64',
    fontSize: 12,
    fontWeight: '800',
  },
  scrollContent: { paddingBottom: 30 },
  heroCard: {
    marginHorizontal: 15,
    marginTop: 16,
    padding: 18,
    borderRadius: 26,
    backgroundColor: '#FCFCFC',
    borderWidth: 1,
    borderColor: '#ECEEEE',
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDFD',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  heroBadgeText: { marginLeft: 6, fontSize: 12, fontWeight: '800', color: '#006A64' },
  moodPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7FAFA',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  moodPillText: {
    marginLeft: 6,
    fontSize: 11,
    fontWeight: '800',
    color: '#425759',
  },
  heroTitle: { marginTop: 14, fontSize: 28, fontWeight: '900', color: '#1F2929' },
  heroSubtitle: { marginTop: 8, fontSize: 14, lineHeight: 21, color: '#667085' },
  heroStats: { flexDirection: 'row', gap: 10, marginTop: 16 },
  heroStatCard: {
    flex: 1,
    padding: 14,
    borderRadius: 18,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#EEF0F0',
  },
  heroStatValue: {
    marginTop: 8,
    fontSize: 18,
    fontWeight: '900',
    color: '#1C2424',
  },
  heroStatLabel: {
    marginTop: 4,
    fontSize: 12,
    color: '#667085',
  },
  stateCard: {
    marginHorizontal: 15,
    marginTop: 16,
    padding: 24,
    borderRadius: 22,
    backgroundColor: '#FCFCFC',
    borderWidth: 1,
    borderColor: '#ECEEEE',
    alignItems: 'center',
  },
  stateTitle: { fontSize: 18, fontWeight: '900', color: '#202828', textAlign: 'center' },
  stateText: { marginTop: 8, fontSize: 13, lineHeight: 20, color: '#667085', textAlign: 'center' },
  retryButton: {
    marginTop: 14,
    backgroundColor: '#008080',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  retryButtonText: { color: '#fff', fontWeight: '800' },
  feedIntro: {
    marginHorizontal: 18,
    marginTop: 16,
    marginBottom: 8,
  },
  feedTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#202828',
  },
  feedSubtitle: {
    marginTop: 4,
    fontSize: 13,
    color: '#667085',
  },
});
