import React, { useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native';
import { ImagePlus, ListChecks, Video, X } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import axios from 'axios';
import { uploadMedia } from '../api/media';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, KeyboardScreen, ScreenHeader, Text, TextInput, TouchableOpacity } from '../design/primitives';
import { useTheme } from '../design/Theme';
import { radius, space, typography } from '../design/tokens';
import ContentImage from '../components/ContentImage';
import PostVideo from '../components/PostVideo';

const MAX_POST_LENGTH = 280;

export default function CreatePostScreen({ navigation, route }: any) {
  const { colors } = useTheme();
  const { userToken } = useAuth();
  const toast = useToast();
  const [content, setContent] = useState('');
  const [attachments, setAttachments] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [isVideo, setIsVideo] = useState(false);
  const [poll, setPoll] = useState<string[]>();
  const quote = route?.params?.quote;
  const [loading, setLoading] = useState(false);
  const posting = useRef(false);
  async function pickMedia(isVideo: boolean) {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: isVideo ? ['videos'] : ['images'],
        allowsEditing: false,
        videoMaxDuration: 15,
        quality: .65,
        allowsMultipleSelection: !isVideo,
        selectionLimit: 4,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (isVideo && (asset.duration ?? 0) > 15000) {
        toast('15 seconds max');
        return;
      }
      setAttachments(result.assets.slice(0, isVideo ? 1 : 4));
      setIsVideo(isVideo);
    } catch {
      toast('media unavailable');
    }
  }

  const ready = (!!content.trim() || attachments.length > 0) && (!poll || (!!content.trim() && poll.every(option => option.trim())));
  async function handlePost() {
    if (posting.current || !ready) return;
    posting.current = true;
    setLoading(true);
    try {
      const keys: string[] = [];
      for (const asset of attachments) keys.push(await uploadMedia(asset, userToken, isVideo));
      await axios.post(
        `${API_URL}/posts/`,
        { content: content.trim(), media_key: isVideo ? keys[0] : undefined, media_keys: isVideo ? [] : keys,
          repost_of_id: quote?.id, poll: poll ? { options: poll } : undefined },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );

      Keyboard.dismiss();
      toast('post live');
      navigation.goBack();
    } catch {
      toast('post failed');
    } finally {
      posting.current = false;
      setLoading(false);
    }
  }

  return <KeyboardScreen>
    <ScreenHeader title={quote ? "Quote post" : "Create"} onBack={navigation.goBack}
      action={<Button title="Post" busy={loading} disabled={!ready} onPress={() => void handlePost()} />} />
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.body}>
      <TextInput multiline placeholder="What’s on your mind?" maxLength={MAX_POST_LENGTH} value={content}
        onChangeText={setContent} style={[styles.input, { borderColor: colors.line }]} />
      <View style={styles.tools}>
        <TouchableOpacity accessibilityLabel="Choose photo" disabled={loading} onPress={() => void pickMedia(false)} style={styles.tool}>
          <ImagePlus size={22} color={colors.link} />
        </TouchableOpacity>
        <TouchableOpacity accessibilityLabel="Choose clip, maximum 15 seconds" disabled={loading} onPress={() => void pickMedia(true)} style={styles.tool}>
          <Video size={22} color={colors.link} />
        </TouchableOpacity>
        <TouchableOpacity accessibilityLabel="Add Poll" accessibilityState={{ selected: !!poll }} disabled={loading}
          onPress={() => setPoll(current => current ? undefined : ['', ''])} style={styles.tool}>
          <ListChecks size={22} color={colors.link} />
        </TouchableOpacity>
        <Text style={[typography.caption, { color: colors.muted, marginLeft: 'auto' }]}>{content.length}/{MAX_POST_LENGTH}</Text>
      </View>
      {quote && <View style={{ borderLeftWidth: 2, borderColor: colors.line, padding: space.md }}>
        <Text style={typography.label}>@{quote.username}</Text><Text numberOfLines={4}>{quote.content || 'Original post'}</Text>
      </View>}
      {poll && <View style={{ gap: space.sm }}>
        {poll.map((option, index) => <View key={index} style={styles.tools}>
          <TextInput placeholder={`Option ${index + 1}`} value={option} maxLength={80} style={{ flex: 1 }}
            onChangeText={value => setPoll(current => current?.map((entry, i) => i === index ? value : entry))} />
          {poll.length > 2 && <TouchableOpacity accessibilityLabel={`Remove option ${index + 1}`}
            onPress={() => setPoll(current => current?.filter((_, i) => i !== index))}><X size={18} color={colors.muted} /></TouchableOpacity>}
        </View>)}
        {poll.length < 4 && <Button title="Add option" secondary onPress={() => setPoll(current => [...(current ?? []), ''])} />}
      </View>}
      {attachments.map((asset, index) => <View key={asset.uri + index} style={styles.preview}>
        {isVideo ? <PostVideo uri={asset.uri} /> : <ContentImage accessibilityLabel="Selected photo preview" source={{ uri: asset.uri }} style={styles.image} />}
        <TouchableOpacity accessibilityLabel="Remove attachment" disabled={loading}
          onPress={() => setAttachments(current => current.filter((_, i) => i !== index))}
          style={[styles.remove, { backgroundColor: colors.overlay }]}><X size={22} color="#fff" /></TouchableOpacity>
      </View>)}
    </ScrollView>
  </KeyboardScreen>;
}

const styles = StyleSheet.create({
  body: { padding: space.gutter, gap: space.sm },
  input: { minHeight: 180, fontSize: 18, lineHeight: 27, padding: space.md, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth },
  tools: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  tool: { alignItems: 'center' },
  preview: { borderRadius: 18, overflow: 'hidden' },
  image: { width: '100%', aspectRatio: 16 / 9 },
  remove: { position: 'absolute', top: space.sm, right: space.sm, alignItems: 'center', borderRadius: radius.round },
});
