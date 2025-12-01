import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export default function HotspotScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Hotspot Map 📍</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  text: { fontSize: 20, fontWeight: 'bold' }
});