import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  SafeAreaView, FlatList, Image, ActivityIndicator, Platform 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
<<<<<<< HEAD
import { useNavigation } from '@react-navigation/native'; // <--- 1. Import Navigation Hook
import { API_URL } from '../config'; 

export default function ExploreScreen() {
  const [query, setQuery] = useState('');
=======
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';

export default function ExploreScreen({ navigation }: any) {
  const { userToken } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
>>>>>>> 7485fa343b1a9a2a1101c9617c5760f618e37cc7
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Auto-search when user stops typing
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (searchQuery.length > 1) {
        handleSearch();
      } else {
        setResults([]);
      }
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  const handleSearch = async () => {
    setLoading(true);
    try {
      const response = await axios.get(`${API_URL}/users/search/${searchQuery}`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setResults(response.data);
    } catch (error) {
      console.log("Search error", error);
    } finally {
      setLoading(false);
    }
  };

  const renderItem = ({ item }: { item: any }) => (
    <TouchableOpacity 
      style={styles.userCard} 
      onPress={() => navigation.navigate('UserProfile', { userId: item.id })}
    >
      {/* AVATAR */}
      <View style={styles.avatarContainer}>
        {item.profile_image_url ? (
          <Image 
            source={{ uri: `${API_URL}${item.profile_image_url}` }} 
            style={styles.avatarImage} 
          />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Text style={styles.avatarText}>
              {(item.username || "?").charAt(0).toUpperCase()}
            </Text>
          </View>
        )}
      </View>

      <View style={{flex: 1}}>
         <Text style={styles.username}>@{item.username}</Text>
         <Text style={styles.fullname}>{item.full_name}</Text>
         <Text style={styles.type}>
            {item.type === 'partner' ? 'Business Partner' : 'Student'}
         </Text>
      </View>
      
      <Ionicons name="chevron-forward" size={20} color="#ccc" />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* SEARCH BAR */}
      <View style={styles.header}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={20} color="#666" style={{marginRight: 10}} />
          <TextInput 
            placeholder="Search students, cafes, colleges..." 
            style={styles.input}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color="#999" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* RESULTS */}
      <View style={styles.content}>
        {loading ? (
            <ActivityIndicator size="small" color="#008080" style={{marginTop: 20}} />
        ) : (
            <FlatList 
                data={results}
                keyExtractor={(item) => item.id.toString()}
                renderItem={renderItem}
                ListEmptyComponent={
                    searchQuery.length > 0 ? (
                        <Text style={styles.emptyText}>No users found.</Text>
                    ) : (
                        <View style={styles.placeholderContainer}>
                            <Ionicons name="people-outline" size={60} color="#ddd" />
                            <Text style={styles.placeholderText}>Find your friends & partners</Text>
                        </View>
                    )
                }
            />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  header: { padding: 15, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  searchBar: { 
    flexDirection: 'row', 
    backgroundColor: '#f5f5f5', 
    padding: 10, 
    borderRadius: 10, 
    alignItems: 'center' 
  },
  input: { flex: 1, fontSize: 16 },
  content: { flex: 1 },
  
  userCard: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    padding: 15, 
    borderBottomWidth: 1, 
    borderBottomColor: '#f9f9f9' 
  },
  
  // Avatar Styles
  avatarContainer: { marginRight: 15 },
  avatarImage: { width: 50, height: 50, borderRadius: 25 },
  avatarPlaceholder: { 
    width: 50, 
    height: 50, 
    borderRadius: 25, 
    backgroundColor: '#E0F2F1', 
    justifyContent: 'center', 
    alignItems: 'center' 
  },
  avatarText: { fontSize: 20, color: '#008080', fontWeight: 'bold' },

  username: { fontWeight: 'bold', fontSize: 16, color: '#333' },
  fullname: { fontSize: 14, color: '#666' },
  
  // The missing style from before
  type: {
    fontSize: 12,
    color: '#008080',
    marginTop: 2,
    fontWeight: '600'
  },

  emptyText: { textAlign: 'center', marginTop: 20, color: '#999' },
  placeholderContainer: { alignItems: 'center', marginTop: 100 },
  placeholderText: { color: '#ccc', fontSize: 16, marginTop: 10 }
});