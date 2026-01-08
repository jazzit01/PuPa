import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView, 
  ScrollView, Platform, Alert, TextInput, ActivityIndicator 
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { API_URL } from '../config';

export default function SettingsScreen({ navigation }: any) {
  const { logout, userToken } = useAuth();
  
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);

  // --- PASSWORD VALIDATION LOGIC ---
  const validatePassword = (pwd: string) => {
    const regex = /^(?=.*[0-9])(?=.*[a-zA-Z]).{8,}$/;
    return regex.test(pwd);
  };

  const handleChangePassword = async () => {
    if (!oldPassword || !newPassword) {
      Alert.alert("Missing Fields", "Please fill in both password fields.");
      return;
    }

    // 1. Check if same
    if (oldPassword === newPassword) {
        Alert.alert("Invalid", "New password cannot be the same as the old one.");
        return;
    }

    // 2. Check Complexity
    if (!validatePassword(newPassword)) {
        Alert.alert("Weak Password", "New password must be 8+ chars with letters and numbers.");
        return;
    }

    setLoading(true);
    try {
      await axios.put(`${API_URL}/users/password`, 
        { old_password: oldPassword, new_password: newPassword },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
      Alert.alert("Success", "Password changed! Please login again.");
      logout(); // Force logout for security
    } catch (error: any) {
      const msg = error.response?.data?.detail || "Failed to update password";
      Alert.alert("Error", msg);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      "Delete Account?",
      "This action is permanent. All your posts and data will be lost forever.",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Delete Forever", 
          style: "destructive", 
          onPress: async () => {
            try {
              await axios.delete(`${API_URL}/users/me`, {
                headers: { Authorization: `Bearer ${userToken}` }
              });
              logout();
              Alert.alert("Goodbye", "Your account has been deleted.");
            } catch (e) {
              Alert.alert("Error", "Could not delete account.");
            }
          }
        }
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Settings</Text>
        <View style={{width: 24}} /> 
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        
        <Text style={styles.sectionHeader}>Security</Text>
        <View style={styles.card}>
          <Text style={styles.label}>Change Password</Text>
          <TextInput 
            style={styles.input} 
            placeholder="Current Password" 
            secureTextEntry 
            value={oldPassword}
            onChangeText={setOldPassword}
          />
          <TextInput 
            style={styles.input} 
            placeholder="New Password (8+ chars)" 
            secureTextEntry 
            value={newPassword}
            onChangeText={setNewPassword}
          />
          <TouchableOpacity style={styles.btn} onPress={handleChangePassword} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Update Password</Text>}
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionHeader}>About</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Version</Text>
            <Text style={styles.rowValue}>1.0.0 (Beta)</Text>
          </View>
          <View style={[styles.row, {borderBottomWidth: 0}]}>
            <Text style={styles.rowLabel}>Terms of Service</Text>
            <Ionicons name="chevron-forward" size={20} color="#ccc" />
          </View>
        </View>

        <Text style={styles.sectionHeader}>Danger Zone</Text>
        <View style={[styles.card, {borderColor: 'red', borderWidth: 1}]}>
          <TouchableOpacity style={styles.dangerBtn} onPress={handleDeleteAccount}>
            <Ionicons name="trash-outline" size={20} color="red" />
            <Text style={styles.dangerText}>Delete Account</Text>
          </TouchableOpacity>
        </View>

        <View style={{height: 50}} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f8f8', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  navBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 15, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#eee' },
  navTitle: { fontSize: 18, fontWeight: 'bold' },
  content: { padding: 20 },
  sectionHeader: { fontSize: 14, fontWeight: 'bold', color: '#666', marginBottom: 10, marginTop: 10, textTransform: 'uppercase' },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 15, marginBottom: 15, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 5, elevation: 2 },
  label: { fontSize: 14, fontWeight: '600', marginBottom: 10 },
  input: { backgroundColor: '#f9f9f9', padding: 12, borderRadius: 8, marginBottom: 10, borderWidth: 1, borderColor: '#eee' },
  btn: { backgroundColor: '#008080', padding: 12, borderRadius: 8, alignItems: 'center', marginTop: 5 },
  btnText: { color: '#fff', fontWeight: 'bold' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  rowLabel: { fontSize: 16 },
  rowValue: { fontSize: 16, color: '#888' },
  dangerBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  dangerText: { color: 'red', fontWeight: 'bold', marginLeft: 10 },
});