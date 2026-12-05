import { sizes, space, radius, typography } from '../design/tokens';
import AccountCategoryIcon from '../identity/AccountCategoryIcon';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TouchableOpacity, SafeAreaView } from '../design/primitives';
import Image from '../components/MediaImage';
import React, { useState, useEffect } from 'react';
import { StyleSheet, View, FlatList, ActivityIndicator, Platform } from 'react-native';
import { Icon as Ionicons } from '../design/Icon';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';

export default function FollowListScreen({ route, navigation }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const { userId } = route.params;
  const [type, setType] = useState<'followers' | 'following'>(route.params.type);
  const { userToken } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUsers();
  }, [userId, type, userToken]);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const endpoint = type === 'followers' ? 'followers' : 'following';
      const res = await axios.get(`${API_URL}/users/${userId}/${endpoint}`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setUsers(res.data);
    } catch (error) {
      console.log("Error fetching users");
    } finally {
      setLoading(false);
    }
  };

  const renderItem = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={styles.userItem}
      onPress={() => navigation.navigate('UserProfile', { userId: item.id })}
    >
      <Image
        source={{ uri: item.profile_image_url ? `${API_URL}${item.profile_image_url}` : 'https://via.placeholder.com/50' }}
        style={styles.avatar}
      />
      <View style={styles.userInfo}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={styles.username}>@{item.username}</Text><AccountCategoryIcon userId={item.id} userType={item.user_type} /></View>
        <Text style={styles.fullName}>{item.full_name}</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={sizes.icon} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.title}>
          {type === 'followers' ? 'Followers' : 'Following'}
        </Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.header}>
        {(['followers', 'following'] as const).map(key => <TouchableOpacity key={key} accessibilityRole="tab"
          accessibilityState={{ selected: type === key }} onPress={() => setType(key)}>
          <Text style={{ color: type === key ? colors.link : colors.text }}>{key === 'followers' ? 'Synced' : 'Syncing'}</Text>
        </TouchableOpacity>)}
      </View>
      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color={colors.accent} /></View>
      ) : (
        <FlatList
          data={users}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderItem}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyText}>No users found.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, paddingTop: 0 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: space.gutter, borderBottomWidth: 1, borderBottomColor: colors.line
  },
  title: { fontSize: typography.section.fontSize, fontWeight: 'bold', textTransform: 'capitalize' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 50 },
  userItem: { flexDirection: 'row', alignItems: 'center', padding: space.gutter, borderBottomWidth: 1, borderBottomColor: colors.line },
  avatar: { width: sizes.avatar.feed, height: sizes.avatar.feed, borderRadius: radius.round, marginRight: space.gutter, backgroundColor: colors.raised },
  userInfo: { flex: 1 },
  username: { fontWeight: 'bold', fontSize: typography.body.fontSize },
  fullName: { color: colors.muted, fontSize: typography.label.fontSize },
  emptyText: { color: colors.muted, fontSize: typography.body.fontSize }
});
