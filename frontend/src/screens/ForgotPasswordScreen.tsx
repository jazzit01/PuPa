import { sizes } from '../design/tokens';
import { space, radius, typography } from '../design/tokens';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { SafeAreaView, Text, TextInput, TouchableOpacity } from '../design/primitives';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import axios from 'axios';
import { API_URL } from '../config';

export default function ForgotPasswordScreen({ navigation }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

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
  return <SafeAreaView><KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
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
      {busy && <ActivityIndicator color={colors.accent} />}
      <Text accessibilityLiveRegion="polite" style={styles.help}>{message}</Text>
      <TouchableOpacity accessibilityRole="button" onPress={() => navigation.goBack()}><Text style={styles.link}>Back to login</Text></TouchableOpacity>
    </ScrollView>
  </KeyboardAvoidingView></SafeAreaView>;
}
const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface }, content: { flexGrow: 1, justifyContent: 'center', padding: space.xl },
  brand: { fontSize: typography.brand.fontSize, fontWeight: '700', color: colors.accent, marginBottom: space.lg }, title: { fontSize: typography.brand.fontSize, fontWeight: '700' },
  help: { fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.muted, marginVertical: space.gutter }, label: { fontSize: typography.label.fontSize, fontWeight: '600', marginTop: space.md },
  input: { borderWidth: 1, borderColor: colors.control, borderRadius: radius.control, padding: space.gutter, marginVertical: space.md, fontSize: typography.body.fontSize },
  button: { minHeight: sizes.submit, backgroundColor: colors.accent, borderRadius: radius.control, padding: space.gutter, marginVertical: space.sm }, buttonText: { color: colors.onAccent, textAlign: 'center', fontWeight: '700' },
  link: { color: colors.link, textAlign: 'center', fontWeight: '700', padding: space.gutter },
});
