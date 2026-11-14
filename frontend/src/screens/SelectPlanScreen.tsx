import { sizes, space, radius, typography } from '../design/tokens';
import { ScreenHeader } from '../design/primitives';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TouchableOpacity, SafeAreaView } from '../design/primitives';
import React, { useState } from 'react';
import { StyleSheet, View, ActivityIndicator, Alert, ScrollView, Platform } from 'react-native';
import { Icon as Ionicons } from '../design/Icon';
import axios from 'axios';
import { API_URL } from '../config';

export default function SelectPlanScreen({ route, navigation }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const { signupData } = route.params;

  const [loading, setLoading] = useState(false);

  const handleCompleteSignup = async () => {
    setLoading(true);
    try {
      const finalPayload = {
        ...signupData,
        selected_plan: 'free_tier'
      };

      await axios.post(`${API_URL}/auth/signup`, finalPayload);

      setLoading(false);
      Alert.alert("Welcome Partner! 🎉", "Your account is live. Please login.");
      navigation.reset({
        index: 0,
        routes: [{ name: 'Login' }],
      });

    } catch (error: any) {
      setLoading(false);
      const msg = error.response?.data?.detail || "Signup Failed";
      Alert.alert("Error", Array.isArray(msg) ? msg[0].msg : msg);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <ScreenHeader title="Free business registration" onBack={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={styles.content}>

        {/* HERO TEXT */}
        <View style={styles.heroSection}>
          <Text style={styles.tagline}>Introductory period</Text>
          <Text style={styles.title}>Partner with WSON</Text>
          <Text style={styles.subtitle}>
            Create your business profile and connect with nearby students.
          </Text>
        </View>

        <Text style={styles.subtitle}>Business registration is free during the introductory period. No payment is required. Registration does not grant verification or paid promotion.</Text>

        {/* CTA BUTTON */}
        <TouchableOpacity style={styles.button} onPress={handleCompleteSignup} disabled={loading}>
          {loading ? (
            <ActivityIndicator color={colors.onAccent} />
          ) : (
            <View>
              <Text style={styles.buttonText}>Create free account</Text>
              <Text style={styles.buttonSubText}>
                Free during the introductory period
              </Text>
            </View>
          )}
        </TouchableOpacity>

        <Text style={styles.secureText}>
          <Ionicons name="lock-closed" size={sizes.metadata} color={colors.muted} /> No payment required
        </Text>

      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, paddingTop: 0 },
  content: { padding: space.lg },

  heroSection: { alignItems: 'center', marginBottom: space.xl },
  tagline: { fontSize: typography.caption.fontSize, fontWeight: 'bold', color: colors.danger, backgroundColor: colors.raised, paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.control, overflow: 'hidden', marginBottom: space.md },
  title: { fontSize: typography.brand.fontSize, fontWeight: 'bold', color: colors.text, marginBottom: space.xs },
  subtitle: { fontSize: typography.body.fontSize, color: colors.muted, textAlign: 'center', lineHeight: typography.body.lineHeight, paddingHorizontal: space.md },

  button: { minHeight: sizes.submit, backgroundColor: colors.accent, padding: space.gutter, borderRadius: radius.control, alignItems: 'center' },
  buttonText: { color: colors.onAccent, fontSize: typography.body.fontSize, fontWeight: 'bold' },
  buttonSubText: { color: 'rgba(255,255,255,0.8)', fontSize: typography.caption.fontSize, marginTop: 2 },

  secureText: { textAlign: 'center', marginTop: space.lg, color: colors.muted, fontSize: typography.caption.fontSize },
});
