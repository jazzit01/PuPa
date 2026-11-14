import { KeyboardScreen } from '../design/primitives';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TextInput, TouchableOpacity } from '../design/primitives';
import { useCatalog } from '../hooks/useCatalog';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
export default function OnboardingScreen() {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const { userToken, refreshOnboarding, logout } = useAuth();
  const colleges = useCatalog('college');
  const [college, setCollege] = useState('');
  const [topics, setTopics] = useState<string[]>([]);
  const [available, setAvailable] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    axios.get(`${API_URL}/users/me/onboarding`, { headers: { Authorization: `Bearer ${userToken}` } }).then(({ data }) => {
      setCollege(data.college_name || ''); setTopics(data.topics || []); setAvailable(data.available_topics);
    }).catch(() => Alert.alert('Welcome', 'Could not load topics. You can continue and update them later.'));
  }, [userToken]);
  const finish = async (skip: boolean) => {
    if (busy) return; setBusy(true);
    try {
      await axios.put(`${API_URL}/users/me/onboarding`, { college_name: skip ? undefined : college, topics: skip ? [] : topics }, { headers: { Authorization: `Bearer ${userToken}` } });
      await refreshOnboarding();
    } catch { Alert.alert('Welcome', 'Could not save your preferences. Please try again.'); }
    finally { setBusy(false); }
  };
  return <KeyboardScreen><ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Text style={styles.brand}>WSON</Text><Text style={styles.title}>Find your corner of Pune.</Text>
    <Text style={styles.help}>Choose what interests you. Your account is free, and you can change these preferences later.</Text>
    <Text style={styles.label}>Your college (optional)</Text><TextInput accessibilityLabel="College" placeholder="College name" maxLength={120} value={college} onChangeText={setCollege} style={styles.input} />
    <View style={styles.topics}>{colleges.map(item => <TouchableOpacity key={item.id} style={[styles.chip, college === item.name && styles.selected]} onPress={() => setCollege(item.name)}><Text style={{ color: college === item.name ? colors.onAccent : colors.accent }}>{item.name}</Text></TouchableOpacity>)}</View>
    <Text style={styles.label}>Topics you want to see</Text><View style={styles.topics}>
      {available.map((topic) => <TouchableOpacity key={topic} accessibilityRole="checkbox" accessibilityState={{ checked: topics.includes(topic) }} onPress={() => setTopics((current) => current.includes(topic) ? current.filter((name) => name !== topic) : [...current, topic])} style={[styles.chip, topics.includes(topic) && styles.selected]}><Text style={{ color: topics.includes(topic) ? colors.onAccent : colors.accent }}>#{topic}</Text></TouchableOpacity>)}
    </View>
    <TouchableOpacity disabled={busy} onPress={() => finish(false)} style={styles.button}>{busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.buttonText}>Make it yours</Text>}</TouchableOpacity>
    <TouchableOpacity disabled={busy} onPress={() => finish(true)}><Text style={styles.link}>Skip for now</Text></TouchableOpacity>
    <TouchableOpacity onPress={logout}><Text style={styles.link}>Sign out</Text></TouchableOpacity>
  </ScrollView></KeyboardScreen>;
}
const createStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface }, content: { flexGrow: 1, justifyContent: 'center', padding: 28, paddingTop: 16 },
  brand: { fontSize: 26, letterSpacing: 3, color: colors.accent, fontWeight: '700' }, title: { fontSize: 26, lineHeight: 42, fontWeight: '800', color: colors.text, marginVertical: 24 },
  help: { fontSize: 16, lineHeight: 25, color: colors.muted, marginBottom: 25 }, label: { fontWeight: '700', fontSize: 16, marginVertical: 12 },
  input: { fontSize: 16, borderWidth: 1, borderColor: colors.control, padding: 16, borderRadius: 12, backgroundColor: colors.surface },
  topics: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 16 }, chip: { padding: 12, backgroundColor: colors.raised, borderRadius: 12 }, selected: { backgroundColor: colors.accent },
  button: { padding: 18, backgroundColor: colors.accent, borderRadius: 12, marginTop: 20 }, buttonText: { color: colors.onAccent, fontWeight: '700', fontSize: 17, textAlign: 'center' }, link: { color: colors.accent, textAlign: 'center', padding: 16 },
});
