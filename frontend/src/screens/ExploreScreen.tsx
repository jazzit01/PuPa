import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  SafeAreaView, FlatList, ActivityIndicator, Platform 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';

// ⚠️ REPLACE WITH YOUR LAPTOP IP
const API_URL = 'http://10.67.94.150:8000'; 

export default function ExploreScreen() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // --- SEARCH LOGIC (Debounced) ---
  useEffect(() => {
    if (!query) {
      setResults([]); // Clear results if box is empty
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      setLoading(true);
      try {
        const response = await axios.get(`${API_URL}/users/search/${query}`);
        setResults(response.data);
      } catch (error) {
        console.log("Search error:", error);
      }
      setLoading(false);
    }, 500); // Wait 500ms after typing stops

    return () => clearTimeout(delayDebounceFn);
  }, [query]);

  // --- RENDER EACH USER ---
  const renderItem = ({ item }: { item: any }) => (
    <TouchableOpacity style={styles.userCard}>
      {/* Avatar Circle */}
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{item.username.charAt(0).toUpperCase()}</Text>
      </View>
      
      {/* Info */}
      <View style={styles.userInfo}>
        <Text style={styles.username}>@{item.username}</Text>
        <Text style={styles.fullName}>{item.full_name}</Text>
      </View>

      {/* Type Badge */}
      {item.type === 'partner' && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>Partner</Text>
        </View>
      )}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      
      {/* SEARCH BAR */}
      <View style={styles.header}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={20} color="#999" />
          <TextInput 
            style={styles.input}
            placeholder="Search users, partners..."
            placeholderTextColor="#999"
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoFocus={false}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={20} color="#999" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* RESULTS LIST */}
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator size="large" color="#008080" style={{marginTop: 50}} />
        ) : (
          <FlatList
            data={results}
            keyExtractor={(item) => item.id.toString()}
            renderItem={renderItem}
            ListEmptyComponent={
              query.length > 0 ? (
                <Text style={styles.emptyText}>No users found 🕵️</Text>
              ) : (
                <View style={styles.placeholderContainer}>
                  <Ionicons name="people-outline" size={60} color="#eee" />
                  <Text style={styles.emptyText}>Find your squad</Text>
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
  container: {
    flex: 1,
    backgroundColor: '#fff',
    paddingTop: Platform.OS === 'android' ? 40 : 0, 
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    paddingHorizontal: 15,
    height: 45,
    borderRadius: 25,
  },
  input: {
    flex: 1,
    marginLeft: 10,
    fontSize: 16,
    color: '#333',
  },
  content: {
    flex: 1,
  },
  
  // User Card Styles
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f9f9f9',
  },
  avatar: {
    width: 50, height: 50, borderRadius: 25,
    backgroundColor: '#e0f2f1',
    justifyContent: 'center', alignItems: 'center',
    marginRight: 15,
  },
  avatarText: { fontSize: 20, fontWeight: 'bold', color: '#008080' },
  userInfo: { flex: 1 },
  username: { fontSize: 16, fontWeight: 'bold', color: '#333' },
  fullName: { fontSize: 14, color: '#666' },
  
  // Badge
  badge: {
    backgroundColor: '#008080',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },

  // Empty State
  placeholderContainer: {
    alignItems: 'center',
    marginTop: 100,
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 20,
    fontSize: 16,
    color: '#999',
    fontWeight: '500',
  },
});