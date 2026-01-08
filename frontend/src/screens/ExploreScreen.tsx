import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  FlatList, Image, SafeAreaView, Platform, ActivityIndicator, 
  Dimensions, ScrollView 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Search, Hash } from 'lucide-react-native';
import axios from 'axios';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';

const { width } = Dimensions.get('window');

export default function ExploreScreen() {
  const { userToken, userData } = useAuth();
  const navigation = useNavigation();
  
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  
  const [posts, setPosts] = useState<any[]>([]);       
  const [users, setUsers] = useState<any[]>([]);       
  const [suggestedUsers, setSuggestedUsers] = useState<any[]>([]); 

  // 1. Initial Load (IMAGES ONLY)
  const fetchExplore = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API_URL}/posts/feed`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      
      // FILTER: ONLY KEEP POSTS WITH IMAGES
      const imagePosts = res.data.filter((p: any) => p.image_url);
      
      // Shuffle
      const shuffled = imagePosts.sort(() => 0.5 - Math.random());
      setPosts(shuffled);
      
      // Fetch users
      const userRes = await axios.get(`${API_URL}/users/`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      const others = userRes.data.filter((u: any) => u.username !== userData?.username);
      setSuggestedUsers(others.slice(0, 10)); 
    } catch (e) {
      console.log("Explore Load Error", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchExplore(); }, []);

  // 2. Search Logic
  const handleSearch = async (text: string) => {
    setQuery(text);
    if (text.length < 2) {
        if (text.length === 0) fetchExplore(); 
        return; 
    }

    try {
      const userRes = await axios.get(`${API_URL}/users/search/${text}`);
      setUsers(userRes.data || []);
      
      // For search, we might still want text posts? 
      // User said "remove text posts from this", assuming grid view.
      // We will keep search strictly for Users to keep it clean, or filter posts too.
      // Let's keep posts filtered by image_url for consistency in grid.
    } catch (e) {
      console.log("Search Error", e);
    }
  };

  // 3. Render Grid Image
  const renderPostItem = ({ item, index }: { item: any, index: number }) => (
    <TouchableOpacity 
      style={[styles.gridItem, { height: index % 3 === 0 ? 250 : 180 }]} 
      // @ts-ignore
      onPress={() => navigation.navigate('PostDetails', { post: item })}
    >
      <Image 
        source={{ uri: `${API_URL}${item.image_url}` }} 
        style={styles.gridImage} 
        resizeMode="cover"
      />
      <View style={styles.gridOverlay} />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.searchBar}>
            <Search size={20} color="#999" />
            <TextInput
                style={styles.searchInput}
                placeholder="Search people & vibes... 🔎"
                placeholderTextColor="#999"
                value={query}
                onChangeText={handleSearch}
            />
            {query.length > 0 && (
                <TouchableOpacity onPress={() => handleSearch('')}>
                    <Ionicons name="close-circle" size={18} color="#999" />
                </TouchableOpacity>
            )}
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{paddingBottom: 20}}>
        
        {/* SECTION 1: "Who to Follow" */}
        {!query && (
            <View style={styles.section}>
                <Text style={styles.sectionTitle}>Connect with Students 🎓</Text>
                <FlatList
                    horizontal
                    data={suggestedUsers}
                    showsHorizontalScrollIndicator={false}
                    keyExtractor={(item) => item.id.toString()}
                    renderItem={({ item }) => (
                        <TouchableOpacity 
                            style={styles.userCard}
                            // @ts-ignore
                            onPress={() => navigation.navigate('UserProfile', { userId: item.id })}
                        >
                            <Image 
                                source={{ uri: item.profile_image_url ? `${API_URL}${item.profile_image_url}` : 'https://via.placeholder.com/50' }} 
                                style={styles.userAvatar} 
                            />
                            <Text style={styles.userCardName} numberOfLines={1}>{item.username}</Text>
                            <TouchableOpacity style={styles.followBtn}>
                                <Text style={styles.followText}>View</Text>
                            </TouchableOpacity>
                        </TouchableOpacity>
                    )}
                />
            </View>
        )}

        {/* SECTION 2: Search Results (Users) */}
        {query.length > 0 && users.length > 0 && (
            <View style={styles.section}>
                <Text style={styles.sectionTitle}>People</Text>
                {users.map((u: any) => (
                    <TouchableOpacity 
                        key={u.id} 
                        style={styles.searchRow}
                        // @ts-ignore
                        onPress={() => navigation.navigate('UserProfile', { userId: u.id })}
                    >
                        <Image 
                            source={{ uri: u.profile_image_url ? `${API_URL}${u.profile_image_url}` : 'https://via.placeholder.com/40' }} 
                            style={styles.smallAvatar} 
                        />
                        <View>
                            <Text style={styles.searchName}>{u.username}</Text>
                            <Text style={styles.searchFull}>{u.full_name}</Text>
                        </View>
                    </TouchableOpacity>
                ))}
            </View>
        )}

        {/* SECTION 3: The Grid (IMAGES ONLY) */}
        <View style={styles.section}>
            <Text style={styles.sectionTitle}>{query ? "Visuals" : "Explore"}</Text>
            {loading ? (
                <ActivityIndicator size="large" color="#008080" style={{marginTop: 20}} />
            ) : (
                <View style={styles.gridContainer}>
                    <View style={styles.column}>
                        {posts.filter((_, i) => i % 2 === 0).map((item, index) => (
                            <View key={item.id} style={{marginBottom: 10}}>
                                {renderPostItem({ item, index: index * 2 })} 
                            </View>
                        ))}
                    </View>
                    <View style={styles.column}>
                        {posts.filter((_, i) => i % 2 !== 0).map((item, index) => (
                            <View key={item.id} style={{marginBottom: 10}}>
                                {renderPostItem({ item, index: index * 2 + 1 })}
                            </View>
                        ))}
                    </View>
                </View>
            )}
            
            {!loading && posts.length === 0 && (
                <View style={styles.empty}>
                    <Hash size={40} color="#ccc" />
                    <Text style={{color: '#999', marginTop: 10}}>No visuals found.</Text>
                </View>
            )}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  header: { paddingHorizontal: 15, paddingVertical: 10, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F5F5F5', borderRadius: 10, paddingHorizontal: 12, height: 45 },
  searchInput: { flex: 1, marginLeft: 10, fontSize: 16, color: '#333' },
  section: { marginTop: 20 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginLeft: 15, marginBottom: 15, color: '#333' },
  userCard: { width: 100, alignItems: 'center', marginLeft: 15, marginRight: 5, backgroundColor: '#fff', padding: 10, borderRadius: 12, borderWidth: 1, borderColor: '#eee', elevation: 2 },
  userAvatar: { width: 50, height: 50, borderRadius: 25, marginBottom: 8 },
  userCardName: { fontSize: 12, fontWeight: 'bold', marginBottom: 8 },
  followBtn: { backgroundColor: '#E0F2F1', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 10 },
  followText: { color: '#008080', fontSize: 10, fontWeight: 'bold' },
  searchRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f9f9f9' },
  smallAvatar: { width: 40, height: 40, borderRadius: 20, marginRight: 12 },
  searchName: { fontWeight: 'bold', fontSize: 14 },
  searchFull: { color: '#888', fontSize: 12 },
  gridContainer: { flexDirection: 'row', paddingHorizontal: 10 },
  column: { flex: 1, marginHorizontal: 5 },
  gridItem: { borderRadius: 12, overflow: 'hidden', backgroundColor: '#f0f0f0', position: 'relative' },
  gridImage: { width: '100%', height: '100%' },
  gridOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.03)' },
  empty: { alignItems: 'center', marginTop: 50 },
});