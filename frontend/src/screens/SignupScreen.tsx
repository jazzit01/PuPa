import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  KeyboardAvoidingView, Platform, Alert, ScrollView, ActivityIndicator, Modal, FlatList
} from 'react-native';
import axios from 'axios';
import * as Location from 'expo-location';
import DateTimePicker from '@react-native-community/datetimepicker'; 
import { Ionicons } from '@expo/vector-icons';

// ⚠️ REPLACE WITH YOUR LAPTOP IP
const API_URL = 'http://10.67.94.150:8000'; 

interface Props {
  onNavigate: (screen: 'login' | 'signup') => void;
}

const COLLEGE_LIST = ["MIT Pune", "COEP", "Symbiosis", "Sinhgad Institute", "Other"];
const CATEGORY_LIST = ["Food & Cafe", "Stationery & Books", "Hostel & PG", "Hangout Spots", "College"];
const GENDER_LIST = ["Male", "Female", "Other", "Prefer not to say"];

export default function SignupScreen({ onNavigate }: Props) {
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
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'yearly' | 'free_tier'>('monthly');
  const [address, setAddress] = useState('');
  const [location, setLocation] = useState<{lat: number, long: number} | null>(null);
  const [locLoading, setLocLoading] = useState(false);

  // --- USERNAME CHECKER ---
  const [isCheckingUser, setIsCheckingUser] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<'college' | 'category' | 'gender'>('college');

  // --- 1. USERNAME LIVE CHECK ---
  useEffect(() => {
    if (!username) {
      setUsernameAvailable(null);
      return;
    }
    // Regex: Alphanumeric + Underscore + Dot. NO Spaces.
    const validFormat = /^[a-zA-Z0-9_.]+$/.test(username);
    if (!validFormat) {
      setUsernameAvailable(false); 
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      if (username.length < 3) return;
      setIsCheckingUser(true);
      try {
        const res = await axios.get(`${API_URL}/auth/check/${username}`);
        setUsernameAvailable(res.data.available);
      } catch (err) {
        console.log("Check error", err);
      }
      setIsCheckingUser(false);
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [username]);

  // --- DATE PICKER ---
  const onDateChange = (event: any, selectedDate?: Date) => {
    setShowDatePicker(false);
    if (selectedDate) {
      setDob(selectedDate);
      setDobLabel(selectedDate.toDateString());
      setErrors({...errors, dob: false});
    }
  };

  // --- LOCATION ---
  const getLocation = async () => {
    setLocLoading(true);
    try {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert("Permission Denied", "Location needed for business verification.");
        setLocLoading(false); return;
      }
      let loc = await Location.getCurrentPositionAsync({});
      setLocation({ lat: loc.coords.latitude, long: loc.coords.longitude });
      setErrors({...errors, address: false});
    } catch (err) {
      Alert.alert("Error", "Could not fetch location.");
    }
    setLocLoading(false);
  };

  const validatePassword = (pwd: string) => {
    const regex = /^(?=.*[0-9])(?=.*[a-zA-Z]).{8,}$/;
    return regex.test(pwd);
  };

  const validateEmail = (email: string) => {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return regex.test(email);
  }

  // --- SUBMIT HANDLER ---
  const handleSignup = async () => {
    let newErrors: {[key: string]: boolean} = {};
    let hasError = false;

    // A. Universal Fields
    if (!fullName) { newErrors.fullName = true; hasError = true; }
    if (!username) { newErrors.username = true; hasError = true; }
    
    // EMAIL CHECK
    if (!email) { 
      newErrors.email = true; hasError = true; 
    } else if (!validateEmail(email)) {
      Alert.alert("Invalid Email", "Please double check your email address.");
      newErrors.email = true; hasError = true;
    }

    if (!password) { newErrors.password = true; hasError = true; }
    if (!dobLabel) { newErrors.dob = true; hasError = true; }

    // B. Specifics
    if (isPartnerMode) {
      if (partnerCategory === 'Select Category') { newErrors.category = true; hasError = true; }
      if (!address) { newErrors.address = true; hasError = true; }
    } else {
      if (gender === 'Select Gender') { newErrors.gender = true; hasError = true; }
    }

    setErrors(newErrors);

    if (hasError) {
      // Alert logic is handled by individual checks or visual red borders
      return;
    }

    if (usernameAvailable === false) {
      Alert.alert("Username Taken", "Please choose a different username.");
      return;
    }
    if (!validatePassword(password)) {
      Alert.alert("Weak Password", "8+ characters with letters and numbers.");
      setErrors({...newErrors, password: true});
      return;
    }

    try {
      setLoading(true);
      
      let finalPlan = selectedPlan;
      if (isPartnerMode && partnerCategory === "College") {
        finalPlan = "free_tier";
      }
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
        selected_plan: isPartnerMode ? finalPlan : null,
        college_name: (!isPartnerMode && collegeName !== 'Select College') ? collegeName : null,
      };

      await axios.post(`${API_URL}/auth/signup`, payload);
      setLoading(false);
      Alert.alert("Welcome! 🎉", "Account created successfully.");
      onNavigate('login');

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
    if (modalType === 'college') return COLLEGE_LIST;
    if (modalType === 'category') return CATEGORY_LIST;
    return GENDER_LIST;
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.formContainer}>
          <Text style={styles.logo}>PuPa</Text>
          <Text style={styles.subtitle}>Create Account</Text>

          <View style={styles.toggleContainer}>
            <TouchableOpacity onPress={() => setIsPartnerMode(false)} style={[styles.toggleBtn, !isPartnerMode && styles.toggleActive]}>
              <Text style={[styles.toggleText, !isPartnerMode && styles.textActive]}>Personal</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setIsPartnerMode(true)} style={[styles.toggleBtn, isPartnerMode && styles.toggleActive]}>
              <Text style={[styles.toggleText, isPartnerMode && styles.textActive]}>Partner/Business</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.section}>
            {/* FULL NAME */}
            <Text style={styles.label}>{isPartnerMode ? "Business Name" : "Full Name"}</Text>
            <TextInput 
              style={[styles.input, errors.fullName && styles.inputError]} 
              placeholder={isPartnerMode ? "Your Business Name" : "Your Full Name"} 
              value={fullName} 
              onChangeText={(t) => {setFullName(t); setErrors({...errors, fullName: false})}} 
            />
            
            {/* USERNAME */}
            <Text style={styles.label}>Username</Text>
            <View style={[styles.usernameContainer, (errors.username || usernameAvailable === false) && styles.inputError]}>
              <TextInput 
                style={[styles.input, {flex: 1, borderWidth: 0}]} 
                placeholder="@unique_handle" 
                value={username} 
                onChangeText={(t) => {setUsername(t); setErrors({...errors, username: false})}} 
                autoCapitalize="none" 
              />
              <View style={styles.iconRight}>
                {isCheckingUser ? <ActivityIndicator size="small" color="#008080" /> :
                  (usernameAvailable === true ? <Ionicons name="checkmark-circle" size={24} color="green" /> :
                   usernameAvailable === false ? <Ionicons name="close-circle" size={24} color="red" /> : null)
                }
              </View>
            </View>
            {/* USERNAME STATUS TEXT */}
            <View style={{marginTop: 2}}>
                {usernameAvailable === false && <Text style={{color:'red', fontSize:12}}>Username taken ❌</Text>}
                {usernameAvailable === true && <Text style={{color:'green', fontSize:12}}>Available! ✅</Text>}
            </View>
            
            {/* EMAIL */}
            <Text style={styles.label}>Email</Text>
            <TextInput 
              style={[styles.input, errors.email && styles.inputError]} 
              placeholder="you@example.com" 
              value={email} 
              onChangeText={(t) => {setEmail(t); setErrors({...errors, email: false})}} 
              keyboardType="email-address" 
              autoCapitalize="none" 
            />
            
            {/* PASSWORD */}
            <Text style={styles.label}>Password</Text>
            <TextInput 
              style={[styles.input, errors.password && styles.inputError]} 
              placeholder="Min 8 chars (Secret 🤫)" 
              value={password} 
              onChangeText={(t) => {setPassword(t); setErrors({...errors, password: false})}} 
              secureTextEntry={true} 
            />
            
            {/* DOB */}
            <Text style={styles.label}>Date of Birth</Text>
            <TouchableOpacity style={[styles.input, errors.dob && styles.inputError]} onPress={() => setShowDatePicker(true)}>
               <Text style={{color: dobLabel ? '#000' : '#999', paddingTop: 3}}>
                 {dobLabel || "Select Date"}
               </Text>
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
                  placeholder="City, Area or Street" 
                  value={address} 
                  onChangeText={(t) => {setAddress(t); setErrors({...errors, address: false})}} 
                />
                <TouchableOpacity style={styles.locBtn} onPress={getLocation}>
                  {locLoading ? <ActivityIndicator color="#008080" /> : <Text style={{fontSize: 20}}>📍</Text>}
                </TouchableOpacity>
              </View>

              {partnerCategory !== "College" ? (
                <View style={{marginTop: 15}}>
                  <Text style={styles.label}>Select Plan</Text>
                  <View style={styles.row}>
                    <TouchableOpacity onPress={() => setSelectedPlan('monthly')} style={[styles.planBtn, selectedPlan === 'monthly' && styles.planSelected]}>
                      <Text style={[styles.planText, selectedPlan === 'monthly' && styles.textSelected]}>Monthly (₹999)</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => setSelectedPlan('yearly')} style={[styles.planBtn, selectedPlan === 'yearly' && styles.planSelected]}>
                      <Text style={[styles.planText, selectedPlan === 'yearly' && styles.textSelected]}>Yearly (₹9999)</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <View style={styles.freeBadge}>
                  <Text style={styles.freeText}>✨ Free Partner Account</Text>
                </View>
              )}
            </View>
          )}

          <TouchableOpacity style={styles.button} onPress={handleSignup} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Sign Up</Text>}
          </TouchableOpacity>

          <TouchableOpacity onPress={() => onNavigate('login')} style={styles.footer}>
            <Text style={styles.linkText}>Already have an account? <Text style={{color: '#008080', fontWeight: 'bold'}}>Login</Text></Text>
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
            <TouchableOpacity style={styles.closeBtn} onPress={() => setModalVisible(false)}>
              <Text style={{color: 'red'}}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: 60, paddingHorizontal: 20 },
  formContainer: { width: '100%', maxWidth: 400, alignSelf: 'center', paddingBottom: 50 },
  logo: { fontSize: 32, fontWeight: 'bold', color: '#008080', textAlign: 'center' },
  subtitle: { fontSize: 18, color: '#333', textAlign: 'center', marginBottom: 20, fontWeight: '600' },
  toggleContainer: { flexDirection: 'row', backgroundColor: '#f0f0f0', borderRadius: 10, padding: 4, marginBottom: 20 },
  toggleBtn: { flex: 1, padding: 10, alignItems: 'center', borderRadius: 8 },
  toggleActive: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 },
  toggleText: { color: '#888', fontWeight: '600' },
  textActive: { color: '#000' },
  section: { marginBottom: 10 },
  label: { fontSize: 14, fontWeight: '600', color: '#333', marginBottom: 5, marginTop: 10 },
  input: { backgroundColor: '#F5F5F5', borderRadius: 10, padding: 14, fontSize: 16, borderWidth: 1, borderColor: '#E0E0E0', justifyContent: 'center' },
  inputError: { borderColor: 'red', borderWidth: 1, backgroundColor: '#fff0f0' },
  dropdown: { backgroundColor: '#F5F5F5', padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#E0E0E0', flexDirection: 'row', justifyContent: 'space-between' },
  dropdownText: { fontSize: 16, color: '#333' },
  button: { backgroundColor: '#008080', padding: 16, borderRadius: 30, alignItems: 'center', marginTop: 25 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  footer: { marginTop: 20, alignItems: 'center' },
  linkText: { color: '#666', fontSize: 15 },
  specialSection: { marginTop: 10, padding: 15, backgroundColor: '#e0f2f1', borderRadius: 12 },
  sectionTitle: { marginBottom: 5, fontWeight: 'bold', color: '#004d40', fontSize: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  locBtn: { backgroundColor: '#fff', padding: 12, borderRadius: 10, marginLeft: 10, borderWidth: 1, borderColor: '#008080' },
  planBtn: { flex: 0.48, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: '#008080', alignItems: 'center' },
  planSelected: { backgroundColor: '#008080' },
  planText: { color: '#008080', fontWeight: '600' },
  textSelected: { color: '#fff' },
  freeBadge: { marginTop: 10, padding: 10, backgroundColor: '#d1fae5', borderRadius: 8, alignItems: 'center' },
  freeText: { color: '#065f46', fontWeight: 'bold' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', padding: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '50%' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 15, textAlign: 'center' },
  modalItem: { padding: 15, borderBottomWidth: 1, borderBottomColor: '#eee' },
  modalItemText: { fontSize: 16 },
  closeBtn: { marginTop: 20, alignItems: 'center', padding: 10 },
  usernameContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F5F5F5', borderRadius: 10, borderWidth: 1, borderColor: '#E0E0E0' },
  iconRight: { position: 'absolute', right: 15 }
});