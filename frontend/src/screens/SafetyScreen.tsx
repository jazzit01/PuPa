import { sizes } from '../design/tokens';
import { space, radius, typography } from '../design/tokens';
import { KeyboardScreen } from '../design/primitives';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TextInput, TouchableOpacity } from '../design/primitives';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api, apiErrorMessage } from '../api/client';
import { useToast } from '../feedback/Feedback';
import { useAuth } from '../context/AuthContext';

type Person = { id: number; username: string };
export default function SafetyScreen({ route, navigation }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);
  const { show } = useToast();

  const { userToken } = useAuth();
  const target = route.params?.target as { type: 'user' | 'post' | 'entry'; id: number; label: string } | undefined;
  const [reason, setReason] = useState('');
  const [requests, setRequests] = useState<Person[]>([]);
  const [blocked, setBlocked] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([
        api.get('/safety/follow-requests'),
        api.get('/safety/blocks'),
      ]);
      setRequests(a.data); setBlocked(b.data);
    } catch (error) { show(apiErrorMessage(error, 'Could not load safety settings.'), 'error'); }
    finally { setLoading(false); }
  }, [userToken]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const perform = async (operation: () => Promise<unknown>, message?: string) => {
    if (busy) return; setBusy(true);
    try { await operation(); await load(); if (message) show(message, 'success'); }
    catch (error: any) { show(apiErrorMessage(error, 'Could not save your change.'), 'error'); }
    finally { setBusy(false); }
  };
  const report = () => {
    if (!target || reason.trim().length < 3) { Alert.alert('Report', 'Please describe what happened.'); return; }
    perform(async () => {
      await api.post(`/safety/reports`, { target_type: target.type, target_id: target.id, reason: reason.trim() });
      setReason('');
    }, 'Your report was submitted to the moderation queue.');
  };
  return <KeyboardScreen><ScrollView style={styles.container} contentContainerStyle={{ padding: space.lg, paddingTop: space.gutter }} keyboardShouldPersistTaps="handled">
    <TouchableOpacity onPress={() => navigation.goBack()} accessibilityRole="button"><Text style={styles.link}>Back</Text></TouchableOpacity>
    <Text style={styles.title}>Your space, your boundaries.</Text>
    {target && <View style={styles.card}><Text style={styles.heading}>Report {target.label}</Text>
      <TextInput accessibilityLabel="Report reason" placeholder="Describe what happened" multiline maxLength={1000} value={reason} onChangeText={setReason} style={styles.input} />
      <TouchableOpacity disabled={busy} style={styles.button} onPress={report}><Text style={styles.buttonText}>Submit report</Text></TouchableOpacity>
      {target.type === 'user' && <TouchableOpacity disabled={busy} onPress={() => Alert.alert('Block account?', 'This removes follows and prevents messages and content access in both directions.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Block', style: 'destructive', onPress: () => perform(() => api.put(`/safety/blocks/${target.id}`, {}), 'Account blocked. You can unblock it below.') }])}><Text style={styles.danger}>Block this account</Text></TouchableOpacity>}
    </View>}
    {(busy || loading) && <ActivityIndicator color={colors.accent} />}
    <Text style={styles.heading}>Follow requests</Text><Text style={styles.help}>Private posts stay hidden until you approve a request.</Text>
    {!requests.length && <Text style={styles.help}>No pending follow requests.</Text>}
    {requests.map((person) => <View key={person.id} style={styles.card}><Text>@{person.username}</Text><View style={styles.row}>
      <TouchableOpacity disabled={busy} style={styles.button} onPress={() => perform(() => api.put(`/safety/follow-requests/${person.id}`, {}))}><Text style={styles.buttonText}>Approve</Text></TouchableOpacity>
      <TouchableOpacity disabled={busy} onPress={() => perform(() => api.delete(`/safety/follow-requests/${person.id}`))}><Text style={styles.link}>Decline</Text></TouchableOpacity>
    </View></View>)}
    <Text style={styles.heading}>Blocked accounts</Text>
    {!blocked.length && <Text style={styles.help}>No blocked accounts.</Text>}
    {blocked.map((person) => <View key={person.id} style={styles.card}><Text>@{person.username}</Text><TouchableOpacity disabled={busy} onPress={() => perform(() => api.delete(`/safety/blocks/${person.id}`))}><Text style={styles.link}>Unblock</Text></TouchableOpacity></View>)}
  </ScrollView></KeyboardScreen>;
}
const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.raised }, title: { fontSize: typography.brand.fontSize, fontWeight: '800', marginVertical: space.lg, color: colors.text },
  heading: { fontSize: typography.heading.fontSize, fontWeight: '700', marginVertical: space.gutter }, help: { color: colors.muted, lineHeight: typography.body.lineHeight },
  card: { padding: space.gutter, borderRadius: radius.media, backgroundColor: colors.surface, marginVertical: space.md }, input: { padding: space.md, minHeight: 100, borderWidth: 1, borderColor: colors.control, borderRadius: radius.small, fontSize: typography.body.fontSize },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.gutter }, button: { minHeight: sizes.submit, backgroundColor: colors.accent, padding: space.gutter, marginVertical: space.md, borderRadius: radius.control },
  buttonText: { color: colors.onAccent, fontWeight: '700' }, link: { color: colors.link, paddingVertical: space.gutter, fontWeight: '700' }, danger: { color: colors.danger, paddingVertical: space.gutter },
});
