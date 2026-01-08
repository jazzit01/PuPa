import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator 
} from 'react-native';
import axios from 'axios';
import { useAuth } from '../context/AuthContext'; 
<<<<<<< HEAD
import { API_URL } from '../config';
=======
import { API_URL } from '../config'; // <--- 1. Using Central Config
>>>>>>> 7485fa343b1a9a2a1101c9617c5760f618e37cc7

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
    const cleanIdentifier = identifier.trim();
    
    if (cleanIdentifier.includes(" ")) {
      Alert.alert("Invalid Format", "Usernames and Emails cannot contain spaces.");
      return;
    }

    if (!cleanIdentifier || !password) {
      Alert.alert("Hold up!", "Need your username/email and password.");
      return;
    }

    setLoading(true);

    try {
      // 2. Correct Backend Format (FormData for OAuth2)
      const formData = new URLSearchParams();
      formData.append('username', cleanIdentifier);
      formData.append('password', password);
      
      const response = await axios.post(`${API_URL}/auth/token`, formData.toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
      });

      setLoading(false);
      await login(response.data.access_token, response.data.user);

    } catch (error: any) {
      setLoading(false);
      let msg = "Login Failed";
      
      // Handle different error structures
      if (error.response) {
          const detail = error.response.data?.detail;
          if (Array.isArray(detail)) {
            msg = detail[0]?.msg || "Invalid data";
          } else if (typeof detail === 'string') {
            msg = detail;
          }
      } else if (error.message) {
          msg = "Network Error. Check your connection.";
      }
      
      // 3. Refresh Logic: Clear password on OK
      Alert.alert("Oof...", msg, [
        { 
          text: "OK", 
          onPress: () => {
            setPassword(''); // Clear password so they can re-type immediately
            setLoading(false);
          } 
        }
      ]);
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
            placeholder="@username or email 📧" // <--- Gen Z preserved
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
            placeholder="The secret handshake 🤫" // <--- Gen Z preserved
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