import { sizes, space, radius, typography } from '../design/tokens';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { SafeAreaView, Text, TextInput, TouchableOpacity } from '../design/primitives';
import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, KeyboardAvoidingView, Platform } from 'react-native';
import { authClient, authErrorMessage, retryAuthOnce } from '../api/auth';
import { useAuth } from '../context/AuthContext';
import { API_CONFIGURED, API_HOST, API_URL } from '../config';

// Fix: Remove onNavigate, only accept navigation
interface Props {
  navigation: any;
}

export default function LoginScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const submitting = useRef(false);

  const { login } = useAuth();

  const canSubmit = identifier.trim().length > 0 && password.length > 0;
  const handleLogin = async () => {
    if (submitting.current || !canSubmit) return;
    if (!API_CONFIGURED) {
      setErrorMessage('The API address is invalid. Check the app configuration.');
      return;
    }
    const cleanIdentifier = identifier.trim().replace(/^@(?=[a-z0-9_.]+$)/i, '');

    submitting.current = true;
    setLoading(true);
    setErrorMessage('');

    try {
      // 2. Correct Backend Format (FormData for OAuth2)
      const formData = new URLSearchParams();
      formData.append('username', cleanIdentifier);
      formData.append('password', password);

      const response = await retryAuthOnce(() => authClient.post(`${API_URL}/auth/token`, formData.toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      }));
      await login(response.data.access_token, response.data.user);
    } catch (error) {
      setErrorMessage(authErrorMessage(error, 'Couldn’t sign in. Try again.'));
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <SafeAreaView><KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.container}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: space.lg }}><View style={styles.formContainer}>
        <Text accessibilityRole="header" style={styles.logo}>WSON<Text style={{ color: colors.link }}>.</Text></Text>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Username or Email</Text>
          <TextInput
            style={styles.input}
            placeholder="Username or email" autoComplete="username"
            placeholderTextColor={colors.muted}
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none" autoCorrect={false}
          />
        </View>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor={colors.muted}
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={() => void handleLogin()}
            autoComplete="current-password" secureTextEntry
          />
        </View>

        <TouchableOpacity
          onPress={() => navigation.navigate('ForgotPassword')} // Assuming you have this screen, or remove if not
          style={{ alignSelf: 'flex-end', marginBottom: space.lg }}
        >
          <Text style={{ color: colors.link, fontWeight: '600' }}>
            Forgot password?
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.button} onPress={handleLogin} disabled={loading || !canSubmit} accessibilityState={{ busy: loading }}>
          {loading ? (
            <Text accessibilityLiveRegion="polite" style={styles.buttonText}>Connecting to server...</Text>
          ) : (
            <Text style={styles.buttonText}>Sign in</Text>
          )}
        </TouchableOpacity>

        {!!errorMessage && <Text accessibilityRole="alert" style={styles.error}>{errorMessage}</Text>}

        {/* Fix: Use navigation.navigate instead of onNavigate */}
        <TouchableOpacity onPress={() => navigation.navigate('Signup')} style={{ marginTop: space.lg }}>
          <Text style={styles.footerText}>
            New here? <Text style={{color: colors.link, fontWeight: 'bold'}}>Create an account</Text>
          </Text>
        </TouchableOpacity>
        <Text style={styles.apiHost} testID="login-api-host">
          {API_CONFIGURED ? `API · ${API_HOST}` : `API · ${API_HOST} · not configured`}
        </Text>
      </View>
      </ScrollView>
    </KeyboardAvoidingView></SafeAreaView>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, justifyContent: 'center', padding: space.lg },
  formContainer: { width: '100%', maxWidth: sizes.formWidth, alignSelf: 'center' },
  logo: { fontSize: 58, lineHeight: 64, letterSpacing: -3, fontWeight: '900', color: colors.text, marginBottom: space.xl },
  inputContainer: { marginBottom: space.lg },
  label: { fontSize: typography.label.fontSize, color: colors.text, marginBottom: space.sm, fontWeight: '600' },
  input: { backgroundColor: colors.raised, borderRadius: 18, padding: space.gutter, fontSize: typography.body.fontSize, borderWidth: 1, borderColor: colors.control },
  button: { minHeight: sizes.submit, backgroundColor: colors.accent, padding: space.gutter, borderRadius: radius.round, alignItems: 'center', marginTop: space.sm },
  buttonText: { color: colors.onAccent, fontSize: typography.body.fontSize, fontWeight: '600' },
  error: { ...typography.label, color: colors.danger, textAlign: 'center', marginTop: space.sm },
  apiHost: { ...typography.caption, color: colors.muted, textAlign: 'center', marginTop: space.lg },
  footerText: { textAlign: 'center', color: colors.muted, fontSize: typography.body.fontSize },
});
