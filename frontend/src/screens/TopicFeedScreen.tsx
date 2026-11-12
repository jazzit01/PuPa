import { usePostReaction } from '../hooks/usePostReaction';
import React, { useCallback, useState } from 'react';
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
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import axios from 'axios';
import { ArrowLeft, Hash, Sparkles } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';
import PostCard from '../components/PostCard';
import { timeAgo } from '../utils/timeAgo';

export default function TopicFeedScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { userToken, userData } = useAuth();
  const topicName = route.params?.topicName || '';

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [topic, setTopic] = useState<{ topic: string; is_following: boolean; posts: any[] }>({
    topic: topicName.startsWith('#') ? topicName : `#${topicName}`,
    is_following: false,
    posts: [],
  });

  const fetchTopic = useCallback(async () => {
    setError('');
    try {
      const response = await axios.get(
        `${API_URL}/posts/topics/${encodeURIComponent(topicName.replace('#', ''))}`,
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
      setTopic(response.data);
    } catch (fetchError) {
      console.log('Topic feed error', fetchError);
      setError('We could not load this topic right now.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [topicName, userToken]);

  const handleReaction = usePostReaction(fetchTopic);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      fetchTopic();
    }, [fetchTopic])
  );

  const syncPosts = (updater: (posts: any[]) => any[]) => {
    setTopic((prev) => ({ ...prev, posts: updater(prev.posts) }));
  };

  const handleTopicToggle = async () => {
    const previousValue = topic.is_following;
    setTopic((prev) => ({ ...prev, is_following: !prev.is_following }));

    try {
      await axios.post(
        `${API_URL}/users/topics/${encodeURIComponent(topic.topic.replace('#', ''))}/follow`,
        {},
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
    } catch (toggleError) {
      setTopic((prev) => ({ ...prev, is_following: previousValue }));
      Alert.alert('Error', `Could not ${previousValue ? 'unfollow' : 'follow'} ${topic.topic}.`);
    }
  };

  const handlePraise = async (postId: number) => {
    const targetPost = topic.posts.find((post) => post.id === postId);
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
    const previousPosts = topic.posts;
    syncPosts((posts) => posts.filter((post) => post.id !== postId));
    try {
      await axios.delete(`${API_URL}/posts/${postId}`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
    } catch {
      setTopic((prev) => ({ ...prev, posts: previousPosts }));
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
            fetchTopic();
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
    if (post.owner?.is_verified_partner) return 'Verified partner spotlight';
    return `Inside ${topic.topic}`;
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
        <Text style={styles.headerTitle}>Topic Feed</Text>
        <View style={{ width: 42 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchTopic(); }} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroCard}>
          <View style={styles.heroBadge}>
            <Hash size={14} color="#008080" />
            <Text style={styles.heroBadgeText}>Topic Discovery</Text>
          </View>
          <Text style={styles.heroTitle}>{topic.topic}</Text>
          <Text style={styles.heroSubtitle}>
            A focused feed for this topic, with posts ranked by freshness, momentum, and your relationship to the creator.
          </Text>

          <View style={styles.heroRow}>
            <View style={styles.heroStatCard}>
              <Sparkles size={15} color="#008080" />
              <Text style={styles.heroStatValue}>{topic.posts.length}</Text>
              <Text style={styles.heroStatLabel}>Posts found</Text>
            </View>

            <TouchableOpacity
              style={[styles.followButton, topic.is_following && styles.followButtonActive]}
              onPress={handleTopicToggle}
            >
              <Text style={[styles.followButtonText, topic.is_following && styles.followButtonTextActive]}>
                {topic.is_following ? 'Following Topic' : 'Follow Topic'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator size="large" color="#008080" />
            <Text style={styles.stateText}>Loading topic posts...</Text>
          </View>
        ) : error ? (
          <View style={styles.stateCard}>
            <Text style={styles.stateTitle}>This topic did not load.</Text>
            <Text style={styles.stateText}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={fetchTopic}>
              <Text style={styles.retryButtonText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : topic.posts.length === 0 ? (
          <View style={styles.stateCard}>
            <Text style={styles.stateTitle}>No posts yet for {topic.topic}</Text>
            <Text style={styles.stateText}>
              Once people start posting with this topic, the feed will show up here automatically.
            </Text>
          </View>
        ) : (
          topic.posts.map(renderPost)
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
  scrollContent: { paddingBottom: 30 },
  heroCard: {
    marginHorizontal: 15,
    marginTop: 16,
    padding: 18,
    borderRadius: 24,
    backgroundColor: '#FCFCFC',
    borderWidth: 1,
    borderColor: '#ECEEEE',
  },
  heroBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDFD',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 12,
  },
  heroBadgeText: { marginLeft: 6, fontSize: 12, fontWeight: '800', color: '#006A64' },
  heroTitle: { fontSize: 28, fontWeight: '900', color: '#1F2929' },
  heroSubtitle: { marginTop: 8, fontSize: 14, lineHeight: 21, color: '#667085' },
  heroRow: { marginTop: 16, flexDirection: 'row', alignItems: 'center' },
  heroStatCard: {
    flex: 1,
    padding: 14,
    borderRadius: 18,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#EEF0F0',
  },
  heroStatValue: { marginTop: 8, fontSize: 22, fontWeight: '900', color: '#1C2424' },
  heroStatLabel: { marginTop: 4, fontSize: 12, color: '#667085' },
  followButton: {
    marginLeft: 12,
    backgroundColor: '#EAF7F6',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  followButtonActive: {
    backgroundColor: '#008080',
  },
  followButtonText: { color: '#006A64', fontSize: 12, fontWeight: '800' },
  followButtonTextActive: { color: '#fff' },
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
});
