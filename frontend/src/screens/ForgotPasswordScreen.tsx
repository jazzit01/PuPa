import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator 
} from 'react-native';

interface Props {
  navigation: any;
}

export default function ForgotPasswordScreen({ navigation }: Props) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);

  const handleReset = async () => {
    if (!email) {
      Alert.alert("Missing Info", "Please enter your email.");
      return;
    }

    setLoading(true);
    
    // SIMULATION: In the real world, this calls axios.post('/auth/forgot-password')
    // We are simulating a network delay for now.
    setTimeout(() => {
      setLoading(false);
      Alert.alert("Rescue Link Sent 🚑", "Check your email inbox (and spam) for the reset link.");
      navigation.goBack(); // Go back to Login
    }, 2000);
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.container}>
      <View style={styles.formContainer}>
        
        <Text style={styles.logo}>PuPa</Text>
        <Text style={styles.subtitle}>Forgot the secret handshake? 💀</Text>
        <Text style={styles.instruction}>
          Enter your email and we'll send you a link to get back in.
        </Text>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            placeholder="name@example.com"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
        </View>

        <TouchableOpacity style={styles.button} onPress={handleReset} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Send Rescue Link 🚑</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginTop: 20 }}>
          <Text style={styles.footerText}>
            Remembered it? <Text style={{color: '#008080', fontWeight: 'bold'}}>Login</Text>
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
  subtitle: { fontSize: 18, color: '#333', textAlign: 'center', marginBottom: 10, fontWeight: '600' },
  instruction: { fontSize: 14, color: '#666', textAlign: 'center', marginBottom: 30, lineHeight: 20 },
  inputContainer: { marginBottom: 20 },
  label: { fontSize: 14, color: '#333', marginBottom: 8, fontWeight: '600' },
  input: { backgroundColor: '#F5F5F5', borderRadius: 12, padding: 15, fontSize: 16, borderWidth: 1, borderColor: '#E0E0E0' },
  button: { backgroundColor: '#008080', padding: 18, borderRadius: 30, alignItems: 'center', marginTop: 10 },
  buttonText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  footerText: { textAlign: 'center', color: '#888', fontSize: 16 },
});