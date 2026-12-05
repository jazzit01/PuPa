import { sizes, space, radius, typography } from '../design/tokens';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TextInput, TouchableOpacity, SafeAreaView } from '../design/primitives';
import { useCatalog } from '../hooks/useCatalog';
import Image from '../components/MediaImage';
import React, { useState, useEffect } from 'react';
import {
  StyleSheet, View, ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, Modal, FlatList } from 'react-native';
import { Icon as Ionicons } from '../design/Icon';
import axios from 'axios';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../context/AuthContext';
import { uploadMedia } from '../api/media';
import { API_URL } from '../config';

const pingModes = [['everyone', 'Everyone'], ['synced', 'Synced'], ['campus_only', 'Campus only']] as const;
type PingPrivacy = typeof pingModes[number][0];

const COLLEGES = ["MIT Pune", "COEP", "Symbiosis", "Sinhgad", "PICT", "VIIT", "Modern College", "Other"];

export default function EditProfileScreen({ route, navigation }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  // [PuPa FIX] 1. Match the name sent from ProfileScreen ('existingProfile')
  const { existingProfile } = route.params || {};
  const { userToken } = useAuth();
  const colleges = useCatalog('college');

  // Use 'existingProfile' for initial state
  const [fullName, setFullName] = useState(existingProfile?.full_name || '');
  const [username, setUsername] = useState(existingProfile?.username || '');
  const [bio, setBio] = useState(existingProfile?.bio || '');
  const [college, setCollege] = useState(existingProfile?.college_name || 'Select Campus'); // Fixed: college_name
  const [pingPrivacy, setPingPrivacy] = useState<PingPrivacy | undefined>(existingProfile?.settings?.ping_privacy);
  const [privacyChanged, setPrivacyChanged] = useState(false);
  const [course, setCourse] = useState(existingProfile?.partner_details || '');
  const isBusiness = existingProfile?.user_type === 'partner';
  const [contactDetails, setContactDetails] = useState(existingProfile?.contact_details || '');
  const [address, setAddress] = useState(existingProfile?.address || '');

  const [image, setImage] = useState<string | null>(
    existingProfile?.profile_image_url ? `${API_URL}${existingProfile.profile_image_url}` : null
  );

  const [avatarAsset, setAvatarAsset] = useState<ImagePicker.ImagePickerAsset>();
  const [coverAsset, setCoverAsset] = useState<ImagePicker.ImagePickerAsset>();
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);

  useEffect(() => {
    if (existingProfile?.settings?.ping_privacy || !userToken) return;
    const controller = new AbortController();
    void axios.get(`${API_URL}/users/me/settings`, {
      headers: { Authorization: `Bearer ${userToken}` }, signal: controller.signal,
    }).then(({ data }) => {
      if (!controller.signal.aborted) setPingPrivacy(current => current ?? data.ping_privacy);
    }).catch(() => {});
    return () => controller.abort();
  }, [existingProfile?.settings?.ping_privacy, userToken]);

  // Username Logic
  const [isCheckingUser, setIsCheckingUser] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(true);

  useEffect(() => {
    if (username === existingProfile?.username) { setUsernameAvailable(true); return; }
    if (!username || username.length < 3) { setUsernameAvailable(null); return; }

    const delayDebounceFn = setTimeout(async () => {
      setIsCheckingUser(true);
      try {
        const res = await axios.get(`${API_URL}/auth/check/${username}`);
        setUsernameAvailable(res.data.available);
      } catch (err) {
        // [PuPa FIX] If API fails (endpoint missing), assume valid so user isn't stuck
        console.log("Username check skipped");
        setUsernameAvailable(true);
      }
      setIsCheckingUser(false);
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [username]);

  const pickImage = async (cover = false) => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: cover ? [3, 1] : [1, 1],
      quality: 0.5,
    });
    if (!result.canceled) {
      if (cover) setCoverAsset(result.assets[0]);
      else { setAvatarAsset(result.assets[0]); setImage(result.assets[0].uri); }
    }
  };

  const handleSave = async () => {
    if (usernameAvailable === false) {
        Alert.alert("Taken 😬", "That handle is already famous. Pick another.");
        return;
    }

    setLoading(true);
    try {
      const avatar_media_key = avatarAsset ? await uploadMedia(avatarAsset, userToken) : undefined;
      const cover_media_key = coverAsset ? await uploadMedia(coverAsset, userToken) : undefined;
      await axios.put(`${API_URL}/users/me`, {
        full_name: fullName,
        username: username,
        bio: bio,
        ping_privacy: privacyChanged ? pingPrivacy : undefined,
        ...(!existingProfile?.student_verified ? { college_name: college === 'Select Campus' ? null : college } : {}),
        partner_details: course,
        ...(isBusiness ? { address, contact_details: contactDetails } : {}),
        avatar_media_key, cover_media_key
      }, { headers: { Authorization: `Bearer ${userToken}` } });

      Alert.alert("Glow Up ✨", "Profile updated successfully!");
      navigation.goBack();

    } catch (error: any) {
      console.log(error);
      Alert.alert("Error", "Could not save changes.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Edit Profile</Text>
        <TouchableOpacity onPress={handleSave} disabled={loading || usernameAvailable === false}>
          {loading ? <ActivityIndicator color={colors.accent} /> : <Text style={styles.saveText}>Done</Text>}
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{flex: 1}}>
        <ScrollView contentContainerStyle={styles.content}>

          <TouchableOpacity accessibilityLabel="Change cover photo" onPress={() => void pickImage(true)}>
            {(coverAsset || existingProfile?.cover_image_url) && <Image source={{ uri: coverAsset?.uri ?? API_URL + existingProfile.cover_image_url }}
              style={{ width: '100%', aspectRatio: 3, borderRadius: radius.control }} />}
            <Text style={{ color: colors.link, paddingVertical: space.sm }}>Change cover photo</Text>
          </TouchableOpacity>
          {/* AVATAR */}
          <View style={styles.avatarSection}>
            <TouchableOpacity onPress={() => void pickImage()} style={styles.avatarWrapper}>
              {image ? (
                <Image source={{ uri: image }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.placeholder]}>
                    <Text style={styles.placeholderText}>{fullName.charAt(0) || "U"}</Text>
                </View>
              )}
              <View style={styles.editBadge}>
                <Ionicons name="camera" size={sizes.metadata} color={colors.onAccent} />
              </View>
            </TouchableOpacity>
            <Text style={styles.changePhotoText}>Change Profile Photo</Text>
          </View>

          {/* FIELDS */}
          <View style={styles.form}>

            {/* NAME */}
            <View style={styles.inputGroup}>
                <Text style={styles.label}>Name</Text>
                <TextInput
                    style={styles.input}
                    value={fullName}
                    onChangeText={setFullName}
                    placeholder="What do friends call you?"
                />
            </View>

            {/* USERNAME */}
            <View style={styles.inputGroup}>
                <Text style={styles.label}>Handle</Text>
                <View style={styles.rowInput}>
                    <Text style={styles.prefix}>@</Text>
                    <TextInput
                        style={[styles.input, {flex: 1, paddingLeft: space.xs}]}
                        value={username}
                        onChangeText={setUsername}
                        placeholder="unique_vibes_only"
                        autoCapitalize="none"
                    />
                    {isCheckingUser ? <ActivityIndicator size="small" color={colors.accent} /> : (
                        username !== existingProfile?.username && (
                            usernameAvailable ? <Ionicons name="checkmark-circle" size={sizes.icon} color={colors.success} /> :
                            <Ionicons name="close-circle" size={sizes.icon} color={colors.danger} />
                        )
                    )}
                </View>
            </View>

            {/* BIO */}
            <View style={styles.inputGroup}>
                <Text style={styles.label}>Bio</Text>
                <TextInput
                    style={[styles.input, styles.bioInput]}
                    value={bio}
                    onChangeText={setBio}
                    placeholder="Flex your skills or drop a quote... ✨"
                    multiline
                    maxLength={150}
                />
                <Text style={styles.charCount}>{bio.length}/150</Text>
            </View>

            {/* CAMPUS */}
            <View style={styles.inputGroup}>
                <Text style={styles.label}>Campus</Text>
                <TouchableOpacity style={styles.dropdown} disabled={existingProfile?.student_verified} onPress={() => setModalVisible(true)}>
                    <Text style={[styles.dropdownText, college === 'Select Campus' && {color: colors.muted}]}>{college}</Text>
                    <Ionicons name="chevron-down" size={sizes.icon} color={colors.muted} />
                </TouchableOpacity>
            </View>

            {isBusiness && <View style={styles.inputGroup}><Text style={styles.label}>Public business contact (optional)</Text><TextInput accessibilityLabel="Public business contact" style={styles.input} value={contactDetails} onChangeText={setContactDetails} maxLength={300} placeholder="Phone, email or website students may use" multiline /><Text>Shown to people who can view your business profile.</Text></View>}
            {isBusiness && <View style={styles.inputGroup}><Text style={styles.label}>Business address</Text><TextInput accessibilityLabel="Business address" style={styles.input} value={address} onChangeText={setAddress} maxLength={500} placeholder="Address students can visit" multiline /></View>}

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Ping privacy</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                {pingModes.map(([value, label]) => <TouchableOpacity key={value} disabled={loading}
                  accessibilityState={{ selected: pingPrivacy === value }} onPress={() => { setPingPrivacy(value); setPrivacyChanged(true); }}
                  style={{ paddingHorizontal: space.md, borderRadius: radius.round,
                    backgroundColor: pingPrivacy === value ? colors.accent : colors.raised }}>
                  <Text style={{ color: pingPrivacy === value ? colors.onAccent : colors.text }}>{label}</Text>
                </TouchableOpacity>)}
              </View>
            </View>

            {/* STATUS */}
            <View style={styles.inputGroup}>
                <Text style={styles.label}>{isBusiness ? 'Business / college details' : 'Status / Course'}</Text>
                <TextInput
                    style={styles.input}
                    value={course}
                    onChangeText={setCourse}
                    placeholder={isBusiness ? 'Category, opening hours or what you offer' : 'e.g. CS • 3rd Year'}
                />
            </View>

          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* COLLEGE PICKER */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
                <Text style={styles.modalTitle}>Select Campus 🎓</Text>
                <FlatList
                    data={colleges.length ? [...colleges.map(item => item.name), 'Other'] : COLLEGES}
                    keyExtractor={(item) => item}
                    renderItem={({item}) => (
                        <TouchableOpacity style={styles.modalItem} onPress={() => { setCollege(item); setModalVisible(false); }}>
                            <Text style={styles.modalItemText}>{item}</Text>
                            {college === item && <Ionicons name="checkmark" size={sizes.icon} color={colors.accent} />}
                        </TouchableOpacity>
                    )}
                />
                <TouchableOpacity style={styles.closeBtn} onPress={() => setModalVisible(false)}>
                    <Text style={{color: colors.muted}}>Cancel</Text>
                </TouchableOpacity>
            </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, paddingTop: 0 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: space.gutter, borderBottomWidth: 1, borderBottomColor: colors.line },
  title: { fontSize: typography.section.fontSize, fontWeight: '700' },
  cancelText: { fontSize: typography.body.fontSize, color: colors.text },
  saveText: { fontSize: typography.body.fontSize, color: colors.link, fontWeight: 'bold' },

  content: { padding: space.lg },

  avatarSection: { alignItems: 'center', marginBottom: space.lg },
  avatarWrapper: { position: 'relative' },
  avatar: { width: sizes.avatar.profile, height: sizes.avatar.profile, borderRadius: radius.round },
  placeholder: { width: sizes.avatar.profile, height: sizes.avatar.profile, borderRadius: radius.round, backgroundColor: colors.raised, justifyContent: 'center', alignItems: 'center' },
  placeholderText: { fontSize: typography.brand.fontSize, color: colors.link, fontWeight: 'bold' },
  editBadge: { position: 'absolute', bottom: 0, right: 5, backgroundColor: colors.accent, width: 28, height: 28, borderRadius: radius.media, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: colors.line },
  changePhotoText: { color: colors.link, marginTop: space.md, fontWeight: '600', fontSize: typography.caption.fontSize },

  form: { marginTop: space.md },
  inputGroup: { marginBottom: space.lg },
  label: { fontSize: typography.caption.fontSize, color: colors.muted, fontWeight: '600', marginBottom: space.sm, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { borderBottomWidth: 1, borderBottomColor: colors.control, paddingVertical: space.sm, fontSize: typography.body.fontSize, color: colors.text },
  rowInput: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.control },
  prefix: { fontSize: typography.body.fontSize, color: colors.muted, fontWeight: 'bold' },

  bioInput: { textAlignVertical: 'top', minHeight: 60, backgroundColor: colors.surface, borderRadius: radius.small, padding: space.md, borderBottomWidth: 0, marginTop: space.xs },
  charCount: { alignSelf: 'flex-end', marginTop: space.xs, color: colors.muted, fontSize: typography.caption.fontSize },

  dropdown: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: colors.line },
  dropdownText: { fontSize: typography.body.fontSize, color: colors.text },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: colors.surface, padding: space.lg, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '50%' },
  modalTitle: { fontSize: typography.section.fontSize, fontWeight: 'bold', marginBottom: space.gutter, textAlign: 'center' },
  modalItem: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: space.gutter, borderBottomWidth: 1, borderBottomColor: colors.line },
  modalItemText: { fontSize: typography.body.fontSize, color: colors.text },
  closeBtn: { marginTop: space.lg, alignItems: 'center', padding: space.md },
});
