import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView } from 'react-native';
import { useAuth } from '../context/AuthContext'; // <--- 1. Get the Remote Control

export default function HomeScreen() {
  
  // 2. Grab the logout function from the hook
  const { logout } = useAuth();

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>PuPa</Text>
        
        {/* 3. Call logout when clicked */}
        <TouchableOpacity onPress={logout} style={styles.logoutBtn}>
          <Text style={styles.logoutText}>Log Out ✌️</Text>
        </TouchableOpacity>
      </View>

      {/* FEED CONTENT */}
      <View style={styles.content}>
        <Text style={styles.welcomeText}>Welcome to the Feed! 📱</Text>
        <Text style={styles.subText}>
          (You are now logged in permanently.)
        </Text>
        <Text style={styles.subText}>
          (Close the app and open it again to test!)
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
    marginTop: 30, // Safe area for Android
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#008080',
  },
  logoutBtn: {
    backgroundColor: '#f0f2f5',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
  },
  logoutText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#333',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  welcomeText: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  subText: {
    fontSize: 16,
    color: '#888',
    textAlign: 'center',
    marginBottom: 5,
  },
});