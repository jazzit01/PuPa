import { useFocusEffect } from '@react-navigation/native';
import { useCallback } from 'react';
import { composerColumns } from '../design/tokens';
import { sizes, space, radius, typography } from '../design/tokens';
import ContentImage from '../components/ContentImage';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { SafeAreaView, Text, TextInput, TouchableOpacity } from '../design/primitives';
import PostVideo from '../components/PostVideo';
import React, { useState } from 'react';
import { ScrollView, KeyboardAvoidingView, ActivityIndicator, Alert, Keyboard, Modal, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Icon as Ionicons } from '../design/Icon';
import { Camera, Image as ImageIcon, Lock, MapPin, MessageSquare, SmilePlus, Sparkles, Video } from 'lucide-react-native';
import axios from 'axios';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import MapView, { MAP_SELECTION_AVAILABLE } from '../components/NativeMap';
import { EmojiKeyboard } from 'rn-emoji-keyboard';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';

export default function CreatePostScreen({ navigation }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);
  const { fontScale } = useWindowDimensions();

  const { userToken } = useAuth();
  const toast = useToast();
  const MAX_POST_LENGTH = 280;

  const [content, setContent] = useState('');
  const [mode, setMode] = useState<'thought' | 'idea' | 'media'>('thought');
  const collab = mode === 'idea';
  const [roles, setRoles] = useState('');
  const [campusOnly, setCampusOnly] = useState(false);
  const [verified, setVerified] = useState(false);
  useFocusEffect(useCallback(() => {
    const request = new AbortController();
    void axios.get(`${API_URL}/users/me/student-verification`, {
      headers: { Authorization: `Bearer ${userToken}` }, signal: request.signal,
    }).then(({ data }) => {
      setVerified(data.status === 'verified');
      if (data.status !== 'verified') setCampusOnly(false);
    }).catch(() => {});
    return () => request.abort();
  }, [userToken]));

  const [image, setImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [video, setVideo] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [loading, setLoading] = useState(false);
  const [isEmojiOpen, setIsEmojiOpen] = useState(false);
  const [writing, setWriting] = useState(false);

  const [location, setLocation] = useState<{ lat: number; long: number; name: string } | null>(null);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [mapRegion, setMapRegion] = useState<any>(null);
  const [isLocLoading, setIsLocLoading] = useState(false);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.65,
    });

    if (!result.canceled) {
      setMode(current => current === 'idea' ? current : 'media');
      setImage(result.assets[0]);
      setVideo(null);
    }
  };

  const openLocationPicker = async () => {
    if (!MAP_SELECTION_AVAILABLE) { Alert.alert('Location', 'Map selection requires the native app with maps configured. You can publish without a location.'); return; }
    if (location) {
      Alert.alert('Remove location?', '', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => setLocation(null) },
      ]);
      return;
    }

    setIsLocLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission denied', 'Location access is needed to pin a spot.');
        setIsLocLoading(false);
        return;
      }

      const current = await Location.getCurrentPositionAsync({});
      setMapRegion({
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
        latitudeDelta: 0.005,
        longitudeDelta: 0.005,
      });
      setShowMapPicker(true);
    } catch {
      Alert.alert('Error', 'Could not get your current location.');
    }
    setIsLocLoading(false);
  };

  const confirmLocation = async () => {
    setShowMapPicker(false);

    try {
      const places = await Location.reverseGeocodeAsync({
        latitude: mapRegion.latitude,
        longitude: mapRegion.longitude,
      });

      let placeName = 'Pinned spot';
      if (places.length > 0) {
        const place = places[0];
        placeName = place.name || place.street || place.district || 'Pinned spot';
      }

      setLocation({
        lat: mapRegion.latitude,
        long: mapRegion.longitude,
        name: placeName,
      });
    } catch {
      setLocation({
        lat: mapRegion.latitude,
        long: mapRegion.longitude,
        name: 'Custom pin',
      });
    }
  };

  const pickVideo = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], allowsEditing: false, videoMaxDuration: 15 });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (asset.duration && asset.duration > 15000) { Alert.alert('Short videos only', 'Choose a video of 15 seconds or less.'); return; }
    setMode(current => current === 'idea' ? current : 'media');
    setVideo(asset); setImage(null);
  };

  const handlePost = async () => {
    if (!content.trim() && !image && !video) {
      Alert.alert('Empty post', 'Add text, a photo, or both.');
      return;
    }

    if (content.length > MAX_POST_LENGTH) {
      Alert.alert('Too long', `Keep it within ${MAX_POST_LENGTH} characters.`);
      return;
    }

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
        {
          content,
          media_key: mediaKey,
          category: collab ? 'collab' : 'general',
          roles_needed: collab ? roles.split(',').map(role => role.trim()).filter(Boolean) : [],
          campus_only: campusOnly,
          latitude: location ? location.lat : null,
          longitude: location ? location.long : null,
          location_name: location ? location.name : null,
        },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );

      setLoading(false);
      toast('post live');
      setContent(''); setMode('thought'); setRoles(''); setCampusOnly(false);
      setImage(null);
      setVideo(null);
      setLocation(null);
      Keyboard.dismiss();
      if (navigation.canGoBack()) navigation.goBack();
      else navigation.navigate('HomeTabs', { screen: 'Home' });
    } catch {
      setLoading(false);
      toast('post failed');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} onPress={() => navigation.goBack()} accessibilityLabel="Go back">
          <Ionicons name="close" size={sizes.icon} color={colors.text} />
        </TouchableOpacity>

        <View style={styles.headerCenter}>

          <Text accessibilityRole="header" style={styles.headerTitle}>Create</Text>
        </View>

        <TouchableOpacity
          onPress={handlePost}
          disabled={loading || (!content.trim() && !image && !video)}
          style={[styles.publishButton, (!content.trim() && !image && !video) && styles.publishButtonDisabled]}
        >
          {loading ? <ActivityIndicator color={colors.onAccent} size="small" /> : <Text style={[styles.publishButtonText, (!content.trim() && !image && !video) && { color: colors.muted }]}>Post</Text>}
        </TouchableOpacity>
      </View>


      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ flexGrow: 1, paddingBottom: space.lg }}>
      <View style={styles.composerCard}>
        <View style={styles.modeRow}>
          {([
            ['thought', 'Thought', MessageSquare], ['idea', 'Project Idea', Sparkles], ['media', 'Media', ImageIcon],
          ] as const).map(([key, label, Icon]) => <TouchableOpacity key={key} accessibilityState={{ selected: mode === key }}
            onPress={() => setMode(key)} style={[styles.mode, mode === key && styles.modeActive]}>
            <Icon size={14} color={mode === key ? colors.onAccent : colors.link} />
            <Text style={{ ...typography.label, fontSize: 13, color: mode === key ? colors.onAccent : colors.text }}>{label}</Text>
          </TouchableOpacity>)}
        </View>
        {mode === 'media' && !image && !video && <View style={styles.modeRow}>
          <TouchableOpacity accessibilityLabel="Choose photo" onPress={pickImage} style={styles.mode}>
            <ImageIcon size={18} color={colors.link} /><Text style={typography.label}>Photo</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityLabel="Choose clip, maximum 15 seconds" onPress={pickVideo} style={styles.mode}>
            <Video size={18} color={colors.link} /><Text style={typography.label}>15s clip</Text>
          </TouchableOpacity>
        </View>}

        <TextInput
          style={[styles.input, writing && { borderColor: colors.link }]}
          placeholder={mode === 'idea' ? 'Pitch your idea…' : mode === 'media' ? 'Add a caption…' : "What’s on your mind?"}
          placeholderTextColor={colors.muted}
          multiline
          value={content}
          onChangeText={(text) => setContent(text.slice(0, MAX_POST_LENGTH))}
          onFocus={() => { setWriting(true); setIsEmojiOpen(false); }}
          onBlur={() => setWriting(false)}
        />
        <View style={styles.privacyRow}>
          <TouchableOpacity accessibilityRole={verified ? 'switch' : 'button'} accessibilityState={verified ? { checked: campusOnly } : undefined}
            accessibilityHint={!verified ? 'Verify your campus to use this setting' : undefined}
            onPress={() => verified ? setCampusOnly(value => !value) : navigation.navigate('StudentVerification')}
            style={[styles.mode, campusOnly && styles.modeActive]}>
            <Lock size={16} color={campusOnly ? colors.onAccent : colors.link} />
            <Text style={{ ...typography.label, color: campusOnly ? colors.onAccent : colors.text }}>Campus Only</Text>
          </TouchableOpacity>
          <Text style={[styles.charCount, content.length > MAX_POST_LENGTH - 30 && styles.charCountWarn]}>{content.length}/{MAX_POST_LENGTH}</Text>
        </View>
        {collab && <TextInput placeholder="roles: design, dev" value={roles} onChangeText={setRoles} maxLength={200}
          style={{ marginTop: space.sm, paddingHorizontal: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line }} />}


        {video && <View style={{ padding: space.gutter }}><PostVideo uri={video.uri} /><TouchableOpacity onPress={() => setVideo(null)}><Text style={{ color: colors.danger, padding: space.md }}>Remove video</Text></TouchableOpacity></View>}
      {image && (
          <View style={styles.previewCard}>
            <ContentImage accessible accessibilityLabel="Selected photo preview" source={{ uri: image.uri }} style={styles.previewImage} />
            <View style={styles.previewOverlay}>
              <View style={styles.previewPill}>
                <Camera size={sizes.metadata} color={colors.onAccent} />
                <Text style={styles.previewPillText}>Photo ready</Text>
              </View>
              <TouchableOpacity style={styles.previewClose} onPress={() => setImage(null)} accessibilityLabel="Remove image">
                <Ionicons name="close-circle" size={sizes.icon} color={colors.onAccent} />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {location && (
          <View style={styles.locationCard}>
            <View style={styles.locationLeft}>
              <MapPin size={sizes.metadata} color={colors.accent} />
              <Text style={styles.locationText}>{location.name}</Text>
            </View>
            <TouchableOpacity accessibilityLabel="Remove location" onPress={() => setLocation(null)}>
              <Ionicons name="close-circle" size={sizes.icon} color={colors.muted} />
            </TouchableOpacity>
          </View>
        )}
      </View>

      <View style={styles.actionDock}>
        <TouchableOpacity style={[styles.actionButton, { width: `${100 / composerColumns(fontScale)}%` }]} onPress={pickVideo} accessibilityLabel="Attach video, maximum 15 seconds">
          <View style={[styles.actionIconWrap, video && styles.actionIconWrapActive]}><Ionicons name="videocam-outline" size={sizes.icon} color={video ? colors.accent : colors.muted} /></View>
          <Text style={styles.actionLabel}>Clip</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.actionButton, { width: `${100 / composerColumns(fontScale)}%` }]} onPress={pickImage}>
          <View style={[styles.actionIconWrap, image && styles.actionIconWrapActive]}>
            <ImageIcon size={sizes.icon} color={image ? colors.accent : colors.muted} />
          </View>
          <Text style={styles.actionLabel}>Photo</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.actionButton, { width: `${100 / composerColumns(fontScale)}%` }]} onPress={openLocationPicker}>
          <View style={[styles.actionIconWrap, location && styles.actionIconWrapActive]}>
            {isLocLoading ? <ActivityIndicator size="small" color={colors.accent} /> : <MapPin size={sizes.icon} color={location ? colors.accent : colors.muted} />}
          </View>
          <Text style={styles.actionLabel}>Spot</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, { width: `${100 / composerColumns(fontScale)}%` }]}
          onPress={() => {
            Keyboard.dismiss();
            setIsEmojiOpen(!isEmojiOpen);
          }}
        >
          <View style={[styles.actionIconWrap, isEmojiOpen && styles.actionIconWrapActive]}>
            <SmilePlus size={sizes.icon} color={isEmojiOpen ? colors.accent : colors.muted} />
          </View>
          <Text style={styles.actionLabel}>Emoji</Text>
        </TouchableOpacity>
      </View>

      </ScrollView></KeyboardAvoidingView>
      {isEmojiOpen && (
        <View style={styles.emojiWrap}>
          <EmojiKeyboard
            onEmojiSelected={(emoji) => setContent((prev) => (prev + emoji.emoji).slice(0, MAX_POST_LENGTH))}
            categoryPosition="bottom"
            enableRecentlyUsed
            enableSearchBar
            theme={{
              container: colors.surface,
              header: colors.surface,
              search: {
                background: colors.raised,
                text: colors.text,
                placeholder: colors.muted,
                icon: colors.muted,
              },
            }}
          />
        </View>
      )}

      <Modal visible={showMapPicker} animationType="slide">
        <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.mapContainer}>
          <View style={styles.mapHeader}>
            <TouchableOpacity onPress={() => setShowMapPicker(false)} style={styles.mapGhostButton}>
              <Text style={styles.mapGhostText}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.mapTitle}>Pin your spot</Text>
            <TouchableOpacity onPress={confirmLocation} style={styles.mapConfirmButton}>
              <Text style={styles.mapConfirmText}>Use spot</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.mapStage}>
            <MapView
              style={styles.map}
              initialRegion={mapRegion}
              onRegionChangeComplete={(region) => setMapRegion(region)}
              showsUserLocation
            />
            <View style={styles.centerMarker}>
              <Ionicons name="location" size={sizes.illustration} color={colors.danger} />
            </View>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, minHeight: sizes.header, gap: space.sm, borderBottomWidth: 1, borderColor: colors.line },
  headerIcon: {
    width: sizes.control,
    height: sizes.control,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  headerCenter: { flex: 1 },
  headerTitle: { fontSize: typography.heading.fontSize, fontWeight: '600', color: colors.text },
  publishButton: { paddingHorizontal: space.gutter, borderRadius: radius.round, minHeight: sizes.control, backgroundColor: colors.accent, alignItems: 'center' },
  publishButtonDisabled: {
    backgroundColor: colors.raised,
  },
  publishButtonText: {
    color: colors.onAccent,
    fontWeight: '800',
    fontSize: typography.caption.fontSize,
  },
  composerCard: { padding: space.gutter, flex: 1 },
  modeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: space.md },
  mode: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.round, paddingHorizontal: 10, backgroundColor: colors.raised },
  modeActive: { backgroundColor: colors.accent },
  privacyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: space.sm },
  charCount: {
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
    color: colors.muted,
  },
  charCountWarn: {
    color: colors.danger,
  },
  input: { minHeight: 180, fontSize: typography.section.fontSize, lineHeight: typography.heading.lineHeight, padding: space.md, marginBottom: space.md, borderRadius: 18, borderWidth: 1, borderColor: colors.line, textAlignVertical: 'top', ...Platform.select({ web: { outlineWidth: 0 } }) },
  previewCard: {
    marginTop: space.gutter,
    borderRadius: radius.control,
    overflow: 'hidden',
  },
  previewImage: { width: '100%', aspectRatio: 1 },
  previewOverlay: {
    ...StyleSheet.absoluteFillObject,
    padding: space.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  previewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: radius.round,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  previewPillText: {
    marginLeft: space.sm,
    color: colors.onAccent,
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
  },
  previewClose: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: radius.media,
  },
  locationCard: {
    marginTop: space.gutter,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radius.control,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: space.gutter,
    paddingVertical: space.md,
  },
  locationLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: space.md,
  },
  locationText: {
    marginLeft: space.sm,
    color: colors.text,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
  },
  actionDock: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    paddingHorizontal: space.gutter,
    paddingBottom: space.gutter,
  },
  actionButton: {
    alignItems: 'center',
  },
  actionIconWrap: {
    width: sizes.control,
    height: sizes.control,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconWrapActive: {
    backgroundColor: colors.raised,
    borderColor: colors.accent,
  },
  actionLabel: {
    textAlign: 'center',
    marginTop: space.sm,
    fontSize: typography.caption.fontSize,
    color: colors.muted,
    fontWeight: '800',
  },
  emojiWrap: {
    height: 300,
    backgroundColor: colors.surface,
  },
  mapContainer: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  mapHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.gutter,
    paddingVertical: space.gutter,
    paddingTop: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  mapGhostButton: {
    paddingVertical: space.sm,
    paddingHorizontal: space.sm,
  },
  mapGhostText: {
    color: colors.muted,
    fontSize: typography.body.fontSize,
  },
  mapTitle: {
    fontSize: typography.body.fontSize,
    fontWeight: '700',
    color: colors.text,
  },
  mapConfirmButton: {
    backgroundColor: colors.accent,
    borderRadius: radius.round,
    paddingHorizontal: space.gutter,
    paddingVertical: space.md,
  },
  mapConfirmText: {
    color: colors.onAccent,
    fontWeight: '800',
  },
  mapStage: {
    flex: 1,
    position: 'relative',
  },
  map: {
    width: '100%',
    height: '100%',
  },
  centerMarker: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginTop: -40,
    marginLeft: -20,
    zIndex: 10,
  },
});
