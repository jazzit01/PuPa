import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView } from 'react-native';

// Navigation Prop Type
interface Props {
  navigation: any;
}

export default function HomeScreen({ navigation }: Props) {
  
  const handleLogout = () => {
    // In the future, we will clear the token here
    navigation.reset({
      index: 0,
      routes: [{ name: 'Login' }],
    });
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>PuPa</Text>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
          <Text style={styles.logoutText}>Log Out ✌️</Text>
        </TouchableOpacity>
      </View>

      {/* FEED CONTENT */}
      <View style={styles.content}>
        <Text style={styles.welcomeText}>Welcome to the Feed! 📱</Text>
        <Text style={styles.subText}>
          (Hotspots and College Drama coming soon...)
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
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#008080',
  },
  logoutBtn: {
    backgroundColor: '#f0f2f5',
    padding: 8,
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
  },
});