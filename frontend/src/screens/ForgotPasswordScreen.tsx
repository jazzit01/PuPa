import React, { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity } from 'react-native';
import axios from 'axios';
import { API_URL } from '../config';

export default function ForgotPasswordScreen({ navigation }: any) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [requested, setRequested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const requestCode = async () => {
    if (busy || !email.trim()) return;
    setBusy(true); setMessage('');
    try {
      const result = await axios.post(`${API_URL}/auth/forgot-password`, { email: email.trim() });
      setMessage(result.data.message); setRequested(true);
    } catch (error: any) {
      setMessage(typeof error.response?.data?.detail === 'string' ? error.response.data.detail : 'Could not request recovery. Please try again later.');
    } finally { setBusy(false); }
  };
  const reset = async () => {
    if (busy) return;
    if (!code.trim() || password !== confirm || password.length < 8) {
      setMessage('Enter the emailed code and matching passwords of at least eight characters.'); return;
    }
    setBusy(true); setMessage('');
    try {
      await axios.post(`${API_URL}/auth/reset-password`, { token: code.trim(), new_password: password });
      setCode(''); setPassword(''); setConfirm('');
      Alert.alert('Password updated', 'All existing sessions have been signed out. Log in with your new password.', [{ text: 'Log in', onPress: () => navigation.goBack() }]);
    } catch (error: any) {
      setMessage(typeof error.response?.data?.detail === 'string' ? error.response.data.detail : 'Could not reset password. Check the code and try again.');
    } finally { setBusy(false); }
  };
  return <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.brand}>WSON</Text><Text style={styles.title}>Recover your account</Text>
      <Text style={styles.help}>We will email a single-use code. It expires in 15 minutes. Never share it.</Text>
      <Text style={styles.label}>Account email</Text><TextInput accessibilityLabel="Account email" style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <TouchableOpacity accessibilityRole="button" style={styles.button} disabled={busy} onPress={requestCode}><Text style={styles.buttonText}>{requested ? 'Request another code' : 'Email recovery code'}</Text></TouchableOpacity>
      {requested && <>
        <Text style={styles.label}>Recovery code</Text><TextInput accessibilityLabel="Recovery code" style={styles.input} value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} />
        <Text style={styles.label}>New password</Text><TextInput accessibilityLabel="New password" style={styles.input} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
        <Text style={styles.label}>Confirm password</Text><TextInput accessibilityLabel="Confirm password" style={styles.input} value={confirm} onChangeText={setConfirm} secureTextEntry autoCapitalize="none" />
        <TouchableOpacity accessibilityRole="button" style={styles.button} disabled={busy} onPress={reset}><Text style={styles.buttonText}>Set new password</Text></TouchableOpacity>
      </>}
      {busy && <ActivityIndicator color="#008080" />}
      <Text accessibilityLiveRegion="polite" style={styles.help}>{message}</Text>
      <TouchableOpacity accessibilityRole="button" onPress={() => navigation.goBack()}><Text style={styles.link}>Back to login</Text></TouchableOpacity>
    </ScrollView>
  </KeyboardAvoidingView>;
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' }, content: { flexGrow: 1, justifyContent: 'center', padding: 28 },
  brand: { fontSize: 34, fontWeight: '900', color: '#008080', marginBottom: 20 }, title: { fontSize: 24, fontWeight: '700' },
  help: { fontSize: 15, lineHeight: 22, color: '#516466', marginVertical: 18 }, label: { fontSize: 14, fontWeight: '600', marginTop: 12 },
  input: { borderWidth: 1, borderColor: '#c9d9d7', borderRadius: 10, padding: 14, marginVertical: 10, fontSize: 16 },
  button: { backgroundColor: '#008080', borderRadius: 10, padding: 16, marginVertical: 8 }, buttonText: { color: '#fff', textAlign: 'center', fontWeight: '700' },
  link: { color: '#008080', textAlign: 'center', fontWeight: '700', padding: 16 },
});
