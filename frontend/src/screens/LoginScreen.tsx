import { sizes, space, radius, typography } from '../design/tokens';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { SafeAreaView, Text, TextInput, TouchableOpacity } from '../design/primitives';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View, KeyboardAvoidingView, Platform, Alert, ActivityIndicator } from 'react-native';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';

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
    <SafeAreaView><KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.container}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: space.lg }}><View style={styles.formContainer}>
        <Text style={styles.logo}>WSON</Text>
        <Text style={styles.subtitle}>Your campus. What's on.</Text>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Username or Email</Text>
          <TextInput
            style={styles.input}
            placeholder="Username or email" autoComplete="username"
            placeholderTextColor={colors.muted}
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none"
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

        <TouchableOpacity style={styles.button} onPress={handleLogin} disabled={loading}>
          {loading ? (
            <ActivityIndicator color={colors.onAccent} />
          ) : (
            <Text style={styles.buttonText}>Sign in</Text>
          )}
        </TouchableOpacity>

        {/* Fix: Use navigation.navigate instead of onNavigate */}
        <TouchableOpacity onPress={() => navigation.navigate('Signup')} style={{ marginTop: space.lg }}>
          <Text style={styles.footerText}>
            New here? <Text style={{color: colors.link, fontWeight: 'bold'}}>Create an account</Text>
          </Text>
        </TouchableOpacity>
      </View>
      </ScrollView>
    </KeyboardAvoidingView></SafeAreaView>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, justifyContent: 'center', padding: space.lg },
  formContainer: { width: '100%', maxWidth: sizes.formWidth, alignSelf: 'center' },
  logo: { fontSize: typography.initials.fontSize, fontWeight: '700', color: colors.accent, marginBottom: space.sm },
  subtitle: { fontSize: typography.section.fontSize, lineHeight: typography.heading.lineHeight, color: colors.muted, marginBottom: space.xl },
  inputContainer: { marginBottom: space.lg },
  label: { fontSize: typography.label.fontSize, color: colors.text, marginBottom: space.sm, fontWeight: '600' },
  input: { backgroundColor: colors.surface, borderRadius: radius.control, padding: space.gutter, fontSize: typography.body.fontSize, borderWidth: 1, borderColor: colors.control },
  button: { minHeight: sizes.submit, backgroundColor: colors.accent, padding: space.gutter, borderRadius: radius.control, alignItems: 'center', marginTop: space.sm },
  buttonText: { color: colors.onAccent, fontSize: typography.body.fontSize, fontWeight: '600' },
  footerText: { textAlign: 'center', color: colors.muted, fontSize: typography.body.fontSize },
});
