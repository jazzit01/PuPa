import { recordView } from '../utils/activity';
import { sizes } from '../design/tokens';
import { space, radius, typography } from '../design/tokens';
import AccountCategoryIcon from '../identity/AccountCategoryIcon';
import { KeyboardScreen } from '../design/primitives';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TextInput, TouchableOpacity } from '../design/primitives';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import axios from 'axios';
import * as Location from 'expo-location';
import { useToast } from '../context/ToastContext';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { CommunityEntry, CatalogItem, ENTRY_KINDS, EntryKind } from '../types/community';
import { CatalogChoice, DateField } from '../components/CommunityFields';
export default function CommunityScreen({ navigation, route }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const { userToken } = useAuth();
  const toast = useToast();
  const editing = route.params?.editEntry as CommunityEntry | undefined;
  const [savedOnly, setSavedOnly] = useState(!!route.params?.savedOnly);
  const [kind, setKind] = useState<EntryKind | ''>(route.params?.kind || '');
  const [college, setCollege] = useState<number | null>(route.params?.collegeId || null);
  const [search, setSearch] = useState(route.params?.q || '');
  const [query, setQuery] = useState(route.params?.q || '');
  const [entries, setEntries] = useState<CommunityEntry[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [banner, setBanner] = useState('');
  const [publishing, setPublishing] = useState(true);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(!!editing);
  const [formKind, setFormKind] = useState<EntryKind>(editing?.kind || 'discussion');
  const [title, setTitle] = useState(editing?.title || '');
  const [body, setBody] = useState(editing?.body || '');
  const [formCollege, setFormCollege] = useState<number | null>(editing?.college_id || college);
  const [category, setCategory] = useState<number | null>(editing?.category_id || null);
  const [place, setPlace] = useState<number | null>(editing?.place_id || route.params?.placeId || null);
  const [offerLocation, setOfferLocation] = useState<{ latitude: number; longitude: number } | null>(
    editing?.latitude != null && editing.longitude != null ? { latitude: editing.latitude, longitude: editing.longitude } : null);
  const locating = useRef(false);
  async function attachOfferLocation() {
    if (locating.current) return;
    locating.current = true;
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) { toast('location unavailable'); return; }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setOfferLocation({ latitude: Number(coords.latitude.toFixed(3)), longitude: Number(coords.longitude.toFixed(3)) });
    } catch { toast('location unavailable'); }
    finally { locating.current = false; }
  }
  const [rating, setRating] = useState(editing?.rating || 5);
  const [starts, setStarts] = useState<Date | undefined>(editing?.starts_at ? new Date(editing.starts_at) : undefined);
  const [expires, setExpires] = useState<Date | undefined>(editing?.expires_at ? new Date(editing.expires_at) : undefined);
  const [link, setLink] = useState(editing?.external_url || '');
  const generation = useRef(0);
  const options = { headers: { Authorization: `Bearer ${userToken}` } };
  const load = useCallback(async (append = false, before?: number) => {
    const version = append ? generation.current : ++generation.current;
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '30', saved_only: String(savedOnly), ...(route.params?.authorId ? { author_id: String(route.params.authorId) } : {}), ...(kind ? { kind } : {}), ...(college ? { college_id: String(college) } : {}), ...(query ? { q: query } : {}), ...(route.params?.placeId ? { place_id: String(route.params.placeId) } : {}), ...(before ? { before_id: String(before) } : {}) });
      const result = await axios.get(`${API_URL}/community/entries?${params}`, { headers: { Authorization: `Bearer ${userToken}` } });
      if (version !== generation.current) return;
      setEntries((current) => append ? [...current, ...result.data.filter((entry: CommunityEntry) => !current.some((item) => item.id === entry.id))] : result.data);
      setHasMore(result.data.length === 30);
      if (!append && result.data.length) recordView(userToken, kind === 'opportunity' ? 'opportunity' : kind === 'offer' ? 'business' : 'community');
    } catch { Alert.alert('Campus & local', 'Could not load community posts.'); }
    finally { if (version === generation.current) setLoading(false); }
  }, [savedOnly, kind, college, query, userToken, route.params?.placeId, route.params?.authorId]);
  useFocusEffect(useCallback(() => { load(); return () => { generation.current += 1; }; }, [load]));
  useEffect(() => {
    Promise.all([axios.get(`${API_URL}/community/catalog`, options), axios.get(`${API_URL}/community/config`)]).then(([a, b]) => { setCatalog(a.data); setBanner(b.data.banner_message); setPublishing(b.data.community_posting_enabled); }).catch(() => {});
  }, [userToken]);
  const save = async () => {
    if (saving || title.trim().length < 3 || !body.trim()) { Alert.alert('Publish', 'Add a title and details first.'); return; }
    if (formKind === 'review' && !formCollege) { Alert.alert('Review', 'Choose a college to review.'); return; }
    if (formKind === 'event' && !starts) { Alert.alert('Event', 'Choose the event date and time.'); return; }
    setSaving(true);
    const payload = { kind: formKind, title: title.trim(), body: body.trim(), college_id: formCollege, category_id: category, place_id: place,
      rating: formKind === 'review' ? rating : null, starts_at: formKind === 'event' ? starts?.toISOString() || null : null, expires_at: ['offer', 'opportunity', 'event'].includes(formKind) ? expires?.toISOString() || null : null, external_url: link.trim() || null, status: editing?.status || 'open', ...(formKind === 'offer' ? offerLocation ?? { latitude: null, longitude: null } : {}) };
    try {
      if (editing) { await axios.put(`${API_URL}/community/entries/${editing.id}`, payload, options); navigation.goBack(); }
      else { await axios.post(`${API_URL}/community/entries`, payload, options); setTitle(''); setBody(''); setOfferLocation(null); setShowForm(false); await load(); }
    } catch (error: any) { Alert.alert('Publish', typeof error.response?.data?.detail === 'string' ? error.response.data.detail : 'Check your details. Links need HTTPS; offers require a business account.'); }
    finally { setSaving(false); }
  };
  const header = <View style={styles.header}>
    <TouchableOpacity onPress={() => navigation.goBack()} accessibilityLabel="Go back"><Text style={styles.link}>← Back</Text></TouchableOpacity>
    <Text style={styles.title}>Your campus. Your possibilities.</Text><Text style={styles.help}>Discussions, reviews, projects, events and local opportunities. Free to join.</Text>
    <TouchableOpacity accessibilityRole="button" onPress={() => setSavedOnly((value) => !value)}><Text style={styles.link}>{savedOnly ? "Showing saved · Show all" : "Saved opportunities & posts"}</Text></TouchableOpacity>
    {!!banner && <Text style={styles.banner}>{banner}</Text>}
    <ScrollView horizontal contentContainerStyle={styles.chips} showsHorizontalScrollIndicator={false}>{(['', ...ENTRY_KINDS] as const).map((item) => <TouchableOpacity key={item || 'all'} onPress={() => setKind(item)} style={[styles.chip, kind === item && styles.selected]}><Text style={{ color: kind === item ? colors.onAccent : colors.link }}>{item || 'All'}</Text></TouchableOpacity>)}</ScrollView>
    <CatalogChoice label="Browse a college" items={catalog.filter((item) => item.kind === 'college')} value={college} onChange={setCollege} />
    <TextInput accessibilityLabel="Search community" placeholder="Search campus and local posts" style={styles.input} value={search} onChangeText={setSearch} onSubmitEditing={() => setQuery(search.trim())} returnKeyType="search" />
    <TouchableOpacity onPress={() => setQuery(search.trim())}><Text style={styles.link}>Search</Text></TouchableOpacity>
    <TouchableOpacity disabled={!publishing} onPress={() => setShowForm((current) => !current)} style={styles.button}><Text style={styles.buttonText}>{!publishing ? 'Publishing is paused' : showForm ? 'Close editor' : 'Start a campus post'}</Text></TouchableOpacity>
    {showForm && <View style={styles.editor}>
      <Text style={styles.heading}>{editing ? 'Edit your post' : 'Create something useful'}</Text>
      <ScrollView horizontal contentContainerStyle={styles.chips}>{ENTRY_KINDS.map((item) => <TouchableOpacity key={item} disabled={!!editing} onPress={() => setFormKind(item)} style={[styles.chip, formKind === item && styles.selected]}><Text style={{ color: formKind === item ? colors.onAccent : colors.link }}>{item}</Text></TouchableOpacity>)}</ScrollView>
      <TextInput accessibilityLabel="Post title" placeholder="Title" style={styles.input} value={title} onChangeText={setTitle} maxLength={140} />
      <TextInput accessibilityLabel="Post details" placeholder="Share details, what you need, or what you can offer" multiline style={[styles.input, { minHeight: 120 }]} value={body} onChangeText={setBody} maxLength={6000} />
      <CatalogChoice label="College" items={catalog.filter((item) => item.kind === 'college')} value={formCollege} onChange={setFormCollege} disabled={!!editing} />
      <CatalogChoice label="Category" items={catalog.filter((item) => item.kind === 'category')} value={category} onChange={setCategory} />
      <CatalogChoice label="Place" items={catalog.filter((item) => item.kind === 'place')} value={place} onChange={setPlace} />
      {formKind === 'offer' && <TouchableOpacity onPress={offerLocation ? () => setOfferLocation(null) : () => void attachOfferLocation()}>
        <Text style={styles.link}>{offerLocation ? 'remove location' : 'attach radar location'}</Text>
      </TouchableOpacity>}
      {formKind === 'review' && <View style={[styles.chips, { flexWrap: 'wrap' }]}>{[1, 2, 3, 4, 5].map((value) => <TouchableOpacity accessibilityLabel={`${value} stars`} key={value} onPress={() => setRating(value)} style={[styles.chip, rating === value && styles.selected]}><Text style={{ color: rating === value ? colors.onAccent : colors.link }}>{value} ★</Text></TouchableOpacity>)}</View>}
      {formKind === 'event' && <DateField label="Event starts" value={starts} onChange={setStarts} />}
      {['offer', 'opportunity', 'event'].includes(formKind) && <DateField label="Listing expiry (optional)" value={expires} onChange={setExpires} />}
      <TextInput accessibilityLabel="External HTTPS link" placeholder="External link (https://..., optional)" style={styles.input} autoCapitalize="none" keyboardType="url" value={link} onChangeText={setLink} maxLength={1000} />
      <Text style={styles.help}>Offers are available to business and college accounts. Registration stays free; verification is reviewed separately.</Text>
      <TouchableOpacity disabled={saving || !publishing} onPress={save} style={styles.button}>{saving ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.buttonText}>{editing ? 'Save changes' : 'Publish'}</Text>}</TouchableOpacity>
    </View>}
  </View>;
  return <KeyboardScreen><FlatList style={styles.screen} data={entries} keyExtractor={(item) => String(item.id)} ListHeaderComponent={header} keyboardShouldPersistTaps="handled"
    refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />} initialNumToRender={8} windowSize={7}
    renderItem={({ item }) => <TouchableOpacity onPress={() => navigation.navigate('CommunityDetail', { entryId: item.id })} style={styles.card}>
      <Text style={styles.kind}>{[item.kind, item.college_name || item.place_name].filter(Boolean).join(' · ')}</Text><Text style={styles.heading}>{item.title}</Text>
      {item.rating != null && <Text style={styles.kind}>{'★'.repeat(item.rating)} ({item.rating}/5)</Text>}
      <Text numberOfLines={3} style={styles.body}>{item.body}</Text><View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}><AccountCategoryIcon userId={item.author.id} /><Text style={styles.help}>@{item.author.username}{item.author.is_verified_partner ? ' · Verified' : ''} · {item.reply_count} replies{item.is_expired ? ' · Expired' : item.status === 'closed' ? ' · Closed' : ''}</Text></View>
    </TouchableOpacity>}
    ListEmptyComponent={!loading ? <Text style={styles.empty}>No posts here yet. Start a discussion or try another filter.</Text> : null}
    ListFooterComponent={<View style={{ padding: space.lg, paddingBottom: 80 }}>{hasMore && entries.length > 0 && <TouchableOpacity disabled={loading} onPress={() => load(true, Math.min(...entries.map((entry) => entry.id)))}><Text style={styles.link}>Load more</Text></TouchableOpacity>}</View>}
  /></KeyboardScreen>;
}
const createStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface }, header: { padding: space.gutter }, title: { fontSize: typography.title.fontSize, lineHeight: typography.heading.lineHeight, color: colors.text, fontWeight: '700', marginVertical: space.md },
  help: { color: colors.muted, lineHeight: typography.body.lineHeight, marginVertical: space.md }, banner: { padding: space.gutter, backgroundColor: colors.raised, borderRadius: radius.control, color: colors.text, marginVertical: space.gutter },
  heading: { fontSize: typography.heading.fontSize, fontWeight: '700', color: colors.text, marginVertical: space.md }, chips: { flexDirection: 'row', gap: space.sm, paddingVertical: space.md }, chip: { padding: space.md, borderRadius: radius.control, backgroundColor: colors.raised }, selected: { backgroundColor: colors.accent },
  link: { color: colors.link, paddingVertical: space.md, fontWeight: '700' }, button: { minHeight: sizes.submit, backgroundColor: colors.accent, padding: space.gutter, borderRadius: radius.control, marginVertical: space.md }, buttonText: { color: colors.onAccent, fontWeight: '700', textAlign: 'center' },
  editor: { backgroundColor: colors.surface, padding: space.gutter, borderRadius: radius.media, marginTop: space.md }, input: { padding: space.gutter, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.control, borderRadius: radius.control, fontSize: typography.body.fontSize, marginTop: space.md },
  card: { padding: space.gutter, borderBottomWidth: 1, borderColor: colors.line }, kind: { color: colors.link, fontSize: typography.caption.fontSize, fontWeight: '700' }, body: { fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.text }, empty: { padding: space.xl, textAlign: 'center', color: colors.muted },
});
