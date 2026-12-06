import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sizes, space, radius, typography } from '../design/tokens';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { SafeAreaView, Text, TextInput, TouchableOpacity } from '../design/primitives';
import { useCatalog } from '../hooks/useCatalog';
import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet, View, KeyboardAvoidingView, Platform, Alert, ScrollView, ActivityIndicator, Modal, FlatList } from 'react-native';
import axios from 'axios';
import * as Location from 'expo-location';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Icon as Ionicons } from '../design/Icon';
import { authClient, authErrorMessage, retryAuthOnce } from '../api/auth';
import { API_URL } from '../config';

// Fix: Remove onNavigate
interface Props {
  navigation: any;
}

const COLLEGE_LIST = ["MIT Pune", "COEP", "Symbiosis", "Sinhgad Institute", "Other"];
const CATEGORY_LIST = ["Food & Cafe", "Stationery & Books", "Hostel & PG", "Hangout Spots", "College"];
const GENDER_LIST = ["Male", "Female", "Other", "Prefer not to say"];

export default function SignupScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();

  const colleges = useCatalog('college');
  const categories = useCatalog('category');
  const [loading, setLoading] = useState(false);
  const [signupError, setSignupError] = useState('');
  const submitting = useRef(false);
  const [isPartnerMode, setIsPartnerMode] = useState(false);

  // --- FORM STATE ---
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{[key: string]: boolean}>({});

  // --- DYNAMIC FIELDS ---
  const [dob, setDob] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [dobLabel, setDobLabel] = useState('');

  const [gender, setGender] = useState('Select Gender');
  const [collegeName, setCollegeName] = useState('Select College');

  const [partnerCategory, setPartnerCategory] = useState('Select Category');
  const [address, setAddress] = useState('');
  const [location, setLocation] = useState<{lat: number, long: number} | null>(null);
  const [locLoading, setLocLoading] = useState(false);

  // --- USERNAME CHECKER ---
  const [isCheckingUser, setIsCheckingUser] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<'college' | 'category' | 'gender'>('college');

  useEffect(() => {
    if (!username) { setUsernameAvailable(null); return; }

    // Reset while typing
    setUsernameAvailable(null);

    const delayDebounceFn = setTimeout(async () => {
      if (username.length < 3) return;
      setIsCheckingUser(true);
      try {
        const res = await axios.get(`${API_URL}/auth/check/${username}`);
        setUsernameAvailable(res.data.available);
      } catch (err) {
        console.log(err);
      }
      setIsCheckingUser(false);
    }, 500);
    return () => clearTimeout(delayDebounceFn);
  }, [username]);

  const onDateChange = (event: any, selectedDate?: Date) => {
    setShowDatePicker(false);
    if (selectedDate) {
      setDob(selectedDate);
      setDobLabel(selectedDate.toDateString());
      setErrors({...errors, dob: false});
    }
  };

  const getLocation = async () => {
    setLocLoading(true);
    try {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { Alert.alert("Permission Denied"); setLocLoading(false); return; }

      let loc = await Location.getCurrentPositionAsync({});
      setLocation({ lat: loc.coords.latitude, long: loc.coords.longitude });

      let geocode = await Location.reverseGeocodeAsync({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude
      });

      if (geocode.length > 0) {
        const g = geocode[0];
        const formattedAddress = `${g.name || ''} ${g.street || ''}, ${g.city || ''} ${g.region || ''}`.trim();
        setAddress(formattedAddress);
        setErrors({...errors, address: false});
      }

    } catch (err) { Alert.alert("Error", "Could not fetch location."); }
    setLocLoading(false);
  };

  const validatePassword = (pwd: string) => /^(?=.*[0-9])(?=.*[a-zA-Z]).{8,}$/.test(pwd);
  const validateEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const canSubmit = Boolean(fullName.trim() && username.trim() && email.trim() && password && dobLabel &&
    (isPartnerMode ? partnerCategory !== 'Select Category' && address.trim() : gender !== 'Select Gender'));

  const handleSignup = async () => {
    if (submitting.current || !canSubmit) return;
    let newErrors: {[key: string]: boolean} = {};
    let hasError = false;

    if (!fullName) { newErrors.fullName = true; hasError = true; }
    if (!username) { newErrors.username = true; hasError = true; }
    if (!email || !validateEmail(email.trim())) { newErrors.email = true; hasError = true; }
    if (!password) { newErrors.password = true; hasError = true; }
    if (!dobLabel) { newErrors.dob = true; hasError = true; }

    if (isPartnerMode) {
      if (partnerCategory === 'Select Category') { newErrors.category = true; hasError = true; }
      if (!address) { newErrors.address = true; hasError = true; }
    } else {
      if (gender === 'Select Gender') { newErrors.gender = true; hasError = true; }
    }

    setErrors(newErrors);
    if (hasError) return;

    if (usernameAvailable === false) { Alert.alert("Username Taken", "Please choose another handle."); return; }
    if (!validatePassword(password)) { Alert.alert("Weak Password", "8+ chars, letters & numbers."); return; }

    const formattedDOB = dob.toISOString().split('T')[0];

    const payload = {
      email: email.trim(),
      password,
      username: username.trim(),
      full_name: fullName.trim(),
      dob: formattedDOB,
      gender: isPartnerMode ? "Other" : (gender === 'Select Gender' ? "Prefer not to say" : gender),
      user_type: isPartnerMode ? "partner" : "normal",
      partner_details: isPartnerMode ? `Category: ${partnerCategory}` : null,
      address: isPartnerMode ? address.trim() : null,
      latitude: isPartnerMode && location ? location.lat : null,
      longitude: isPartnerMode && location ? location.long : null,
      college_name: (!isPartnerMode && collegeName !== 'Select College') ? collegeName : null,
      selected_plan: null as string | null
    };

    // Introductory registration is free for every business category.
    if (isPartnerMode) payload.selected_plan = "free_tier";
    createAccountDirectly(payload);
  };

  const createAccountDirectly = async (payload: any) => {
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setSignupError('');
    try {
        await retryAuthOnce(() => authClient.post(`${API_URL}/auth/signup`, payload));
        Alert.alert("Welcome! 🎉", "Account created successfully.");
        navigation.navigate('Login');
    } catch (error) {
        setSignupError(authErrorMessage(error, 'Couldn’t create your account. Try again.'));
    } finally {
        submitting.current = false;
        setLoading(false);
    }
  };

  const openDropdown = (type: 'college' | 'category' | 'gender') => { setModalType(type); setModalVisible(true); };
  const handleSelection = (item: string) => {
    if (modalType === 'college') setCollegeName(item);
    else if (modalType === 'category') { setPartnerCategory(item); setErrors({...errors, category: false}); }
    else { setGender(item); setErrors({...errors, gender: false}); }
    setModalVisible(false);
  };
  const getListData = () => {
    if (modalType === 'college') return colleges.length ? [...colleges.map(item => item.name), 'Other'] : COLLEGE_LIST;
    if (modalType === 'category') return categories.length ? [...new Set([...categories.map(item => item.name), 'College'])] : CATEGORY_LIST;
    return GENDER_LIST;
  };

  return (
    <SafeAreaView><KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.formContainer}>
          <Text accessibilityRole="header" style={styles.logo}>WSON<Text style={{ color: colors.link }}>.</Text></Text>
          <Text style={styles.subtitle}>Create Account</Text>

          <View style={styles.toggleContainer}>
            <TouchableOpacity onPress={() => setIsPartnerMode(false)} style={[styles.toggleBtn, !isPartnerMode && styles.toggleActive]}>
              <Text style={[styles.toggleText, !isPartnerMode && styles.textActive]}>Personal</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setIsPartnerMode(true)} style={[styles.toggleBtn, isPartnerMode && styles.toggleActive]}>
              <Text style={[styles.toggleText, isPartnerMode && styles.textActive]}>Partner/Business</Text>
            </TouchableOpacity>
          </View>

          {isPartnerMode && <Text style={{ color: colors.muted, lineHeight: typography.body.lineHeight, marginVertical: space.md }}>Free registration · verification by review</Text>}

          <View style={styles.section}>
            <Text style={styles.label}>{isPartnerMode ? "Business Name" : "Full Name"}</Text>
            <TextInput style={[styles.input, errors.fullName && styles.inputError]} placeholder={isPartnerMode ? "Your Business Name" : "Your Full Name"} value={fullName} onChangeText={setFullName} />

            {/* USERNAME FIELD */}
            <Text style={styles.label}>Username</Text>
            <View style={[styles.usernameContainer, (errors.username || usernameAvailable === false) && styles.inputError]}>
              <TextInput
                style={[styles.input, {flex: 1, borderWidth: 0, paddingRight: 40}]}
                placeholder="@unique_handle"
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
              />
              <View style={styles.iconRight}>
                {isCheckingUser ? <ActivityIndicator size="small" color={colors.accent} /> :
                  (usernameAvailable === true ? <Ionicons name="checkmark-circle" size={sizes.icon} color={colors.success} /> :
                   usernameAvailable === false ? <Ionicons name="close-circle" size={sizes.icon} color={colors.danger} /> : null)
                }
              </View>
            </View>

            {/* --- VISIBLE STATUS TEXT --- */}
            {username.length > 2 && !isCheckingUser && (
                <View style={{marginTop: space.xs, marginLeft: space.xs}}>
                    {usernameAvailable === true ? (
                        <Text style={{color: colors.success, fontSize: typography.caption.fontSize, fontWeight: '600'}}>
                            ✓ Username available
                        </Text>
                    ) : usernameAvailable === false ? (
                        <Text style={{color: colors.danger, fontSize: typography.caption.fontSize, fontWeight: '600'}}>
                            ✗ Username already taken
                        </Text>
                    ) : null}
                </View>
            )}

            <Text style={styles.label}>Email</Text>
            <TextInput style={[styles.input, errors.email && styles.inputError]} placeholder="you@example.com" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />

            <Text style={styles.label}>Password</Text>
            <TextInput style={[styles.input, errors.password && styles.inputError]} placeholder="Min 8 chars (Secret 🤫)" value={password} onChangeText={setPassword} secureTextEntry={true} />

            <Text style={styles.label}>Date of Birth</Text>
            <TouchableOpacity style={[styles.input, errors.dob && styles.inputError]} onPress={() => setShowDatePicker(true)}>
               <Text style={{color: dobLabel ? colors.text : colors.muted, paddingTop: 3}}>{dobLabel || "Select Date"}</Text>
            </TouchableOpacity>
            {showDatePicker && <DateTimePicker value={dob} mode="date" display="default" onChange={onDateChange} maximumDate={new Date()} />}

            {!isPartnerMode && (
              <>
                <Text style={styles.label}>Gender</Text>
                <TouchableOpacity style={[styles.dropdown, errors.gender && styles.inputError]} onPress={() => openDropdown('gender')}>
                  <Text style={styles.dropdownText}>{gender}</Text>
                  <Text>▼</Text>
                </TouchableOpacity>
                <Text style={styles.label}>College (Optional)</Text>
                <TouchableOpacity style={styles.dropdown} onPress={() => openDropdown('college')}>
                  <Text style={styles.dropdownText}>{collegeName}</Text>
                  <Text>▼</Text>
                </TouchableOpacity>
              </>
            )}
          </View>

          {isPartnerMode && (
            <View style={styles.specialSection}>
              <Text style={styles.sectionTitle}>Business Details</Text>

              <Text style={styles.label}>Category</Text>
              <TouchableOpacity style={[styles.dropdown, errors.category && styles.inputError]} onPress={() => openDropdown('category')}>
                <Text style={styles.dropdownText}>{partnerCategory}</Text>
                <Text>▼</Text>
              </TouchableOpacity>

              <Text style={styles.label}>Address</Text>
              <View style={styles.row}>
                <TextInput
                  style={[styles.input, {flex: 1}, errors.address && styles.inputError]}
                  placeholder="Address"
                  value={address}
                  onChangeText={(t) => {setAddress(t); setErrors({...errors, address: false})}}
                />
                <TouchableOpacity style={styles.locBtn} onPress={getLocation}>
                  {locLoading ? <ActivityIndicator color={colors.accent} /> : <Text style={{fontSize: typography.heading.fontSize}}>📍</Text>}
                </TouchableOpacity>
              </View>
            </View>
          )}

          <TouchableOpacity style={styles.button} onPress={handleSignup} disabled={loading || !canSubmit} accessibilityState={{ busy: loading }}>
            <Text accessibilityLiveRegion="polite" style={styles.buttonText}>{loading ? 'Connecting to server...' : 'Create Account'}</Text>
          </TouchableOpacity>

          {!!signupError && <Text accessibilityRole="alert" style={styles.signupError}>{signupError}</Text>}
          {/* Fix: Use navigation.navigate */}
          <TouchableOpacity onPress={() => navigation.navigate('Login')} style={styles.footer}>
            <Text style={styles.linkText}>Already have an account? <Text style={{color: colors.link, fontWeight: 'bold'}}>Login</Text></Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <Modal transparent={true} visible={modalVisible} animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { paddingBottom: insets.bottom + space.gutter }]}>
            <Text style={styles.modalTitle}>Select Option</Text>
            <FlatList
              data={getListData()}
              keyExtractor={(item) => item}
              renderItem={({item}) => (
                <TouchableOpacity style={styles.modalItem} onPress={() => handleSelection(item)}>
                  <Text style={styles.modalItemText}>{item}</Text>
                </TouchableOpacity>
              )}
            />
            <TouchableOpacity style={styles.closeBtn} onPress={() => setModalVisible(false)}><Text style={{color: colors.danger}}>Close</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView></SafeAreaView>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, paddingTop: space.gutter, paddingHorizontal: space.gutter },
  formContainer: { width: '100%', maxWidth: sizes.formWidth, alignSelf: 'center', paddingBottom: space.lg },
  logo: { fontSize: 40, lineHeight: 48, letterSpacing: -2, fontWeight: '900', color: colors.text, textAlign: 'center' },
  subtitle: { fontSize: typography.section.fontSize, color: colors.text, textAlign: 'center', marginBottom: space.lg, fontWeight: '600' },
  toggleContainer: { flexDirection: 'row', backgroundColor: colors.raised, borderRadius: radius.control, padding: space.xs, marginBottom: space.lg },
  toggleBtn: { flex: 1, padding: space.md, alignItems: 'center', borderRadius: radius.small },
  toggleActive: { backgroundColor: colors.surface, shadowColor: colors.overlay, shadowOpacity: 0, shadowRadius: 2, elevation: 0 },
  toggleText: { color: colors.muted, fontWeight: '600' },
  textActive: { color: colors.text },
  section: { marginBottom: space.md },
  label: { fontSize: typography.label.fontSize, fontWeight: '600', color: colors.text, marginBottom: space.xs, marginTop: space.md },
  input: { backgroundColor: colors.surface, borderRadius: radius.control, padding: space.gutter, fontSize: typography.body.fontSize, borderWidth: 1, borderColor: colors.control, justifyContent: 'center' },
  inputError: { borderColor: colors.danger, borderWidth: 1, backgroundColor: colors.raised },
  dropdown: { backgroundColor: colors.surface, padding: space.gutter, borderRadius: radius.control, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', justifyContent: 'space-between' },
  dropdownText: { fontSize: typography.body.fontSize, color: colors.text },
  button: { minHeight: sizes.submit, backgroundColor: colors.accent, padding: space.gutter, borderRadius: radius.round, alignItems: 'center', marginTop: space.lg },
  buttonText: { color: colors.onAccent, fontSize: typography.body.fontSize, fontWeight: 'bold' },
  signupError: { ...typography.label, color: colors.danger, textAlign: 'center', marginTop: space.sm },
  footer: { marginTop: space.lg, alignItems: 'center' },
  linkText: { color: colors.muted, fontSize: typography.body.fontSize },
  specialSection: { marginTop: space.md, padding: space.gutter, backgroundColor: colors.raised, borderRadius: radius.control },
  sectionTitle: { marginBottom: space.xs, fontWeight: 'bold', color: colors.link, fontSize: typography.body.fontSize },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  locBtn: { backgroundColor: colors.surface, padding: space.md, borderRadius: radius.control, marginLeft: space.md, borderWidth: 1, borderColor: colors.accent },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: colors.surface, padding: space.lg, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '50%' },
  modalTitle: { fontSize: typography.section.fontSize, fontWeight: 'bold', marginBottom: space.gutter, textAlign: 'center' },
  modalItem: { padding: space.gutter, borderBottomWidth: 1, borderBottomColor: colors.line },
  modalItemText: { fontSize: typography.body.fontSize },
  closeBtn: { marginTop: space.lg, alignItems: 'center', padding: space.md },
  usernameContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.control, borderWidth: 1, borderColor: colors.control, position: 'relative' },
  iconRight: { position: 'absolute', right: 10 }
});
