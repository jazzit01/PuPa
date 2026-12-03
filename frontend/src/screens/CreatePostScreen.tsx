import React, { useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native';
import { ImagePlus, Video, X } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, KeyboardScreen, ScreenHeader, Text, TextInput, TouchableOpacity } from '../design/primitives';
import { useTheme } from '../design/Theme';
import { radius, space, typography } from '../design/tokens';
import ContentImage from '../components/ContentImage';
import PostVideo from '../components/PostVideo';

const MAX_POST_LENGTH = 280;

export default function CreatePostScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { userToken } = useAuth();
  const toast = useToast();
  const [content, setContent] = useState('');
  const [attachment, setAttachment] = useState<{ asset: ImagePicker.ImagePickerAsset; isVideo: boolean }>();
  const [loading, setLoading] = useState(false);
  const posting = useRef(false);
  const image = attachment && !attachment.isVideo ? attachment.asset : undefined;
  const video = attachment?.isVideo ? attachment.asset : undefined;

  async function pickMedia(isVideo: boolean) {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: isVideo ? ['videos'] : ['images'],
        allowsEditing: false,
        videoMaxDuration: 15,
        quality: .65,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (isVideo && (asset.duration ?? 0) > 15000) {
        toast('15 seconds max');
        return;
      }
      setAttachment({ asset, isVideo });
    } catch {
      toast('media unavailable');
    }
  }

  async function handlePost() {
    if (posting.current || (!content.trim() && !attachment)) return;
    posting.current = true;
    setLoading(true);
    try {
      const attachment = image ?? video;
      let mediaKey: string | undefined;
      if (attachment) {
        const blob = attachment.file ?? await (await fetch(attachment.uri)).blob();
        const contentType = attachment.mimeType || blob.type || (video ? 'video/mp4' : 'image/jpeg');
        const authorization = { Authorization: `Bearer ${userToken}` };
        const { data: grant } = await axios.post(`${API_URL}/posts/media/presign`, {
          content_type: contentType,
          byte_size: blob.size,
          duration_seconds: video?.duration ? video.duration / 1000 : undefined,
        }, { headers: authorization });
        const local = grant.upload_url.startsWith('/');
        const uploaded = await fetch(local ? API_URL + grant.upload_url : grant.upload_url, {
          method: grant.method,
          headers: local ? { ...grant.headers, ...authorization } : grant.headers,
          body: blob,
        });
        if (!uploaded.ok) throw new Error('Media upload failed');
        mediaKey = grant.media_key;
      }

      await axios.post(
        `${API_URL}/posts/`,
        { content: content.trim(), media_key: mediaKey },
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
    <ScreenHeader title="Create" onBack={navigation.goBack}
      action={<Button title="Post" busy={loading} disabled={!content.trim() && !attachment} onPress={() => void handlePost()} />} />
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
        <Text style={[typography.caption, { color: colors.muted, marginLeft: 'auto' }]}>{content.length}/{MAX_POST_LENGTH}</Text>
      </View>
      {attachment && <View style={styles.preview}>
        {video ? <PostVideo uri={video.uri} /> : image && <ContentImage accessibilityLabel="Selected photo preview" source={{ uri: image.uri }} style={styles.image} />}
        <TouchableOpacity accessibilityLabel="Remove attachment" disabled={loading} onPress={() => setAttachment(undefined)}
          style={[styles.remove, { backgroundColor: colors.overlay }]}><X size={22} color="#fff" /></TouchableOpacity>
      </View>}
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
