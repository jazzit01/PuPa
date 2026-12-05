import React, { useCallback, useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import axios from 'axios';
import { API_URL } from '../config';
import { uploadMedia } from '../api/media';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar, Button, KeyboardScreen, ScreenHeader, Text, TextInput, TouchableOpacity } from '../design/primitives';
import { useTheme } from '../design/Theme';
import { radius, space } from '../design/tokens';
import MediaImage from './MediaImage';

type Story = { id: number; user_id: number; viewed: boolean; text_content?: string; media_url?: string; bg_style: string; expires_at: string;
  owner: { username: string; full_name?: string; profile_image_url?: string } };

export default function PulseStrip() {
  const { colors } = useTheme();
  const { userToken, userData } = useAuth();
  const toast = useToast();
  const navigation = useNavigation<any>();
  const url = `${API_URL}/pulse`;
  const [stories, setStories] = useState<Story[]>([]);
  const [viewing, setViewing] = useState<Story>();
  const [compose, setCompose] = useState(false);
  const [draft, setDraft] = useState('');
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset>();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [style, setStyle] = useState('teal');
  const load = useCallback(() => {
    void axios.get<Story[]>(`${url}/active`, { headers: { Authorization: `Bearer ${userToken}` } })
      .then(({ data }) => setStories(data)).catch(() => {});
  }, [url, userToken]);
  useFocusEffect(useCallback(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [load]));
  const next = useCallback(() => {
    const index = stories.findIndex(item => item.id === viewing?.id);
    setViewing(stories.slice(index + 1).find(item => Date.parse(item.expires_at) > Date.now()));
  }, [stories, viewing?.id]);

  const currentId = viewing?.id;
  useEffect(() => {
    if (!currentId) return;
    setProgress(0);
    const started = Date.now();
    const timer = setInterval(() => setProgress(Math.min(1, (Date.now() - started) / 6500)), 100);
    return () => clearInterval(timer);
  }, [currentId]);
  useEffect(() => { if (currentId && progress === 1) { setProgress(0); next(); } }, [currentId, next, progress]);
  useEffect(() => {
    if (!currentId) return;
    void axios.post(`${url}/${currentId}/view`, {}, { headers: { Authorization: `Bearer ${userToken}` } })
      .then(() => setStories(previous => previous.map(story => story.id === currentId ? { ...story, viewed: true } : story))).catch(() => {});
  }, [currentId, url, userToken]);

  async function publish() {
    if (busy || (!draft.trim() && !photo)) return;
    setBusy(true);
    try {
      const media_key = photo ? await uploadMedia(photo, userToken) : undefined;
      const { data } = await axios.post<Story>(url, { text_content: draft, media_key, bg_style: style },
        { headers: { Authorization: `Bearer ${userToken}` } });
      setStories(current => [data, ...current]); setDraft(''); setPhoto(undefined); setCompose(false);
    } catch { toast('pulse unavailable'); }
    finally { setBusy(false); }
  }
  return <>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
      <TouchableOpacity onPress={() => setCompose(true)} style={styles.person}>
        <View style={[styles.ring, { borderColor: colors.accent }]}><Avatar name="+" /></View><Text>Your Pulse +</Text>
      </TouchableOpacity>
      {stories.filter(story => Date.parse(story.expires_at) > Date.now()).map(story => <TouchableOpacity key={story.id}
        accessibilityLabel={`Pulse by @${story.owner.username}, ${story.viewed ? 'viewed' : 'new'}`}
        onPress={() => { setProgress(0); setViewing(story); }} style={styles.person}>
        <View style={[styles.ring, { borderColor: story.viewed ? colors.control : colors.accent }]}>
          {story.owner.profile_image_url ? <MediaImage source={{ uri: API_URL + story.owner.profile_image_url }} style={styles.avatar} /> : <Avatar name={story.owner.username} />}
        </View><Text numberOfLines={1}>{story.owner.username}</Text>
      </TouchableOpacity>)}
    </ScrollView>
    <Modal visible={compose} animationType="slide" onRequestClose={() => setCompose(false)}>
      <KeyboardScreen>
        <ScreenHeader title="Your Pulse" onBack={() => setCompose(false)} action={<Button title="Post" busy={busy} disabled={!draft.trim() && !photo} onPress={() => void publish()} />} />
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <TextInput placeholder="24-hour update" multiline maxLength={280} value={draft} onChangeText={setDraft} />
          {photo && <MediaImage source={{ uri: photo.uri }} style={styles.photo} />}
          <View style={styles.row}>{['teal', 'plain', 'night'].map(option => <Button key={option} title={option} secondary={option !== style} onPress={() => setStyle(option)} />)}</View>
          <Button title={photo ? 'Change photo' : 'Add photo'} secondary onPress={() => {
            void ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] }).then(result => {
              if (!result.canceled) setPhoto(result.assets[0]);
            }).catch(() => toast('photo unavailable'));
          }} />
        </ScrollView>
      </KeyboardScreen>
    </Modal>
    <Modal visible={!!viewing} animationType="fade" onRequestClose={() => setViewing(undefined)}>
      {viewing && <KeyboardScreen>
        <ScreenHeader title={viewing.owner.full_name || `@${viewing.owner.username}`} onBack={() => setViewing(undefined)} />
        <View style={[styles.track, { backgroundColor: colors.line }]}><View style={{ height: '100%', width: `${progress * 100}%`, backgroundColor: colors.accent }} /></View>
        <TouchableOpacity accessibilityLabel="Next Pulse" onPress={() => { setProgress(0); next(); }} style={[styles.viewer, {
          backgroundColor: viewing.bg_style === 'teal' ? colors.accent : viewing.bg_style === 'night' ? colors.raised : colors.surface,
        }]}>
          {!!viewing.media_url && <MediaImage source={{ uri: API_URL + viewing.media_url }} style={styles.photo} />}
          <Text style={{ textAlign: 'center', fontSize: 22, color: viewing.bg_style === 'teal' ? colors.onAccent : colors.text }}>{viewing.text_content}</Text>
        </TouchableOpacity>
        <View style={styles.body}>{String(viewing.user_id) === String(userData?.user_id)
          ? <Button title="Delete Pulse" secondary onPress={() => {
            const id = viewing.id;
            void axios.delete(`${url}/${id}`, { headers: { Authorization: `Bearer ${userToken}` } }).then(() => {
              setViewing(undefined); setStories(current => current.filter(item => item.id !== id));
            }).catch(() => toast('delete failed'));
          }} />
          : <Button title="Ping reply" onPress={() => {
            setViewing(undefined);
            navigation.navigate('Chat', { otherUserId: viewing.user_id, otherUsername: viewing.owner.username });
          }} />}</View>
      </KeyboardScreen>}
    </Modal>
  </>;
}
const styles = StyleSheet.create({
  strip: { paddingHorizontal: space.gutter, paddingVertical: space.sm, gap: space.md },
  person: { alignItems: 'center', width: 72 },
  ring: { padding: 3, borderWidth: 2, borderRadius: radius.round },
  avatar: { width: 40, height: 40, borderRadius: radius.round },
  body: { padding: space.gutter, gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  track: { height: 4, marginHorizontal: space.gutter },
  viewer: { flex: 1, padding: space.gutter, gap: space.gutter, alignItems: 'center' },
  photo: { width: '100%', aspectRatio: 4 / 5, maxHeight: 420, borderRadius: 14 },
});
