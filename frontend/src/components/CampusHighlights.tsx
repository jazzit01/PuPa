import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TouchableOpacity } from '../design/primitives';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { CommunityEntry } from '../types/community';
type Highlights = { college_name: string | null; discussions: CommunityEntry[]; useful: CommunityEntry[] };
export default function CampusHighlights({ compact = false }: { compact?: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const [expanded, setExpanded] = useState(!compact);
  const { userToken } = useAuth();
  const navigation = useNavigation<any>();
  const [data, setData] = useState<Highlights | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true); setError(false); setData(null);
    axios.get(`${API_URL}/community/highlights`, { headers: { Authorization: `Bearer ${userToken}` }, timeout: 10000 })
      .then(({ data }) => { if (active) setData(data); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userToken, retry]));
  const links: [string, () => void][] = [
    ['People', () => navigation.navigate('Explore')],
    ['Events', () => navigation.navigate('Community', { kind: 'event' })],
    ['Opportunities', () => navigation.navigate('Community', { kind: 'opportunity' })],
    ['Saved', () => navigation.navigate('Community', { savedOnly: true })],
  ];
  return <View style={styles.card}>
    <TouchableOpacity accessibilityLabel="Campus and local highlights" accessibilityState={{ expanded }} onPress={() => setExpanded(value => !value)}><Text style={styles.heading}>{data?.college_name || 'Campus & local'} {expanded ? '−' : '+'}</Text></TouchableOpacity>
    {expanded && <>
    <Text style={styles.help}>Recent conversations and useful things to explore.</Text>
    <View style={styles.links}>{links.map(([label, onPress]) => <TouchableOpacity key={label} accessibilityRole="button" onPress={onPress}><Text style={styles.link}>{label}</Text></TouchableOpacity>)}</View>
    {loading ? <ActivityIndicator color={colors.accent} /> : error ? <TouchableOpacity onPress={() => setRetry(value => value + 1)}><Text style={styles.link}>Could not load highlights · Retry</Text></TouchableOpacity> : <>
      {!!data?.discussions.length && <Text style={styles.label}>Recent campus conversations</Text>}
      {[...(data?.discussions || []), ...(data?.useful || [])].map(entry => <TouchableOpacity key={entry.id} style={styles.entry} onPress={() => navigation.navigate('CommunityDetail', { entryId: entry.id })}>
        <Text style={styles.label}>{entry.kind.toUpperCase()}{entry.author.is_verified_partner ? ' · Verified organization' : ''}</Text>
        <Text style={styles.title}>{entry.title}</Text>
        {!!entry.expires_at && <Text style={styles.help}>Closes {new Date(entry.expires_at).toLocaleDateString()}</Text>}
      </TouchableOpacity>)}
      {!data?.discussions.length && !data?.useful.length && <Text style={styles.help}>No current highlights yet. Browse your community or start a conversation about something useful.</Text>}
    </>}
    <TouchableOpacity onPress={() => navigation.navigate('Community')}><Text style={styles.link}>Explore your community →</Text></TouchableOpacity>
    </>}
  </View>;
}
const createStyles = (colors: Palette) => StyleSheet.create({
  card: { paddingHorizontal: 16, borderBottomWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  heading: { fontSize: 14, fontWeight: '600', color: colors.muted },
  help: { color: colors.muted, lineHeight: 21, marginVertical: 6 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 18 },
  link: { color: colors.accent, paddingVertical: 12, fontWeight: '700' },
  entry: { borderTopColor: colors.line, borderTopWidth: 1, paddingVertical: 10 },
  label: { color: colors.accent, fontSize: 12, fontWeight: '700', marginBottom: 4 },
  title: { color: colors.text, fontSize: 16, fontWeight: '600' },
});
