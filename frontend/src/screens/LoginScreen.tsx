import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator 
} from 'react-native';
import axios from 'axios';

// --- CONFIG ---
// REPLACE THIS WITH YOUR LAPTOP IP!
const API_URL = 'http://10.67.94.150:8000'; 

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    // 1. Basic Validation
    if (!email || !password) {
      Alert.alert("Error", "Please fill in all fields");
      return;
    }

    // 2. Send Data to Python Backend
    try {
      setLoading(true);
      const response = await axios.post(`${API_URL}/auth/login`, {
        email: email,
        password: password
      });

      // 3. Success!
      setLoading(false);
      Alert.alert("Success", "Welcome back, " + email);
      console.log("Token:", response.data.access_token);

    } catch (error: any) {
      setLoading(false);
      const errorMessage = error.response?.data?.detail || "Login failed. Check connection.";
      Alert.alert("Login Failed", errorMessage);
    }
  };

  return (
    <KeyboardAvoidingView 
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.container}
    >
      <View style={styles.formContainer}>
        {/* HEADER */}
        <Text style={styles.logo}>PuPa</Text>
        <Text style={styles.subtitle}>Student Social Network</Text>

        {/* INPUTS */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>Email Address</Text>
          <TextInput
            style={styles.input}
            placeholder="student@college.edu"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
        </View>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            placeholder="••••••••"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
        </View>

        {/* BUTTON */}
        <TouchableOpacity style={styles.button} onPress={handleLogin} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Sign In</Text>
          )}
        </TouchableOpacity>

        <Text style={styles.footerText}>Don't have an account? Sign Up</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

// --- STYLES (The "Modern Aesthetic") ---
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff', // White background (Clean)
    justifyContent: 'center',
    padding: 20,
  },
  formContainer: {
    width: '100%',
    maxWidth: 400, // Keeps it nice on Web/Tablets
    alignSelf: 'center',
  },
  logo: {
    fontSize: 40,
    fontWeight: 'bold',
    color: '#008080', // PuPa Teal
    textAlign: 'center',
    marginBottom: 5,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 40,
  },
  inputContainer: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    color: '#333',
    marginBottom: 8,
    fontWeight: '600',
  },
  input: {
    backgroundColor: '#F5F5F5', // Soft gray input background
    borderRadius: 12, // Rounded corners
    padding: 15,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  button: {
    backgroundColor: '#008080', // PuPa Teal
    padding: 18,
    borderRadius: 30, // Fully rounded button
    alignItems: 'center',
    marginTop: 10,
    shadowColor: '#008080',
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 5,
  },
  buttonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  footerText: {
    marginTop: 20,
    textAlign: 'center',
    color: '#888',
  },
});