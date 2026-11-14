import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { SafeAreaView, Text, TextInput, TouchableOpacity } from '../design/primitives';
import { useCatalog } from '../hooks/useCatalog';
import React, { useState, useEffect } from 'react';
import {
  StyleSheet, View, KeyboardAvoidingView, Platform, Alert, ScrollView, ActivityIndicator, Modal, FlatList } from 'react-native';
import axios from 'axios';
import * as Location from 'expo-location';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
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

  const colleges = useCatalog('college');
  const categories = useCatalog('category');
  const [loading, setLoading] = useState(false);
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

  const handleSignup = async () => {
    let newErrors: {[key: string]: boolean} = {};
    let hasError = false;

    if (!fullName) { newErrors.fullName = true; hasError = true; }
    if (!username) { newErrors.username = true; hasError = true; }
    if (!email || !validateEmail(email)) { newErrors.email = true; hasError = true; }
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
      email,
      password,
      username,
      full_name: fullName,
      dob: formattedDOB,
      gender: isPartnerMode ? "Other" : (gender === 'Select Gender' ? "Prefer not to say" : gender),
      user_type: isPartnerMode ? "partner" : "normal",
      partner_details: isPartnerMode ? `Category: ${partnerCategory}` : null,
      address: isPartnerMode ? address : null,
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
    setLoading(true);
    try {
        await axios.post(`${API_URL}/auth/signup`, payload);
        setLoading(false);
        Alert.alert("Welcome! 🎉", "Account created successfully.");
        // Fix: Use navigation.navigate
        navigation.navigate('Login');
    } catch (error: any) {
        setLoading(false);
        const msg = error.response?.data?.detail || "Signup Failed";
        Alert.alert("Error", Array.isArray(msg) ? msg[0].msg : msg);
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
          <Text style={styles.logo}>WSON</Text>
          <Text style={styles.subtitle}>Create Account</Text>

          <View style={styles.toggleContainer}>
            <TouchableOpacity onPress={() => setIsPartnerMode(false)} style={[styles.toggleBtn, !isPartnerMode && styles.toggleActive]}>
              <Text style={[styles.toggleText, !isPartnerMode && styles.textActive]}>Personal</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setIsPartnerMode(true)} style={[styles.toggleBtn, isPartnerMode && styles.toggleActive]}>
              <Text style={[styles.toggleText, isPartnerMode && styles.textActive]}>Partner/Business</Text>
            </TouchableOpacity>
          </View>

          {isPartnerMode && <Text style={{ color: colors.muted, lineHeight: 22, marginVertical: 12 }}>Business and college registration is free during the introductory period. Verification is reviewed separately.</Text>}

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
                  (usernameAvailable === true ? <Ionicons name="checkmark-circle" size={24} color={colors.success} /> :
                   usernameAvailable === false ? <Ionicons name="close-circle" size={24} color={colors.danger} /> : null)
                }
              </View>
            </View>

            {/* --- VISIBLE STATUS TEXT --- */}
            {username.length > 2 && !isCheckingUser && (
                <View style={{marginTop: 5, marginLeft: 5}}>
                    {usernameAvailable === true ? (
                        <Text style={{color: colors.success, fontSize: 12, fontWeight: '600'}}>
                            ✓ Username available
                        </Text>
                    ) : usernameAvailable === false ? (
                        <Text style={{color: colors.danger, fontSize: 12, fontWeight: '600'}}>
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
                  {locLoading ? <ActivityIndicator color={colors.accent} /> : <Text style={{fontSize: 20}}>📍</Text>}
                </TouchableOpacity>
              </View>
            </View>
          )}

          <TouchableOpacity style={styles.button} onPress={handleSignup} disabled={loading}>
            {loading ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.buttonText}>Create Account</Text>}
          </TouchableOpacity>

          {/* Fix: Use navigation.navigate */}
          <TouchableOpacity onPress={() => navigation.navigate('Login')} style={styles.footer}>
            <Text style={styles.linkText}>Already have an account? <Text style={{color: colors.accent, fontWeight: 'bold'}}>Login</Text></Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <Modal transparent={true} visible={modalVisible} animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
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
  container: { flex: 1, backgroundColor: colors.surface, paddingTop: 60, paddingHorizontal: 16 },
  formContainer: { width: '100%', maxWidth: 400, alignSelf: 'center', paddingBottom: 50 },
  logo: { fontSize: 26, fontWeight: 'bold', color: colors.accent, textAlign: 'center' },
  subtitle: { fontSize: 18, color: colors.text, textAlign: 'center', marginBottom: 20, fontWeight: '600' },
  toggleContainer: { flexDirection: 'row', backgroundColor: colors.raised, borderRadius: 10, padding: 4, marginBottom: 20 },
  toggleBtn: { flex: 1, padding: 10, alignItems: 'center', borderRadius: 8 },
  toggleActive: { backgroundColor: colors.surface, shadowColor: colors.overlay, shadowOpacity: 0, shadowRadius: 2, elevation: 0 },
  toggleText: { color: colors.muted, fontWeight: '600' },
  textActive: { color: colors.text },
  section: { marginBottom: 10 },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 5, marginTop: 10 },
  input: { backgroundColor: colors.surface, borderRadius: 10, padding: 14, fontSize: 16, borderWidth: 1, borderColor: colors.control, justifyContent: 'center' },
  inputError: { borderColor: colors.danger, borderWidth: 1, backgroundColor: colors.raised },
  dropdown: { backgroundColor: colors.surface, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', justifyContent: 'space-between' },
  dropdownText: { fontSize: 16, color: colors.text },
  button: { backgroundColor: colors.accent, padding: 16, borderRadius: 12, alignItems: 'center', marginTop: 25 },
  buttonText: { color: colors.onAccent, fontSize: 16, fontWeight: 'bold' },
  footer: { marginTop: 20, alignItems: 'center' },
  linkText: { color: colors.muted, fontSize: 15 },
  specialSection: { marginTop: 10, padding: 15, backgroundColor: colors.raised, borderRadius: 12 },
  sectionTitle: { marginBottom: 5, fontWeight: 'bold', color: colors.accent, fontSize: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  locBtn: { backgroundColor: colors.surface, padding: 12, borderRadius: 10, marginLeft: 10, borderWidth: 1, borderColor: colors.accent },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: colors.surface, padding: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '50%' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 15, textAlign: 'center' },
  modalItem: { padding: 15, borderBottomWidth: 1, borderBottomColor: colors.line },
  modalItemText: { fontSize: 16 },
  closeBtn: { marginTop: 20, alignItems: 'center', padding: 10 },
  usernameContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1, borderColor: colors.control, position: 'relative' },
  iconRight: { position: 'absolute', right: 10 }
});
