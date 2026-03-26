import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator 
} from 'react-native';
import axios from 'axios';
import { API_URL } from '../config';

interface Props {
  navigation: any;
}

export default function ForgotPasswordScreen({ navigation }: Props) {
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const validatePassword = (pwd: string) => /^(?=.*[0-9])(?=.*[a-zA-Z]).{8,}$/.test(pwd);

  const handleReset = async () => {
    if (!email) {
      Alert.alert("Missing Info", "Please enter your email.");
      return;
    }

    if (!newPassword || !confirmPassword) {
      Alert.alert("Missing Info", "Enter and confirm your new password.");
      return;
    }

    if (newPassword !== confirmPassword) {
      Alert.alert("Mismatch", "The new passwords do not match.");
      return;
    }

    if (!validatePassword(newPassword)) {
      Alert.alert("Weak Password", "Use at least 8 characters with letters and numbers.");
      return;
    }

    setLoading(true);

    try {
      await axios.post(`${API_URL}/auth/forgot-password`, {
        email: email.trim().toLowerCase(),
        new_password: newPassword,
      });

      setLoading(false);
      Alert.alert("Password Reset", "Your password has been updated. Log in with the new one.", [
        { text: "OK", onPress: () => navigation.goBack() }
      ]);
    } catch (error: any) {
      setLoading(false);
      const message = error.response?.data?.detail || "Could not reset password.";
      Alert.alert("Reset Failed", message);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.container}>
      <View style={styles.formContainer}>
        
        <Text style={styles.logo}>PuPa</Text>
        <Text style={styles.subtitle}>Reset your secret handshake</Text>
        <Text style={styles.instruction}>
          No email loop. Set a new password here and get back into your account directly.
        </Text>

        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>Quick Recovery</Text>
          <Text style={styles.infoText}>Use the email on your account, then choose a stronger password you have not used before.</Text>
        </View>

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

          <Text style={styles.label}>New Password</Text>
          <TextInput
            style={styles.input}
            placeholder="8+ chars with letters and numbers"
            value={newPassword}
            onChangeText={setNewPassword}
            autoCapitalize="none"
            secureTextEntry
          />

          <Text style={styles.label}>Confirm Password</Text>
          <TextInput
            style={styles.input}
            placeholder="Re-enter new password"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            autoCapitalize="none"
            secureTextEntry
          />
        </View>

        <TouchableOpacity style={styles.button} onPress={handleReset} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Reset Password</Text>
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
  infoCard: {
    backgroundColor: '#F7FAFA',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E4EFEF',
    padding: 16,
    marginBottom: 22,
  },
  infoTitle: { fontSize: 14, fontWeight: '700', color: '#222', marginBottom: 6 },
  infoText: { fontSize: 13, lineHeight: 19, color: '#667085' },
  inputContainer: { marginBottom: 20 },
  label: { fontSize: 14, color: '#333', marginBottom: 8, fontWeight: '600' },
  input: { backgroundColor: '#F5F5F5', borderRadius: 12, padding: 15, fontSize: 16, borderWidth: 1, borderColor: '#E0E0E0' },
  button: { backgroundColor: '#008080', padding: 18, borderRadius: 30, alignItems: 'center', marginTop: 10 },
  buttonText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  footerText: { textAlign: 'center', color: '#888', fontSize: 16 },
});
