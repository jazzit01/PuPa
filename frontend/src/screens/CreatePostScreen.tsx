import ContentImage from '../components/ContentImage';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { SafeAreaView, Text, TextInput, TouchableOpacity } from '../design/primitives';
import Image from '../components/MediaImage';
import PostVideo from '../components/PostVideo';
import React, { useState } from 'react';
import { ScrollView, KeyboardAvoidingView, ActivityIndicator, Alert, Keyboard, Modal, Platform, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Camera, Image as ImageIcon, MapPin, SmilePlus, Sparkles } from 'lucide-react-native';
import axios from 'axios';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import MapView, { MAP_SELECTION_AVAILABLE } from '../components/NativeMap';
import { EmojiKeyboard } from 'rn-emoji-keyboard';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';

export default function CreatePostScreen({ navigation }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const { userToken } = useAuth();
  const MAX_POST_LENGTH = 280;

  const [content, setContent] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [video, setVideo] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [loading, setLoading] = useState(false);
  const [isEmojiOpen, setIsEmojiOpen] = useState(false);

  const [location, setLocation] = useState<{ lat: number; long: number; name: string } | null>(null);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [mapRegion, setMapRegion] = useState<any>(null);
  const [isLocLoading, setIsLocLoading] = useState(false);

  const starterPrompts = ['Late-night thought', 'Campus drop', 'One clean take'];

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.65,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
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
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], allowsEditing: false, videoMaxDuration: 8 });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (asset.duration && asset.duration > 8000) { Alert.alert('Short videos only', 'Choose a video of eight seconds or less.'); return; }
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
      let serverImageUrl = null;
      let serverVideoUrl = null;

      if (image) {
        const formData = new FormData();
        // @ts-ignore
        formData.append('file', { uri: image, name: 'photo.jpg', type: 'image/jpeg' });

        const uploadRes = await axios.post(`${API_URL}/posts/upload`, formData, {
          headers: {
            'Content-Type': 'multipart/form-data',
            Authorization: `Bearer ${userToken}`,
          },
        });
        serverImageUrl = uploadRes.data.url;
      }

      if (video) {
        const form = new FormData();
        // React Native multipart file source.
        form.append('file', { uri: video.uri, name: 'clip.mp4', type: video.mimeType || 'video/mp4' } as any);
        const result = await axios.post(`${API_URL}/posts/upload-video`, form, { headers: { Authorization: `Bearer ${userToken}`, 'Content-Type': 'multipart/form-data' }, timeout: 60000 });
        serverVideoUrl = result.data.url;
      }

      await axios.post(
        `${API_URL}/posts/`,
        {
          content,
          image_url: serverImageUrl,
          video_url: serverVideoUrl,
          latitude: location ? location.lat : null,
          longitude: location ? location.long : null,
          location_name: location ? location.name : null,
        },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );

      setLoading(false);
      Alert.alert('Posted', 'Your post is live.');
      setContent('');
      setImage(null);
      setVideo(null);
      setLocation(null);
      Keyboard.dismiss();
      navigation.navigate('Home');
    } catch {
      setLoading(false);
      Alert.alert('Error', 'Could not create post.');
    }
  };

  const activeModes = [
    { key: 'text', label: 'Text', active: !!content.trim() },
    { key: 'photo', label: 'Photo', active: !!image },
    { key: 'spot', label: 'Spot', active: !!location },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} onPress={() => navigation.goBack()}>
          <Ionicons name="close" size={24} color={colors.text} />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.headerEyebrow}>New post</Text>
          <Text style={styles.headerTitle}>Create</Text>
        </View>

        <TouchableOpacity
          onPress={handlePost}
          disabled={loading || (!content.trim() && !image && !video)}
          style={[styles.publishButton, (!content.trim() && !image && !video) && styles.publishButtonDisabled]}
        >
          {loading ? <ActivityIndicator color={colors.onAccent} size="small" /> : <Text style={styles.publishButtonText}>Publish</Text>}
        </TouchableOpacity>
      </View>



      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}>
      <View style={styles.composerCard}>
        <View style={styles.composerHeader}>
          <Text style={styles.composerTitle}>Your post</Text>
          <Text style={[styles.charCount, content.length > MAX_POST_LENGTH - 30 && styles.charCountWarn]}>
            {content.length}/{MAX_POST_LENGTH}
          </Text>
        </View>



        <TextInput
          style={styles.input}
          placeholder="What's on?"
          placeholderTextColor={colors.muted}
          multiline
          value={content}
          onChangeText={(text) => setContent(text.slice(0, MAX_POST_LENGTH))}
          onFocus={() => setIsEmojiOpen(false)}
        />

        {video && <View style={{ padding: 16 }}><PostVideo uri={video.uri} /><TouchableOpacity onPress={() => setVideo(null)}><Text style={{ color: colors.danger, padding: 12 }}>Remove video</Text></TouchableOpacity></View>}
      {image && (
          <View style={styles.previewCard}>
            <ContentImage source={{ uri: image }} style={styles.previewImage} />
            <View style={styles.previewOverlay}>
              <View style={styles.previewPill}>
                <Camera size={13} color={colors.onAccent} />
                <Text style={styles.previewPillText}>Photo ready</Text>
              </View>
              <TouchableOpacity style={styles.previewClose} onPress={() => setImage(null)}>
                <Ionicons name="close-circle" size={24} color={colors.onAccent} />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {location && (
          <View style={styles.locationCard}>
            <View style={styles.locationLeft}>
              <MapPin size={15} color={colors.accent} />
              <Text style={styles.locationText}>{location.name}</Text>
            </View>
            <TouchableOpacity onPress={() => setLocation(null)}>
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </TouchableOpacity>
          </View>
        )}
      </View>

      <View style={styles.actionDock}>
        <TouchableOpacity style={styles.actionButton} onPress={pickVideo} accessibilityRole="button"><Text style={{ color: colors.accent, fontWeight: '700' }}>Video · 8s max</Text></TouchableOpacity>
        <TouchableOpacity style={styles.actionButton} onPress={pickImage}>
          <View style={[styles.actionIconWrap, image && styles.actionIconWrapActive]}>
            <ImageIcon size={18} color={image ? colors.accent : colors.muted} />
          </View>
          <Text style={styles.actionLabel}>Photo</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionButton} onPress={openLocationPicker}>
          <View style={[styles.actionIconWrap, location && styles.actionIconWrapActive]}>
            {isLocLoading ? <ActivityIndicator size="small" color={colors.accent} /> : <MapPin size={18} color={location ? colors.accent : colors.muted} />}
          </View>
          <Text style={styles.actionLabel}>Spot</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => {
            Keyboard.dismiss();
            setIsEmojiOpen(!isEmojiOpen);
          }}
        >
          <View style={[styles.actionIconWrap, isEmojiOpen && styles.actionIconWrapActive]}>
            <SmilePlus size={18} color={isEmojiOpen ? colors.accent : colors.muted} />
          </View>
          <Text style={styles.actionLabel}>Emoji</Text>
        </TouchableOpacity>
      </View>

      </ScrollView></KeyboardAvoidingView>
      {isEmojiOpen && (
        <View style={styles.emojiWrap}>
          <EmojiKeyboard
            onEmojiSelected={(emoji) => setContent((prev) => prev + emoji.emoji)}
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
        <View style={styles.mapContainer}>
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
              <Ionicons name="location" size={40} color={colors.danger} />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, minHeight: 56, gap: 8, borderBottomWidth: 1, borderColor: colors.line },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  headerCenter: {
    alignItems: 'center',
  },
  headerEyebrow: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  headerTitle: {
    marginTop: 2,
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  publishButton: {
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
    minWidth: 90,
    alignItems: 'center',
  },
  publishButtonDisabled: {
    backgroundColor: colors.raised,
  },
  publishButtonText: {
    color: colors.onAccent,
    fontWeight: '800',
    fontSize: 13,
  },
  heroCard: {
    marginHorizontal: 16,
    padding: 18,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  heroBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.raised,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  heroBadgeText: {
    marginLeft: 6,
    color: colors.accent,
    fontSize: 12,
    fontWeight: '800',
  },
  heroTitle: {
    marginTop: 14,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '700',
    color: colors.text,
  },
  heroSubtitle: {
    marginTop: 6,
    fontSize: 14,
    color: colors.muted,
  },
  modeRow: {
    flexDirection: 'row',
    marginTop: 16,
  },
  modeChip: {
    marginRight: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.raised,
  },
  modeChipActive: {
    backgroundColor: colors.raised,
  },
  modeChipText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '800',
  },
  modeChipTextActive: {
    color: colors.accent,
  },
  composerCard: { padding: 16, flex: 1 },
  composerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  composerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  charCount: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.muted,
  },
  charCountWarn: {
    color: colors.danger,
  },
  promptRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 12,
  },
  promptChip: {
    marginRight: 8,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  promptChipText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  input: { minHeight: 180, fontSize: 18, lineHeight: 28, color: colors.text, paddingVertical: 16, textAlignVertical: 'top' },
  previewCard: {
    marginTop: 18,
    borderRadius: 12,
    overflow: 'hidden',
  },
  previewImage: { width: '100%', aspectRatio: 1 },
  previewOverlay: {
    ...StyleSheet.absoluteFillObject,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  previewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  previewPillText: {
    marginLeft: 6,
    color: colors.onAccent,
    fontSize: 12,
    fontWeight: '800',
  },
  previewClose: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 16,
  },
  locationCard: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  locationLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 10,
  },
  locationText: {
    marginLeft: 8,
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  actionDock: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  actionButton: {
    alignItems: 'center',
  },
  actionIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconWrapActive: {
    backgroundColor: colors.raised,
    borderColor: colors.line,
  },
  actionLabel: {
    marginTop: 8,
    fontSize: 12,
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
    paddingHorizontal: 16,
    paddingVertical: 14,
    paddingTop: 52,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  mapGhostButton: {
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  mapGhostText: {
    color: colors.muted,
    fontSize: 15,
  },
  mapTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  mapConfirmButton: {
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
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
