import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator 
} from 'react-native';
import axios from 'axios';
import { useAuth } from '../context/AuthContext'; 

// ⚠️ IMPORTANT: CHANGE THIS TO YOUR LAPTOP IP!
const API_URL = 'http://10.67.94.150:8000'; 

interface Props {
  onNavigate: (screen: 'login' | 'signup') => void;
  navigation: any; 
}

export default function LoginScreen({ onNavigate, navigation }: Props) {
  const [identifier, setIdentifier] = useState(''); 
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  
  const { login } = useAuth(); 

  const handleLogin = async () => {
    // 1. Auto-Clean Input (Remove spaces from start/end)
    const cleanIdentifier = identifier.trim();
    
    // 2. Check for spaces in the middle
    if (cleanIdentifier.includes(" ")) {
      Alert.alert("Invalid Format", "Usernames and Emails cannot contain spaces.");
      return;
    }

    if (!cleanIdentifier || !password) {
      Alert.alert("Hold up!", "Need your username/email and password.");
      return;
    }

    try {
      setLoading(true);
      
      const response = await axios.post(`${API_URL}/auth/login`, {
        identifier: cleanIdentifier, 
        password: password
      });

      setLoading(false);
      
      const userInfo = {
        user_id: response.data.user_id,
        username: response.data.username
      };

      login(response.data.access_token, userInfo);

    } catch (error: any) {
      setLoading(false);
      let msg = "Login Failed";
      const detail = error.response?.data?.detail;

      if (detail) {
        if (Array.isArray(detail)) {
          msg = detail[0]?.msg || "Invalid data";
        } else if (typeof detail === 'string') {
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
        <Text style={styles.logo}>PuPa</Text>
        <Text style={styles.subtitle}>The Student Network</Text>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Username or Email</Text>
          <TextInput
            style={styles.input}
            placeholder="@username or email 📧"
            placeholderTextColor="#999"
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none"
          />
        </View>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            placeholder="The secret handshake 🤫"
            placeholderTextColor="#999"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
        </View>

        <TouchableOpacity 
          onPress={() => navigation.navigate('ForgotPassword')} 
          style={{ alignSelf: 'flex-end', marginBottom: 20 }}
        >
          <Text style={{ color: '#008080', fontWeight: '600' }}>
            Forgot the handshake? 💀
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.button} onPress={handleLogin} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Let's Go 🚀</Text>
          )}
        </TouchableOpacity>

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