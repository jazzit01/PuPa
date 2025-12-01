import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  KeyboardAvoidingView, Platform, Alert, ScrollView, ActivityIndicator, Modal, FlatList
} from 'react-native';
import axios from 'axios';
import * as Location from 'expo-location';
import DateTimePicker from '@react-native-community/datetimepicker'; 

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

  // --- CORE FIELDS ---
  const [fullName, setFullName] = useState(''); 
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  
  // --- DATE PICKER LOGIC (Fixed) ---
  const [dob, setDob] = useState(new Date()); // Must be Date Object to prevent crash
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [dobLabel, setDobLabel] = useState(''); // What the user sees

  const onDateChange = (event: any, selectedDate?: Date) => {
    setShowDatePicker(false);
    if (selectedDate) {
      setDob(selectedDate);
      setDobLabel(selectedDate.toDateString()); // e.g. "Mon May 15 2000"
    }
  };
  
  // --- STUDENT FIELDS ---
  const [gender, setGender] = useState('Select Gender'); 
  const [collegeName, setCollegeName] = useState('Select College (Optional)');
  
  // --- PARTNER FIELDS ---
  const [partnerCategory, setPartnerCategory] = useState('Select Category');
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'yearly' | 'free_tier'>('monthly');
  const [address, setAddress] = useState('');
  const [location, setLocation] = useState<{lat: number, long: number} | null>(null);
  const [locLoading, setLocLoading] = useState(false);

  // Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<'college' | 'category' | 'gender'>('college');

  // --- LOCATION ---
  const getLocation = async () => {
    setLocLoading(true);
    try {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert("Permission Denied", "We need location to verify your business address.");
        setLocLoading(false); return;
      }
      let loc = await Location.getCurrentPositionAsync({});
      setLocation({ lat: loc.coords.latitude, long: loc.coords.longitude });
    } catch (err) {
      Alert.alert("Error", "Could not fetch location.");
    }
    setLocLoading(false);
  };

  // --- VALIDATION (Fixed Regex) ---
  const validatePassword = (pwd: string) => {
    // 1. At least 8 characters
    // 2. Contains at least one Letter
    // 3. Contains at least one Number
    // 4. Symbols (@#$%) are ALLOWED
    const regex = /^(?=.*[0-9])(?=.*[a-zA-Z]).{8,}$/;
    return regex.test(pwd);
  };

  const handleSignup = async () => {
    // 1. Client-Side Checks
    if (!fullName || !username || !email || !password || !dobLabel) {
      Alert.alert("Missing Info", "Please fill in all fields (including Birthday).");
      return;
    }
    // 2. Check Password
    if (!validatePassword(password)) {
      Alert.alert("Weak Password", "Password must be 8+ characters and include both letters and numbers.");
      return;
    }

    if (isPartnerMode) {
      if (partnerCategory === 'Select Category' || !address) {
         Alert.alert("Incomplete", "Partners must provide a Category and Address.");
         return;
      }
    } 

    try {
      setLoading(true);
      
      let finalPlan = selectedPlan;
      if (isPartnerMode && partnerCategory === "College") {
        finalPlan = "free_tier";
      }

      // Format Date for Backend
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
        
        college_name: (!isPartnerMode && collegeName !== 'Select College (Optional)') ? collegeName : null,
      };

      await axios.post(`${API_URL}/auth/signup`, payload);
      setLoading(false);
      Alert.alert("Success! 🎉", "Account created. Please login.");
      onNavigate('login');

    } catch (error: any) {
      setLoading(false);
      
      // --- ROBUST ERROR HANDLING (Fixes the crash) ---
      let errorMessage = "Signup Failed";
      const detail = error.response?.data?.detail;

      if (detail) {
        if (Array.isArray(detail)) {
          // Case 1: Pydantic Validation Error (Array)
          // It looks like: [{ msg: "Password too short", ... }]
          errorMessage = detail[0]?.msg || "Invalid data provided";
        } else if (typeof detail === 'string') {
          // Case 2: Custom Server Error (String)
          // It looks like: "Email already registered"
          errorMessage = detail;
        } else {
          // Case 3: Unknown Object
          errorMessage = JSON.stringify(detail);
        }
      }

      Alert.alert("Oof...", errorMessage);
    }
  };

  // Helpers
  const openDropdown = (type: 'college' | 'category' | 'gender') => { setModalType(type); setModalVisible(true); };
  const handleSelection = (item: string) => {
    if (modalType === 'college') setCollegeName(item);
    else if (modalType === 'category') setPartnerCategory(item);
    else setGender(item);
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
          <Text style={styles.subtitle}>Join the Community</Text>

          {/* TOGGLE */}
          <View style={styles.toggleContainer}>
            <TouchableOpacity onPress={() => setIsPartnerMode(false)} style={[styles.toggleBtn, !isPartnerMode && styles.toggleActive]}>
              <Text style={[styles.toggleText, !isPartnerMode && styles.textActive]}>Personal</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setIsPartnerMode(true)} style={[styles.toggleBtn, isPartnerMode && styles.toggleActive]}>
              <Text style={[styles.toggleText, isPartnerMode && styles.textActive]}>Partner/Business</Text>
            </TouchableOpacity>
          </View>

          {/* --- MAIN FORM --- */}
          <View style={styles.section}>
            <Text style={styles.label}>{isPartnerMode ? "Business Name" : "Full Name"}</Text>
            <TextInput style={styles.input} placeholder={isPartnerMode ? "e.g. Campus Cafe" : "What do the homies call you?"} placeholderTextColor="#999" value={fullName} onChangeText={setFullName} />
            
            <Text style={styles.label}>Username</Text>
            <TextInput style={styles.input} placeholder="@unique_handle ✨" placeholderTextColor="#999" value={username} onChangeText={setUsername} autoCapitalize="none" />
            
            <Text style={styles.label}>Email</Text>
            <TextInput style={styles.input} placeholder="Where the tea spills ☕" placeholderTextColor="#999" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
            
            <Text style={styles.label}>Password</Text>
            <TextInput 
                style={styles.input} 
                placeholder="8+ chars (Letters & Numbers) 🔒" 
                placeholderTextColor="#999" 
                value={password} 
                onChangeText={setPassword} 
                secureTextEntry={true} // ✅ Boolean Fix
            />
            
            {/* DATE PICKER BUTTON */}
            <Text style={styles.label}>Date of Birth</Text>
            <TouchableOpacity style={styles.input} onPress={() => setShowDatePicker(true)}>
               <Text style={{color: dobLabel ? '#000' : '#999', paddingTop: 3}}>
                 {dobLabel || "When did you drop? 🎂"}
               </Text>
            </TouchableOpacity>

            {/* THE ACTUAL PICKER (Conditional Render) */}
            {showDatePicker && (
              <DateTimePicker
                value={dob} // ✅ Must be Date Object
                mode="date"
                display="default"
                onChange={onDateChange}
                maximumDate={new Date()} 
              />
            )}

            {!isPartnerMode && (
              <>
                <Text style={styles.label}>Gender</Text>
                <TouchableOpacity style={styles.dropdown} onPress={() => openDropdown('gender')}>
                  <Text style={styles.dropdownText}>{gender}</Text>
                  <Text>▼</Text>
                </TouchableOpacity>

                <Text style={styles.label}>College</Text>
                <TouchableOpacity style={styles.dropdown} onPress={() => openDropdown('college')}>
                  <Text style={styles.dropdownText}>{collegeName}</Text>
                  <Text>▼</Text>
                </TouchableOpacity>
              </>
            )}
          </View>

          {/* --- PARTNER SPECIFICS --- */}
          {isPartnerMode && (
            <View style={styles.specialSection}>
              <Text style={styles.sectionTitle}>The Hotspot Details</Text>
              
              <Text style={styles.label}>Category</Text>
              <TouchableOpacity style={styles.dropdown} onPress={() => openDropdown('category')}>
                <Text style={styles.dropdownText}>{partnerCategory}</Text>
                <Text>▼</Text>
              </TouchableOpacity>

              <Text style={styles.label}>Address</Text>
              <View style={styles.row}>
                <TextInput style={[styles.input, {flex: 1}]} placeholder="Drop the location 📍" placeholderTextColor="#999" value={address} onChangeText={setAddress} />
                <TouchableOpacity style={styles.locBtn} onPress={getLocation}>
                  {locLoading ? <ActivityIndicator color="#008080" /> : <Text style={{fontSize: 20}}>📍</Text>}
                </TouchableOpacity>
              </View>
              {location && <Text style={styles.smallNote}>✅ Location Secured</Text>}

              {/* PAYMENT */}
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
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Join the Community 🚀</Text>}
          </TouchableOpacity>

          <TouchableOpacity onPress={() => onNavigate('login')} style={styles.footer}>
            <Text style={styles.linkText}>Already part of the squad? <Text style={{color: '#008080', fontWeight: 'bold'}}>Login</Text></Text>
          </TouchableOpacity>

        </View>
      </ScrollView>

      {/* MODAL */}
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
  smallNote: { fontSize: 12, color: 'green', marginTop: 5 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', padding: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '50%' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 15, textAlign: 'center' },
  modalItem: { padding: 15, borderBottomWidth: 1, borderBottomColor: '#eee' },
  modalItemText: { fontSize: 16 },
  closeBtn: { marginTop: 20, alignItems: 'center', padding: 10 },
});