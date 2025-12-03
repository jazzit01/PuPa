import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator 
} from 'react-native';
import axios from 'axios';
import { useAuth } from '../context/AuthContext'; 

// ⚠️ REPLACE WITH YOUR LAPTOP IP
const API_URL = 'http://10.67.94.150:8000'; 

interface Props {
  onNavigate: (screen: 'login' | 'signup') => void;
  navigation: any; 
}

export default function LoginScreen({ onNavigate, navigation }: Props) {
  const [identifier, setIdentifier] = useState(''); // Renamed from email to identifier (covers both)
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  
  const { login } = useAuth(); 

  const handleLogin = async () => {
    if (!identifier || !password) {
      Alert.alert("Hold up!", "Need your username/email and password.");
      return;
    }

    try {
      setLoading(true);
      
      // Send 'identifier' instead of 'email' to match our backend update
      const response = await axios.post(`${API_URL}/auth/login`, {
        identifier: identifier, 
        password: password
      });

      setLoading(false);
      
      // Create user info object from response
      const userInfo = {
        user_id: response.data.user_id,
        username: response.data.username
      };

      // Login success -> Context saves token -> App switches to Home
      login(response.data.access_token, userInfo);

    } catch (error: any) {
      setLoading(false);
      
      // --- CRASH FIX: ROBUST ERROR HANDLING ---
      let msg = "Login Failed";
      const detail = error.response?.data?.detail;

      if (detail) {
        if (Array.isArray(detail)) {
          // If backend sends a list of errors, take the first one
          msg = detail[0]?.msg || "Invalid data";
        } else if (typeof detail === 'string') {
          // If backend sends a simple text error
          msg = detail;
        } else {
          msg = JSON.stringify(detail);
        }
      }
      
      Alert.alert("Oof...", msg);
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
        <Text style={styles.subtitle}>The Student Network</Text>

        {/* INPUTS */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>Username or Email</Text>
          <TextInput
            style={styles.input}
            placeholder="@username or email 📧" // <--- UPDATED PLACEHOLDER
            placeholderTextColor="#999"
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none"
            // Removed keyboardType="email-address" so @ symbol is easier to find
          />
        </View>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            placeholder="The secret handshake 🤫" // Kept this one as requested
            placeholderTextColor="#999"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
        </View>

        {/* FORGOT PASSWORD LINK */}
        <TouchableOpacity 
          onPress={() => navigation.navigate('ForgotPassword')} 
          style={{ alignSelf: 'flex-end', marginBottom: 20 }}
        >
          <Text style={{ color: '#008080', fontWeight: '600' }}>
            Forgot the handshake? 💀
          </Text>
        </TouchableOpacity>

        {/* LOGIN BUTTON */}
        <TouchableOpacity style={styles.button} onPress={handleLogin} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Let's Go 🚀</Text>
          )}
        </TouchableOpacity>

        {/* FOOTER */}
        <TouchableOpacity onPress={() => onNavigate('signup')} style={{ marginTop: 20 }}>
          <Text style={styles.footerText}>
            New here? <Text style={{color: '#008080', fontWeight: 'bold'}}>Join the vibe</Text>
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', justifyContent: 'center', padding: 20 },
  formContainer: { width: '100%', maxWidth: 400, alignSelf: 'center' },
  logo: { fontSize: 40, fontWeight: 'bold', color: '#008080', textAlign: 'center', marginBottom: 5 },
  subtitle: { fontSize: 16, color: '#666', textAlign: 'center', marginBottom: 40 },
  inputContainer: { marginBottom: 20 },
  label: { fontSize: 14, color: '#333', marginBottom: 8, fontWeight: '600' },
  input: { backgroundColor: '#F5F5F5', borderRadius: 12, padding: 15, fontSize: 16, borderWidth: 1, borderColor: '#E0E0E0' },
  button: { backgroundColor: '#008080', padding: 18, borderRadius: 30, alignItems: 'center', marginTop: 10, shadowColor: '#008080', shadowOpacity: 0.3, shadowOffset: { width: 0, height: 4 }, shadowRadius: 10, elevation: 5 },
  buttonText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  footerText: { textAlign: 'center', color: '#888', fontSize: 16 },
});