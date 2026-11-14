import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TextInput, TouchableOpacity, SafeAreaView } from '../design/primitives';
import { useCatalog } from '../hooks/useCatalog';
import Image from '../components/MediaImage';
import React, { useState, useEffect } from 'react';
import {
  StyleSheet, View, ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, Modal, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';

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
  const [course, setCourse] = useState(existingProfile?.partner_details || '');
  const isBusiness = existingProfile?.user_type === 'partner';
  const [contactDetails, setContactDetails] = useState(existingProfile?.contact_details || '');
  const [address, setAddress] = useState(existingProfile?.address || '');

  const [image, setImage] = useState<string | null>(
    existingProfile?.profile_image_url ? `${API_URL}${existingProfile.profile_image_url}` : null
  );

  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);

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

  const pickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });
    if (!result.canceled) setImage(result.assets[0].uri);
  };

  const handleSave = async () => {
    if (usernameAvailable === false) {
        Alert.alert("Taken 😬", "That handle is already famous. Pick another.");
        return;
    }

    setLoading(true);
    try {
      let serverImageUrl = existingProfile?.profile_image_url;

      if (image && image.startsWith('file')) {
        const formData = new FormData();
        // @ts-ignore
        formData.append('file', { uri: image, name: 'profile.jpg', type: 'image/jpeg' });

        // [PuPa Note] Ensure backend has /posts/upload or /users/upload
        const uploadRes = await axios.post(`${API_URL}/posts/upload`, formData, {
          headers: { 'Content-Type': 'multipart/form-data', Authorization: `Bearer ${userToken}` }
        });
        serverImageUrl = uploadRes.data.url;
      }

      // [PuPa FIX] Use PUT /users/me to update
      await axios.put(`${API_URL}/users/me`, {
        full_name: fullName,
        username: username,
        bio: bio,
        college_name: college === 'Select Campus' ? null : college,
        partner_details: course,
        ...(isBusiness ? { address, contact_details: contactDetails } : {}),
        profile_image_url: serverImageUrl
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

          {/* AVATAR */}
          <View style={styles.avatarSection}>
            <TouchableOpacity onPress={pickImage} style={styles.avatarWrapper}>
              {image ? (
                <Image source={{ uri: image }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.placeholder]}>
                    <Text style={styles.placeholderText}>{fullName.charAt(0) || "U"}</Text>
                </View>
              )}
              <View style={styles.editBadge}>
                <Ionicons name="camera" size={14} color={colors.onAccent} />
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
                        style={[styles.input, {flex: 1, paddingLeft: 5}]}
                        value={username}
                        onChangeText={setUsername}
                        placeholder="unique_vibes_only"
                        autoCapitalize="none"
                    />
                    {isCheckingUser ? <ActivityIndicator size="small" color={colors.accent} /> : (
                        username !== existingProfile?.username && (
                            usernameAvailable ? <Ionicons name="checkmark-circle" size={20} color={colors.success} /> :
                            <Ionicons name="close-circle" size={20} color={colors.danger} />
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
                <TouchableOpacity style={styles.dropdown} onPress={() => setModalVisible(true)}>
                    <Text style={[styles.dropdownText, college === 'Select Campus' && {color: colors.muted}]}>{college}</Text>
                    <Ionicons name="chevron-down" size={20} color={colors.muted} />
                </TouchableOpacity>
            </View>

            {isBusiness && <View style={styles.inputGroup}><Text style={styles.label}>Public business contact (optional)</Text><TextInput accessibilityLabel="Public business contact" style={styles.input} value={contactDetails} onChangeText={setContactDetails} maxLength={300} placeholder="Phone, email or website students may use" multiline /><Text>Shown to people who can view your business profile.</Text></View>}
            {isBusiness && <View style={styles.inputGroup}><Text style={styles.label}>Business address</Text><TextInput accessibilityLabel="Business address" style={styles.input} value={address} onChangeText={setAddress} maxLength={500} placeholder="Address students can visit" multiline /></View>}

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
                            {college === item && <Ionicons name="checkmark" size={20} color={colors.accent} />}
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
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderBottomColor: colors.line },
  title: { fontSize: 17, fontWeight: '700' },
  cancelText: { fontSize: 16, color: colors.text },
  saveText: { fontSize: 16, color: colors.accent, fontWeight: 'bold' },

  content: { padding: 20 },

  avatarSection: { alignItems: 'center', marginBottom: 25 },
  avatarWrapper: { position: 'relative' },
  avatar: { width: 100, height: 100, borderRadius: 999 },
  placeholder: { width: 100, height: 100, borderRadius: 50, backgroundColor: colors.raised, justifyContent: 'center', alignItems: 'center' },
  placeholderText: { fontSize: 26, color: colors.accent, fontWeight: 'bold' },
  editBadge: { position: 'absolute', bottom: 0, right: 5, backgroundColor: colors.accent, width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: colors.line },
  changePhotoText: { color: colors.accent, marginTop: 10, fontWeight: '600', fontSize: 13 },

  form: { marginTop: 10 },
  inputGroup: { marginBottom: 20 },
  label: { fontSize: 13, color: colors.muted, fontWeight: '600', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { borderBottomWidth: 1, borderBottomColor: colors.control, paddingVertical: 8, fontSize: 16, color: colors.text },
  rowInput: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.control },
  prefix: { fontSize: 16, color: colors.muted, fontWeight: 'bold' },

  bioInput: { textAlignVertical: 'top', minHeight: 60, backgroundColor: colors.surface, borderRadius: 8, padding: 10, borderBottomWidth: 0, marginTop: 5 },
  charCount: { alignSelf: 'flex-end', marginTop: 5, color: colors.muted, fontSize: 12 },

  dropdown: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  dropdownText: { fontSize: 16, color: colors.text },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: colors.surface, padding: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '50%' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 15, textAlign: 'center' },
  modalItem: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: colors.line },
  modalItemText: { fontSize: 16, color: colors.text },
  closeBtn: { marginTop: 20, alignItems: 'center', padding: 10 },
});
