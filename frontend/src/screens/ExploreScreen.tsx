import { sizes, space, radius, typography } from '../design/tokens';
import { accountDescription } from '../identity/categories';
import AccountCategoryIcon from '../identity/AccountCategoryIcon';
import { StateView } from '../design/primitives';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TextInput, TouchableOpacity, SafeAreaView } from '../design/primitives';
import { usePostReaction } from '../hooks/usePostReaction';
import Image from '../components/MediaImage';
import React, { useState, useCallback, useRef } from 'react';
import {
  StyleSheet, View, FlatList, Platform, ActivityIndicator, ScrollView, RefreshControl, Alert, Share } from 'react-native';
import { Icon as Ionicons } from '../design/Icon';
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
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const { userToken, userData } = useAuth();
  const navigation = useNavigation<any>();

  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searching, setSearching] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [searchError, setSearchError] = useState(false);
  const searchVersion = useRef(0);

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
    const version = ++searchVersion.current;
    setSearchError(false);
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
      if (version !== searchVersion.current) return;
      setSearchResults(response.data || { people: [], topics: [], colleges: [], businesses: [] });
    } catch (error) {
      if (version === searchVersion.current) setSearchError(true);
    } finally {
      if (version === searchVersion.current) setSearching(false);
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
        ownerId={post.owner.id} userType={post.owner.user_type}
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
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={styles.userCardName} numberOfLines={1}>@{item.username}</Text><AccountCategoryIcon userId={item.id} userType="normal" /></View>
      <Text style={styles.userCardMeta} numberOfLines={1}>
        {item.college_name || item.full_name || 'WSON member'}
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
        {(item.is_verified_partner) && <View accessible accessibilityRole="image" accessibilityLabel="Verified account"><BadgeCheck size={sizes.metadata} color={colors.accent} strokeWidth={2.4} /></View>}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={styles.businessName} numberOfLines={1}>@{item.username}</Text><AccountCategoryIcon userId={item.id} userType="partner" details={item.partner_details} /></View>
      <Text style={styles.businessMeta} numberOfLines={2}>
        {accountDescription(item.partner_details) || item.full_name || ''}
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
      <Hash size={sizes.metadata} color={colors.accent} />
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
            <Hash size={sizes.metadata} color={colors.accent} />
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
          <Hash size={sizes.metadata} color={colors.accent} />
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
          <Text style={styles.searchName}>@{item.username}</Text><AccountCategoryIcon userId={item.id} userType={type === 'businesses' ? 'partner' : 'normal'} details={item.partner_details} />
          {type === 'businesses' && (item.is_verified_partner) && (
            <View accessible accessibilityRole="image" accessibilityLabel="Verified account"><BadgeCheck size={sizes.metadata} color={colors.accent} strokeWidth={2.4} /></View>
          )}
        </View>
        <Text style={styles.searchMeta} numberOfLines={1}>
          {type === 'businesses'
            ? accountDescription(item.partner_details) || item.full_name || ''
            : item.college_name || item.full_name || ''}
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.searchShell}>
          <Search size={sizes.icon} color={colors.muted} />
          <TextInput
            style={styles.searchInput}
            placeholder="People, colleges, places, opportunities"
            placeholderTextColor={colors.muted}
            value={query}
            onChangeText={handleSearch}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => {
              if (!query.trim()) setSearchFocused(false);
            }}
          />
          {query.length > 0 && (
            <TouchableOpacity
              accessibilityLabel="Clear search"
              onPress={() => {
                setSearchFocused(false);
                handleSearch('');
              }}
            >
              <Ionicons name="close-circle" size={sizes.icon} color={colors.muted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate('Community', { q: query.trim() })} style={{ padding: space.gutter, marginHorizontal: space.gutter, borderRadius: radius.media, backgroundColor: colors.raised }}><Text style={{ color: colors.link, fontWeight: '800' }}>Campus & local → Discussions, projects, events and offers</Text></TouchableOpacity>
      {searchError && <StateView title="Could not search" message="Check your connection and try again." retry={() => handleSearch(query)} />}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchExplore(); }} />}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >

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
                    <Users size={sizes.icon} color={colors.accent} />
                    <Text style={styles.searchHubItemText}>People</Text>
                  </View>
                  <View style={styles.searchHubItem}>
                    <Hash size={sizes.icon} color={colors.accent} />
                    <Text style={styles.searchHubItemText}>Topics</Text>
                  </View>
                  <View style={styles.searchHubItem}>
                    <GraduationCap size={sizes.icon} color={colors.accent} />
                    <Text style={styles.searchHubItemText}>Colleges</Text>
                  </View>
                  <View style={styles.searchHubItem}>
                    <Building2 size={sizes.icon} color={colors.accent} />
                    <Text style={styles.searchHubItemText}>Businesses</Text>
                  </View>
                </View>

                {overview.topic_catalog.length > 0 && (
                  <View style={{ marginTop: space.gutter }}>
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
                <ActivityIndicator size="large" color={colors.accent} />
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
                          <GraduationCap size={sizes.metadata} color={colors.accent} />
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

                {!hasSearchResults && !searchError && (
                  <View style={styles.emptyState}>
                    <Search size={sizes.icon} color={colors.muted} />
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
                  <Flame size={sizes.metadata} color={colors.accent} />
                  <Text style={styles.sectionTagText}>Trending</Text>
                </View>
              </View>

              {loading ? (
                <View style={styles.loadingBlock}>
                  <ActivityIndicator size="large" color={colors.accent} />
                </View>
              ) : trendingPosts.length === 0 ? (
                <View style={styles.emptyState}>
                  <Flame size={sizes.icon} color={colors.muted} />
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
                    <Clock3 size={sizes.metadata} color={colors.accent} />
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

const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: space.gutter, paddingVertical: space.sm },
  searchShell: {
    height: 48,
    borderRadius: radius.media,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.control,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.gutter,
  },
  searchInput: { flex: 1, marginLeft: space.md, fontSize: typography.body.fontSize, color: colors.text },
  scrollContent: { paddingBottom: space.xl },

  section: { marginTop: space.lg },
  sectionTitle: { fontSize: typography.heading.fontSize, fontWeight: '700', color: colors.text, marginHorizontal: space.gutter },
  sectionSubtitle: { marginTop: space.xs, marginHorizontal: space.gutter, fontSize: typography.caption.fontSize, lineHeight: 19, color: colors.muted },
  subsectionTitle: { fontSize: typography.section.fontSize, fontWeight: '800', color: colors.text, marginHorizontal: space.gutter },
  subsectionSubtitle: { marginTop: space.xs, marginHorizontal: space.gutter, marginBottom: space.md, fontSize: typography.caption.fontSize, lineHeight: 19, color: colors.muted },
  horizontalListPad: { paddingHorizontal: space.gutter },

  userCard: { width: sizes.discoveryCard, padding: space.md, borderWidth: 1, borderColor: colors.line, borderRadius: radius.control, marginRight: space.md },
  userAvatar: { width: sizes.avatar.discovery, height: sizes.avatar.discovery, borderRadius: radius.round, marginBottom: space.md, backgroundColor: colors.raised },
  userCardName: { fontSize: typography.caption.fontSize, fontWeight: '800', color: colors.text },
  userCardMeta: { marginTop: space.xs, fontSize: typography.caption.fontSize, color: colors.muted, textAlign: 'center' },
  cardActionRow: { marginTop: space.md, width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  userChip: { backgroundColor: colors.raised, borderRadius: radius.round, paddingHorizontal: space.md, paddingVertical: space.sm },
  userChipText: { color: colors.link, fontSize: typography.caption.fontSize, fontWeight: '800' },
  followChip: { backgroundColor: colors.accent, borderRadius: radius.round, paddingHorizontal: space.md, paddingVertical: space.sm },
  followChipText: { color: colors.onAccent, fontSize: typography.caption.fontSize, fontWeight: '800' },

  topicPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.gutter,
    paddingVertical: space.md,
    borderRadius: radius.round,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    marginRight: space.md,
  },
  topicName: { marginLeft: space.sm, fontSize: typography.caption.fontSize, fontWeight: '800', color: colors.text },
  topicCount: { marginLeft: space.sm, fontSize: typography.caption.fontSize, color: colors.muted, fontWeight: '700' },
  topicFollowCard: {
    width: 170,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.control,
    padding: space.gutter,
    marginRight: space.md,
  },
  topicFollowMain: {
    flex: 1,
  },
  topicFollowBadge: {
    width: 36,
    height: 36,
    borderRadius: radius.control,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.md,
  },
  topicFollowName: {
    fontSize: typography.body.fontSize,
    fontWeight: '700',
    color: colors.text,
  },
  topicFollowMeta: {
    marginTop: space.sm,
    fontSize: typography.caption.fontSize,
    color: colors.muted,
    minHeight: 18,
  },
  topicFollowButton: {
    alignSelf: 'flex-start',
    marginTop: space.gutter,
    borderRadius: radius.round,
    paddingHorizontal: space.gutter,
    paddingVertical: space.sm,
    backgroundColor: colors.raised,
  },
  topicFollowButtonActive: {
    backgroundColor: colors.accent,
  },
  topicFollowButtonText: {
    color: colors.link,
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
  },
  topicFollowButtonTextActive: {
    color: colors.onAccent,
  },
  topicBrowseButton: {
    borderRadius: radius.round,
    paddingHorizontal: space.gutter,
    paddingVertical: space.sm,
    backgroundColor: colors.surface,
  },
  topicBrowseButtonText: {
    color: colors.muted,
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
  },

  businessCard: { width: sizes.businessCard, padding: space.md, borderWidth: 1, borderColor: colors.line, borderRadius: radius.control, marginRight: space.md },
  businessHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: space.md },
  businessAvatar: { width: sizes.avatar.discovery, height: sizes.avatar.discovery, borderRadius: radius.round, backgroundColor: colors.raised },
  businessName: { fontSize: typography.label.fontSize, fontWeight: '700', color: colors.text },
  businessMeta: { marginTop: space.sm, fontSize: typography.caption.fontSize, lineHeight: typography.caption.lineHeight, color: colors.muted, minHeight: 36 },
  businessActionRow: { marginTop: space.md, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  businessTag: { alignSelf: 'flex-start', backgroundColor: colors.raised, borderRadius: radius.round, paddingHorizontal: space.md, paddingVertical: space.sm },
  businessTagText: { color: colors.link, fontSize: typography.caption.fontSize, fontWeight: '800' },

  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: space.gutter,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  searchAvatar: { width: sizes.avatar.feed, height: sizes.avatar.feed, borderRadius: radius.round, backgroundColor: colors.raised, marginRight: space.md },
  searchBody: { flex: 1 },
  searchTitleRow: { flexDirection: 'row', alignItems: 'center' },
  searchName: { fontSize: typography.label.fontSize, fontWeight: '800', color: colors.text, marginRight: space.sm },
  searchMeta: { marginTop: space.xs, fontSize: typography.caption.fontSize, color: colors.muted },
  topicSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: space.gutter,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  topicSearchCopy: {
    flex: 1,
    paddingRight: space.md,
  },
  topicSearchTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  collegeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: space.gutter,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  collegeIconWrap: {
    width: 46,
    height: 46,
    borderRadius: radius.control,
    backgroundColor: colors.raised,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: space.md,
  },

  feedSectionHeader: {
    marginHorizontal: space.gutter,
    marginBottom: space.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  sectionTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.raised,
    borderRadius: radius.round,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  sectionTagText: { marginLeft: space.sm, fontSize: typography.caption.fontSize, fontWeight: '800', color: colors.link },

  loadingBlock: { paddingVertical: space.xl, justifyContent: 'center', alignItems: 'center' },
  searchHubCard: {
    marginHorizontal: space.gutter,
    marginTop: space.xs,
    padding: space.gutter,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  searchHubTitle: { fontSize: typography.section.fontSize, fontWeight: '700', color: colors.text },
  searchHubText: { marginTop: space.sm, fontSize: typography.caption.fontSize, lineHeight: typography.label.lineHeight, color: colors.muted },
  searchHubGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: space.gutter },
  searchHubItem: {
    width: '48%',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.control,
    paddingVertical: space.gutter,
    paddingHorizontal: space.md,
    marginRight: '4%',
    marginBottom: space.md,
  },
  searchHubItemText: { marginTop: space.md, fontSize: typography.caption.fontSize, fontWeight: '800', color: colors.text },
  searchHubQuickTitle: { marginHorizontal: space.gutter, marginBottom: space.md, fontSize: typography.caption.fontSize, fontWeight: '800', color: colors.muted },
  emptyState: {
    marginHorizontal: space.gutter,
    padding: space.lg,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
  },
  emptyTitle: { marginTop: space.md, fontSize: typography.section.fontSize, fontWeight: '800', color: colors.text, textAlign: 'center' },
  emptyText: { marginTop: space.sm, fontSize: typography.caption.fontSize, lineHeight: typography.label.lineHeight, color: colors.muted, textAlign: 'center' },
  errorCard: {
    marginHorizontal: space.gutter,
    marginTop: space.lg,
    padding: space.lg,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  errorTitle: { fontSize: typography.section.fontSize, fontWeight: '700', color: colors.text },
  errorText: { marginTop: space.sm, fontSize: typography.caption.fontSize, lineHeight: typography.label.lineHeight, color: colors.muted },
  retryAction: {
    alignSelf: 'flex-start',
    marginTop: space.gutter,
    backgroundColor: colors.accent,
    borderRadius: radius.round,
    paddingHorizontal: space.gutter,
    paddingVertical: space.md,
  },
  retryActionText: { color: colors.onAccent, fontSize: typography.caption.fontSize, fontWeight: '800' },
});
