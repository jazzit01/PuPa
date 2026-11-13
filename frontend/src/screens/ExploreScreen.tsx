import { usePostReaction } from '../hooks/usePostReaction';
import Image from '../components/MediaImage';
import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  FlatList,
  SafeAreaView,
  Platform,
  ActivityIndicator,
  ScrollView,
  RefreshControl,
  Alert,
  Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  Search,
  Sparkles,
  Users,
  Hash,
  Building2,
  GraduationCap,
  BadgeCheck,
  Flame,
  Clock3,
} from 'lucide-react-native';
import axios from 'axios';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';
import PostCard from '../components/PostCard';
import { timeAgo } from '../utils/timeAgo';

type DiscoveryOverview = {
  suggested_users: any[];
  trending_topics: any[];
  recommended_businesses: any[];
  topic_catalog: any[];
};

type DiscoverySearch = {
  people: any[];
  topics: any[];
  colleges: any[];
  businesses: any[];
  places?: any[];
  opportunities?: any[];
  campus_colleges?: any[];
};

export default function ExploreScreen() {
  const { userToken, userData } = useAuth();
  const navigation = useNavigation<any>();

  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searching, setSearching] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [overview, setOverview] = useState<DiscoveryOverview>({
    suggested_users: [],
    trending_topics: [],
    recommended_businesses: [],
    topic_catalog: [],
  });
  const [searchResults, setSearchResults] = useState<DiscoverySearch>({
    people: [],
    topics: [],
    colleges: [],
    businesses: [],
  });
  const [trendingPosts, setTrendingPosts] = useState<any[]>([]);
  const [latestPosts, setLatestPosts] = useState<any[]>([]);

  const fetchExplore = useCallback(async () => {
    setLoadError('');
    try {
      const [overviewRes, postsRes] = await Promise.all([
        axios.get(`${API_URL}/users/discovery/overview`, {
          headers: { Authorization: `Bearer ${userToken}` },
        }),
        axios.get(`${API_URL}/posts/explore/discovery`, {
          headers: { Authorization: `Bearer ${userToken}` },
        }),
      ]);

      setOverview(overviewRes.data);
      setTrendingPosts(postsRes.data.trending_posts || []);
      setLatestPosts(postsRes.data.latest_posts || []);
    } catch (error) {
      console.log('Explore discovery error');
      setLoadError('We could not load discovery right now.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userToken]);

  const handleReaction = usePostReaction(fetchExplore);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      fetchExplore();
    }, [fetchExplore])
  );

  const handleSearch = async (text: string) => {
    setQuery(text);
    const trimmed = text.trim();

    if (trimmed.length < 2) {
      setSearchResults({ people: [], topics: [], colleges: [], businesses: [] });
      setSearching(false);
      return;
    }

    setSearching(true);
    try {
      const response = await axios.get(`${API_URL}/users/discovery/search/${encodeURIComponent(trimmed)}`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      setSearchResults(response.data || { people: [], topics: [], colleges: [], businesses: [] });
    } catch (error) {
      console.log('Explore search error');
    } finally {
      setSearching(false);
    }
  };

  const isSearchMode = query.trim().length >= 2;
  const showSearchExperience = isSearchMode || searchFocused;
  const hasSearchResults =
    searchResults.people.length > 0 ||
    searchResults.topics.length > 0 ||
    searchResults.colleges.length > 0 ||
    searchResults.businesses.length > 0 || !!searchResults.places?.length || !!searchResults.opportunities?.length || !!searchResults.campus_colleges?.length;

  const syncPosts = (updater: (posts: any[]) => any[]) => {
    setTrendingPosts((prev) => updater(prev));
    setLatestPosts((prev) => updater(prev));
  };

  const syncTopicCatalog = (updater: (topics: any[]) => any[]) => {
    setOverview((prev) => ({
      ...prev,
      topic_catalog: updater(prev.topic_catalog),
    }));
  };

  const syncOverviewList = (key: 'suggested_users' | 'recommended_businesses', updater: (items: any[]) => any[]) => {
    setOverview((prev) => ({
      ...prev,
      [key]: updater(prev[key]),
    }));
  };

  const openTopic = (topicName: string) => {
    // @ts-ignore
    navigation.navigate('TopicFeed', { topicName });
  };

  const handleFollowAccount = async (userId: number, key: 'suggested_users' | 'recommended_businesses') => {
    const previousItems = overview[key];
    syncOverviewList(key, (items) => items.filter((item) => item.id !== userId));

    try {
      await axios.post(
        `${API_URL}/users/${userId}/follow`,
        {},
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
    } catch (error) {
      setOverview((prev) => ({
        ...prev,
        [key]: previousItems,
      }));
      Alert.alert('Error', 'Could not follow this account right now.');
    }
  };

  const handleTopicToggle = async (topicName: string) => {
    const previousTopics = overview.topic_catalog;
    const normalized = topicName.replace('#', '');
    let nextFollowing = false;

    syncTopicCatalog((topics) =>
      topics.map((topic) => {
        if (topic.name !== topicName) return topic;
        nextFollowing = !topic.is_following;
        return { ...topic, is_following: !topic.is_following };
      })
    );

    try {
      await axios.post(
        `${API_URL}/users/topics/${encodeURIComponent(normalized)}/follow`,
        {},
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
    } catch (error) {
      setOverview((prev) => ({
        ...prev,
        topic_catalog: previousTopics,
      }));
      Alert.alert('Error', `Could not ${nextFollowing ? 'follow' : 'unfollow'} ${topicName}.`);
    }
  };

  const handlePraise = async (postId: number) => {
    const allPosts = [...trendingPosts, ...latestPosts];
    const targetPost = allPosts.find((post) => post.id === postId);
    if (!targetPost) return;

    const wasLiked = !!targetPost.is_liked;
    const likesCount = targetPost.likes_count;

    syncPosts((posts) =>
      posts.map((post) =>
        post.id === postId
          ? { ...post, is_liked: !wasLiked, likes_count: wasLiked ? likesCount - 1 : likesCount + 1 }
          : post
      )
    );

    try {
      await axios.post(
        `${API_URL}/posts/${postId}/praise`,
        {},
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
    } catch (error) {
      syncPosts((posts) =>
        posts.map((post) =>
          post.id === postId ? { ...post, is_liked: wasLiked, likes_count: likesCount } : post
        )
      );
      Alert.alert('Error', 'Could not update praise.');
    }
  };

  const handleSave = async (postId: number) => {
    syncPosts((posts) =>
      posts.map((post) => (post.id === postId ? { ...post, is_saved: !post.is_saved } : post))
    );

    try {
      await axios.post(
        `${API_URL}/posts/${postId}/save`,
        {},
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
    } catch (error) {
      syncPosts((posts) =>
        posts.map((post) => (post.id === postId ? { ...post, is_saved: !post.is_saved } : post))
      );
      Alert.alert('Error', 'Could not save post.');
    }
  };

  const handleDelete = async (postId: number) => {
    syncPosts((posts) => posts.filter((post) => post.id !== postId));
    try {
      await axios.delete(`${API_URL}/posts/${postId}`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
    } catch (error) {
      fetchExplore();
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
            fetchExplore();
          } catch (error) {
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

  const buildHighlightReason = (owner: any) => {
    if (owner?.is_verified_partner) return 'Verified partner spotlight';
    if (owner?.user_type === 'partner') return 'Student-facing business';
    if (owner?.college_name) return `${owner.college_name} discovery`;
    return null;
  };

  const renderPost = (post: any) => {
    let formattedOriginal = null;
    if (post.original_post) {
      formattedOriginal = {
        ...post.original_post,
        full_image_url: post.original_post.image_url ? `${API_URL}${post.original_post.image_url}` : null,
      };
    }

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
        highlightReason={
          post.matched_topics?.length
            ? `Because you follow ${post.matched_topics[0]}`
            : post.owner_is_followed
              ? 'From someone you follow'
              : post.same_college && post.owner.college_name
                ? `${post.owner.college_name} circle`
                : buildHighlightReason(post.owner)
        }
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
        // @ts-ignore
        onComment={() => navigation.navigate('PostDetails', { post })}
        onShoutout={() => handleShoutout(post.id)}
        onShare={() => handleShare(post.content || 'Check this out!')}
        onSave={() => handleSave(post.id)}
      />
    );
  };

  const renderUserCard = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={styles.userCard}
      // @ts-ignore
      onPress={() => navigation.navigate('UserProfile', { userId: item.id })}
      activeOpacity={0.9}
    >
      <Image
        source={{ uri: item.profile_image_url ? `${API_URL}${item.profile_image_url}` : 'https://via.placeholder.com/60' }}
        style={styles.userAvatar}
      />
      <Text style={styles.userCardName} numberOfLines={1}>
        @{item.username}
      </Text>
      <Text style={styles.userCardMeta} numberOfLines={1}>
        {item.college_name || item.full_name || 'PuPa member'}
      </Text>
      <View style={styles.cardActionRow}>
        <View style={styles.userChip}>
          <Text style={styles.userChipText}>View Profile</Text>
        </View>
        <TouchableOpacity style={styles.followChip} onPress={() => handleFollowAccount(item.id, 'suggested_users')}>
          <Text style={styles.followChipText}>Follow</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );

  const renderBusinessCard = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={styles.businessCard}
      // @ts-ignore
      onPress={() => navigation.navigate('UserProfile', { userId: item.id })}
      activeOpacity={0.9}
    >
      <View style={styles.businessHeader}>
        <Image
          source={{ uri: item.profile_image_url ? `${API_URL}${item.profile_image_url}` : 'https://via.placeholder.com/60' }}
          style={styles.businessAvatar}
        />
        {(item.is_verified_partner) && <BadgeCheck size={16} color="#008080" strokeWidth={2.4} />}
      </View>
      <Text style={styles.businessName} numberOfLines={1}>
        @{item.username}
      </Text>
      <Text style={styles.businessMeta} numberOfLines={2}>
        {item.partner_details || item.full_name || 'Business account for students'}
      </Text>
      <View style={styles.businessActionRow}>
        <View style={styles.businessTag}>
          <Text style={styles.businessTagText}>Recommended</Text>
        </View>
        <TouchableOpacity
          style={styles.followChip}
          onPress={() => handleFollowAccount(item.id, 'recommended_businesses')}
        >
          <Text style={styles.followChipText}>Follow</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );

  const renderTopicPill = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={styles.topicPill}
      activeOpacity={0.9}
      onPress={() => openTopic(item.name)}
    >
      <Hash size={14} color="#008080" />
      <Text style={styles.topicName}>{item.name}</Text>
      <Text style={styles.topicCount}>{item.count}</Text>
    </TouchableOpacity>
  );

  const renderSearchTopicRow = (item: any) => {
    const topicMatch = overview.topic_catalog.find((topic) => topic.name === item.name);
    const isFollowing = !!topicMatch?.is_following;

    return (
      <View key={item.name} style={styles.topicSearchRow}>
        <View style={styles.topicSearchCopy}>
          <View style={styles.topicSearchTitleRow}>
            <Hash size={14} color="#008080" />
            <Text style={styles.searchName}>{item.name}</Text>
          </View>
          <Text style={styles.searchMeta}>{item.count} recent posts using this topic</Text>
        </View>
        {topicMatch ? (
          <TouchableOpacity
            style={[styles.topicFollowButton, isFollowing && styles.topicFollowButtonActive]}
            onPress={() => handleTopicToggle(item.name)}
          >
            <Text style={[styles.topicFollowButtonText, isFollowing && styles.topicFollowButtonTextActive]}>
              {isFollowing ? 'Following' : 'Follow'}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.topicBrowseButton} onPress={() => openTopic(item.name)}>
            <Text style={styles.topicBrowseButtonText}>Browse</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderTopicFollowCard = ({ item }: { item: any }) => (
    <View style={styles.topicFollowCard}>
      <TouchableOpacity
        style={styles.topicFollowMain}
        activeOpacity={0.88}
        onPress={() => openTopic(item.name)}
      >
        <View style={styles.topicFollowBadge}>
          <Hash size={16} color="#008080" />
        </View>
        <Text style={styles.topicFollowName}>{item.name}</Text>
        <Text style={styles.topicFollowMeta}>{item.count} posts tagged</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.topicFollowButton, item.is_following && styles.topicFollowButtonActive]}
        onPress={() => handleTopicToggle(item.name)}
      >
        <Text style={[styles.topicFollowButtonText, item.is_following && styles.topicFollowButtonTextActive]}>
          {item.is_following ? 'Following' : 'Follow'}
        </Text>
      </TouchableOpacity>
    </View>
  );

  const renderSearchRow = (item: any, type: 'people' | 'businesses') => (
    <TouchableOpacity
      key={`${type}-${item.id}`}
      style={styles.searchRow}
      // @ts-ignore
      onPress={() => navigation.navigate('UserProfile', { userId: item.id })}
    >
      <Image
        source={{ uri: item.profile_image_url ? `${API_URL}${item.profile_image_url}` : 'https://via.placeholder.com/44' }}
        style={styles.searchAvatar}
      />
      <View style={styles.searchBody}>
        <View style={styles.searchTitleRow}>
          <Text style={styles.searchName}>@{item.username}</Text>
          {type === 'businesses' && (item.is_verified_partner) && (
            <BadgeCheck size={14} color="#008080" strokeWidth={2.4} />
          )}
        </View>
        <Text style={styles.searchMeta} numberOfLines={1}>
          {type === 'businesses'
            ? item.partner_details || item.full_name || 'Business account'
            : item.college_name || item.full_name || 'Student account'}
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.searchShell}>
          <Search size={18} color="#7A7A7A" />
          <TextInput
            style={styles.searchInput}
            placeholder="People, colleges, places, opportunities"
            placeholderTextColor="#8D8D8D"
            value={query}
            onChangeText={handleSearch}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => {
              if (!query.trim()) setSearchFocused(false);
            }}
          />
          {query.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setSearchFocused(false);
                handleSearch('');
              }}
            >
              <Ionicons name="close-circle" size={18} color="#999" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate('Community', { q: query.trim() })} style={{ padding: 16, marginHorizontal: 16, borderRadius: 14, backgroundColor: '#e2f2e9' }}><Text style={{ color: '#006e5d', fontWeight: '800' }}>Campus & local → Discussions, projects, events and offers</Text></TouchableOpacity>
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchExplore(); }} />}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroCard}>
          <View style={styles.heroBadge}>
            <Sparkles size={15} color="#008080" />
            <Text style={styles.heroBadgeText}>Explore</Text>
          </View>
          <Text style={styles.heroTitle}>What is moving right now.</Text>
          <Text style={styles.heroSubtitle}>People, topics, business picks, and posts worth opening.</Text>

          <View style={styles.heroStats}>
            <View style={styles.heroStatCard}>
              <Users size={16} color="#008080" />
              <Text style={styles.heroStatValue}>{overview.suggested_users.length}</Text>
              <Text style={styles.heroStatLabel}>User suggestions</Text>
            </View>
            <View style={styles.heroStatCard}>
              <Flame size={16} color="#008080" />
              <Text style={styles.heroStatValue}>{trendingPosts.length}</Text>
              <Text style={styles.heroStatLabel}>Trending posts</Text>
            </View>
            <View style={styles.heroStatCard}>
              <Building2 size={16} color="#008080" />
              <Text style={styles.heroStatValue}>{overview.recommended_businesses.length}</Text>
              <Text style={styles.heroStatLabel}>Business picks</Text>
            </View>
            <View style={styles.heroStatCard}>
              <Hash size={16} color="#008080" />
              <Text style={styles.heroStatValue}>
                {overview.topic_catalog.filter((topic) => topic.is_following).length}
              </Text>
              <Text style={styles.heroStatLabel}>Topics followed</Text>
            </View>
          </View>
        </View>

        {showSearchExperience ? (
          <View>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Universal Search</Text>
              <Text style={styles.sectionSubtitle}>People, topics, colleges, and business accounts.</Text>
            </View>

            {!isSearchMode && (
              <View style={styles.searchHubCard}>
                <Text style={styles.searchHubTitle}>Search Everything</Text>
                <Text style={styles.searchHubText}>One place for people, topics, colleges, and brands.</Text>

                <View style={styles.searchHubGrid}>
                  <View style={styles.searchHubItem}>
                    <Users size={18} color="#008080" />
                    <Text style={styles.searchHubItemText}>People</Text>
                  </View>
                  <View style={styles.searchHubItem}>
                    <Hash size={18} color="#008080" />
                    <Text style={styles.searchHubItemText}>Topics</Text>
                  </View>
                  <View style={styles.searchHubItem}>
                    <GraduationCap size={18} color="#008080" />
                    <Text style={styles.searchHubItemText}>Colleges</Text>
                  </View>
                  <View style={styles.searchHubItem}>
                    <Building2 size={18} color="#008080" />
                    <Text style={styles.searchHubItemText}>Businesses</Text>
                  </View>
                </View>

                {overview.topic_catalog.length > 0 && (
                  <View style={{ marginTop: 16 }}>
                    <Text style={styles.searchHubQuickTitle}>Quick topic picks</Text>
                    <FlatList
                      horizontal
                      data={overview.topic_catalog.slice(0, 6)}
                      renderItem={renderTopicFollowCard}
                      keyExtractor={(item) => item.name}
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.horizontalListPad}
                    />
                  </View>
                )}
              </View>
            )}

            {isSearchMode && searching ? (
              <View style={styles.loadingBlock}>
                <ActivityIndicator size="large" color="#008080" />
              </View>
            ) : isSearchMode ? (
              <>
                {searchResults.people.length > 0 && (
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>People</Text>
                    {searchResults.people.map((item) => renderSearchRow(item, 'people'))}
                  </View>
                )}

                {searchResults.topics.length > 0 && (
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Topics</Text>
                    {searchResults.topics.map(renderSearchTopicRow)}
                  </View>
                )}

                {searchResults.colleges.length > 0 && (
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Colleges</Text>
                    {searchResults.colleges.map((college) => (
                      <View key={college.name} style={styles.collegeRow}>
                        <View style={styles.collegeIconWrap}>
                          <GraduationCap size={16} color="#008080" />
                        </View>
                        <View style={styles.searchBody}>
                          <Text style={styles.searchName}>{college.name}</Text>
                          <Text style={styles.searchMeta}>{college.student_count} student accounts</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                )}

                {searchResults.businesses.length > 0 && (
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Business Accounts</Text>
                    {searchResults.businesses.map((item) => renderSearchRow(item, 'businesses'))}
                  </View>
                )}

                {(searchResults.campus_colleges?.length || 0) > 0 && <View style={styles.section}><Text style={styles.sectionTitle}>College communities</Text>{searchResults.campus_colleges!.map((item: any) => <TouchableOpacity key={item.id} style={styles.collegeRow} onPress={() => navigation.navigate('Community', { collegeId: item.id })}><Text style={styles.searchName}>{item.name} →</Text></TouchableOpacity>)}</View>}
                {(searchResults.places?.length || 0) > 0 && <View style={styles.section}><Text style={styles.sectionTitle}>Places</Text>{searchResults.places!.map((item: any) => <TouchableOpacity key={item.id} style={styles.collegeRow} onPress={() => navigation.navigate('Community', { placeId: item.id })}><Text style={styles.searchName}>{item.name} →</Text></TouchableOpacity>)}</View>}
                {(searchResults.opportunities?.length || 0) > 0 && <View style={styles.section}><Text style={styles.sectionTitle}>Opportunities</Text>{searchResults.opportunities!.map((item: any) => <TouchableOpacity key={item.id} style={styles.collegeRow} onPress={() => navigation.navigate('CommunityDetail', { entryId: item.id })}><Text style={styles.searchName}>{item.title} →</Text></TouchableOpacity>)}</View>}

                {!hasSearchResults && (
                  <View style={styles.emptyState}>
                    <Search size={28} color="#B5BABA" />
                    <Text style={styles.emptyTitle}>No discovery results for that search.</Text>
                    <Text style={styles.emptyText}>Try a username, college, topic, or brand.</Text>
                  </View>
                )}
              </>
            ) : null}
          </View>
        ) : (
          <View>
            {loadError ? (
              <View style={styles.errorCard}>
                <Text style={styles.errorTitle}>Discovery needs a quick retry.</Text>
                <Text style={styles.errorText}>{loadError}</Text>
                <TouchableOpacity style={styles.retryAction} onPress={fetchExplore}>
                  <Text style={styles.retryActionText}>Retry Discovery</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Suggestions & Recommendations</Text>
              <Text style={styles.sectionSubtitle}>Fresh picks for your next follow or deep dive.</Text>
            </View>

            <View style={styles.section}>
              <Text style={styles.subsectionTitle}>Suggested Users</Text>
              <Text style={styles.subsectionSubtitle}>People close to your circle.</Text>
              <FlatList
                horizontal
                data={overview.suggested_users}
                renderItem={renderUserCard}
                keyExtractor={(item) => item.id.toString()}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalListPad}
              />
            </View>

            <View style={styles.section}>
              <Text style={styles.subsectionTitle}>Trending Topics</Text>
              <Text style={styles.subsectionSubtitle}>Hot hashtags right now.</Text>
              <FlatList
                horizontal
                data={overview.trending_topics}
                renderItem={renderTopicPill}
                keyExtractor={(item) => item.name}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalListPad}
              />
            </View>

            <View style={styles.section}>
              <Text style={styles.subsectionTitle}>Follow Topics</Text>
              <Text style={styles.subsectionSubtitle}>Follow topics to pull them into your feed.</Text>
              <FlatList
                horizontal
                data={overview.topic_catalog}
                renderItem={renderTopicFollowCard}
                keyExtractor={(item) => item.name}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalListPad}
              />
            </View>

            <View style={styles.section}>
              <Text style={styles.subsectionTitle}>Recommended Business Accounts</Text>
              <Text style={styles.subsectionSubtitle}>Student-facing brands worth opening.</Text>
              <FlatList
                horizontal
                data={overview.recommended_businesses}
                renderItem={renderBusinessCard}
                keyExtractor={(item) => item.id.toString()}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalListPad}
              />
            </View>

            <View style={styles.section}>
              <View style={styles.feedSectionHeader}>
                <View>
                  <Text style={styles.sectionTitle}>Trending Posts</Text>
                  <Text style={styles.sectionSubtitle}>High-motion posts outside your usual circle.</Text>
                </View>
                <View style={styles.sectionTag}>
                  <Flame size={14} color="#008080" />
                  <Text style={styles.sectionTagText}>Trending</Text>
                </View>
              </View>

              {loading ? (
                <View style={styles.loadingBlock}>
                  <ActivityIndicator size="large" color="#008080" />
                </View>
              ) : trendingPosts.length === 0 ? (
                <View style={styles.emptyState}>
                  <Flame size={28} color="#B5BABA" />
                  <Text style={styles.emptyTitle}>Trending is still warming up.</Text>
                  <Text style={styles.emptyText}>This section fills up as activity picks up.</Text>
                </View>
              ) : (
                trendingPosts.map(renderPost)
              )}
            </View>

            {latestPosts.length > 0 && (
              <View style={styles.section}>
                <View style={styles.feedSectionHeader}>
                <View>
                  <Text style={styles.sectionTitle}>Latest Fallback</Text>
                  <Text style={styles.sectionSubtitle}>Fresh by time.</Text>
                </View>
                  <View style={styles.sectionTag}>
                    <Clock3 size={14} color="#008080" />
                    <Text style={styles.sectionTagText}>Latest</Text>
                  </View>
                </View>

                {latestPosts.map(renderPost)}
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  header: {
    paddingHorizontal: 15,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  searchShell: {
    height: 48,
    borderRadius: 14,
    backgroundColor: '#F6F7F7',
    borderWidth: 1,
    borderColor: '#ECEEEE',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  searchInput: { flex: 1, marginLeft: 10, fontSize: 15, color: '#243030' },
  scrollContent: { paddingBottom: 28 },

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
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: 12,
  },
  heroBadgeText: { marginLeft: 6, fontSize: 12, fontWeight: '700', color: '#006A64' },
  heroTitle: { fontSize: 24, lineHeight: 30, fontWeight: '900', color: '#1F2929' },
  heroSubtitle: { marginTop: 8, fontSize: 14, lineHeight: 21, color: '#667085' },
  heroStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  heroStatCard: {
    width: '48%',
    padding: 14,
    borderRadius: 18,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#EEF0F0',
  },
  heroStatValue: { marginTop: 10, fontSize: 20, fontWeight: '900', color: '#1C2424' },
  heroStatLabel: { marginTop: 4, fontSize: 12, color: '#667085' },

  section: { marginTop: 22 },
  sectionTitle: { fontSize: 20, fontWeight: '900', color: '#202828', marginHorizontal: 16 },
  sectionSubtitle: { marginTop: 5, marginHorizontal: 16, fontSize: 13, lineHeight: 19, color: '#667085' },
  subsectionTitle: { fontSize: 17, fontWeight: '800', color: '#202828', marginHorizontal: 16 },
  subsectionSubtitle: { marginTop: 4, marginHorizontal: 16, marginBottom: 12, fontSize: 13, lineHeight: 19, color: '#667085' },
  horizontalListPad: { paddingHorizontal: 15 },

  userCard: {
    width: 148,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ECEEEE',
    borderRadius: 20,
    padding: 14,
    marginRight: 10,
    alignItems: 'center',
  },
  userAvatar: { width: 62, height: 62, borderRadius: 31, marginBottom: 10, backgroundColor: '#F0F0F0' },
  userCardName: { fontSize: 13, fontWeight: '800', color: '#202828' },
  userCardMeta: { marginTop: 4, fontSize: 11, color: '#667085', textAlign: 'center' },
  cardActionRow: { marginTop: 12, width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  userChip: { backgroundColor: '#EAF7F6', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  userChipText: { color: '#006A64', fontSize: 11, fontWeight: '800' },
  followChip: { backgroundColor: '#008080', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  followChipText: { color: '#fff', fontSize: 11, fontWeight: '800' },

  topicPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#F7FBFB',
    borderWidth: 1,
    borderColor: '#E6EFEF',
    marginRight: 10,
  },
  topicName: { marginLeft: 6, fontSize: 13, fontWeight: '800', color: '#203030' },
  topicCount: { marginLeft: 8, fontSize: 11, color: '#667085', fontWeight: '700' },
  topicFollowCard: {
    width: 170,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ECEEEE',
    borderRadius: 20,
    padding: 14,
    marginRight: 10,
  },
  topicFollowMain: {
    flex: 1,
  },
  topicFollowBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F0FDFD',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  topicFollowName: {
    fontSize: 15,
    fontWeight: '900',
    color: '#202828',
  },
  topicFollowMeta: {
    marginTop: 6,
    fontSize: 12,
    color: '#667085',
    minHeight: 18,
  },
  topicFollowButton: {
    alignSelf: 'flex-start',
    marginTop: 14,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#EAF7F6',
  },
  topicFollowButtonActive: {
    backgroundColor: '#008080',
  },
  topicFollowButtonText: {
    color: '#006A64',
    fontSize: 12,
    fontWeight: '800',
  },
  topicFollowButtonTextActive: {
    color: '#fff',
  },
  topicBrowseButton: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#F5F7F7',
  },
  topicBrowseButtonText: {
    color: '#667085',
    fontSize: 12,
    fontWeight: '800',
  },

  businessCard: {
    width: 188,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ECEEEE',
    borderRadius: 22,
    padding: 15,
    marginRight: 10,
  },
  businessHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
  businessAvatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#F0F0F0' },
  businessName: { fontSize: 14, fontWeight: '900', color: '#202828' },
  businessMeta: { marginTop: 6, fontSize: 12, lineHeight: 18, color: '#667085', minHeight: 36 },
  businessActionRow: { marginTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  businessTag: { alignSelf: 'flex-start', backgroundColor: '#F0FDFD', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  businessTagText: { color: '#006A64', fontSize: 11, fontWeight: '800' },

  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 15,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F3F3',
  },
  searchAvatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#F0F0F0', marginRight: 12 },
  searchBody: { flex: 1 },
  searchTitleRow: { flexDirection: 'row', alignItems: 'center' },
  searchName: { fontSize: 14, fontWeight: '800', color: '#202828', marginRight: 6 },
  searchMeta: { marginTop: 4, fontSize: 12, color: '#667085' },
  topicSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 15,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F3F3',
  },
  topicSearchCopy: {
    flex: 1,
    paddingRight: 12,
  },
  topicSearchTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  collegeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 15,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F3F3',
  },
  collegeIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#F0FDFD',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },

  feedSectionHeader: {
    marginHorizontal: 16,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  sectionTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDFD',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  sectionTagText: { marginLeft: 6, fontSize: 11, fontWeight: '800', color: '#006A64' },

  loadingBlock: { paddingVertical: 30, justifyContent: 'center', alignItems: 'center' },
  searchHubCard: {
    marginHorizontal: 15,
    marginTop: 4,
    padding: 18,
    borderRadius: 22,
    backgroundColor: '#FCFCFC',
    borderWidth: 1,
    borderColor: '#ECEEEE',
  },
  searchHubTitle: { fontSize: 18, fontWeight: '900', color: '#202828' },
  searchHubText: { marginTop: 6, fontSize: 13, lineHeight: 20, color: '#667085' },
  searchHubGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 14 },
  searchHubItem: {
    width: '48%',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ECEEEE',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 12,
    marginRight: '4%',
    marginBottom: 10,
  },
  searchHubItemText: { marginTop: 10, fontSize: 13, fontWeight: '800', color: '#243030' },
  searchHubQuickTitle: { marginHorizontal: 16, marginBottom: 10, fontSize: 13, fontWeight: '800', color: '#667085' },
  emptyState: {
    marginHorizontal: 15,
    padding: 24,
    borderRadius: 22,
    backgroundColor: '#FCFCFC',
    borderWidth: 1,
    borderColor: '#ECEEEE',
    alignItems: 'center',
  },
  emptyTitle: { marginTop: 12, fontSize: 18, fontWeight: '800', color: '#202828', textAlign: 'center' },
  emptyText: { marginTop: 8, fontSize: 13, lineHeight: 20, color: '#667085', textAlign: 'center' },
  errorCard: {
    marginHorizontal: 15,
    marginTop: 20,
    padding: 20,
    borderRadius: 22,
    backgroundColor: '#FCFCFC',
    borderWidth: 1,
    borderColor: '#ECEEEE',
  },
  errorTitle: { fontSize: 18, fontWeight: '900', color: '#202828' },
  errorText: { marginTop: 8, fontSize: 13, lineHeight: 20, color: '#667085' },
  retryAction: {
    alignSelf: 'flex-start',
    marginTop: 14,
    backgroundColor: '#008080',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  retryActionText: { color: '#fff', fontSize: 12, fontWeight: '800' },
});
