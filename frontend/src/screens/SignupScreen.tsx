import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  KeyboardAvoidingView, Platform, Alert, ScrollView, ActivityIndicator, Modal, FlatList
} from 'react-native';
import axios from 'axios';
import * as Location from 'expo-location';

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
  const [dob, setDob] = useState(''); 
  
  // --- STUDENT FIELDS ---
  const [gender, setGender] = useState('Select Gender'); 
  const [collegeName, setCollegeName] = useState('Select College (Optional)');
  
  // --- PARTNER SPECIFICS ---
  const [partnerCategory, setPartnerCategory] = useState('Select Category');
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'yearly' | 'free_tier'>('monthly');
  const [address, setAddress] = useState('');
  const [location, setLocation] = useState<{lat: number, long: number} | null>(null);
  const [locLoading, setLocLoading] = useState(false);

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

  // --- VALIDATION ---
  const validatePassword = (pwd: string) => {
    const regex = /^(?=.*[0-9])(?=.*[a-zA-Z])([a-zA-Z0-9]+){8,}$/;
    return regex.test(pwd);
  };

  const handleSignup = async () => {
    if (!fullName || !username || !email || !password || !dob) {
      Alert.alert("Missing Info", "Don't leave the good stuff blank!");
      return;
    }
    if (!validatePassword(password)) {
      Alert.alert("Weak Password", "Make it tough: 8+ chars, letters & numbers 🔒");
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

      const payload = {
        email,
        password,
        username,
        full_name: fullName,
        dob: dob, 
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
      Alert.alert("You're In! 🎉", "Account created. Login to start scrolling.");
      onNavigate('login');

    } catch (error: any) {
      setLoading(false);
      const msg = error.response?.data?.detail || "Signup Failed";
      Alert.alert("Error", Array.isArray(msg) ? msg[0].msg : msg);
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
          <Text style={styles.subtitle}>Create Account</Text>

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
            <TextInput style={styles.input} placeholder={isPartnerMode ? "e.g. Campus Cafe" : "Full Name"} placeholderTextColor="#999" value={fullName} onChangeText={setFullName} />
            
            <Text style={styles.label}>Username</Text>
            <TextInput style={styles.input} placeholder="@unique_handle ✨" placeholderTextColor="#999" value={username} onChangeText={setUsername} autoCapitalize="none" />
            
            <Text style={styles.label}>Email</Text>
            <TextInput style={styles.input} placeholder="name@example.com" placeholderTextColor="#999" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
            
            <Text style={styles.label}>Password</Text>
            <TextInput style={styles.input} placeholder="8+ chars (Keep it safe 🔒)" placeholderTextColor="#999" value={password} onChangeText={setPassword} secureTextEntry />
            
            <Text style={styles.label}>Date of Birth</Text>
            <TextInput style={styles.input} placeholder="YYYY-MM-DD 🎂" placeholderTextColor="#999" value={dob} onChangeText={setDob} />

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
              <Text style={styles.sectionTitle}>Business Details</Text>
              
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
              {location && <Text style={styles.smallNote}>✅ GPS Secured</Text>}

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
  input: { backgroundColor: '#F5F5F5', borderRadius: 10, padding: 14, fontSize: 16, borderWidth: 1, borderColor: '#E0E0E0' },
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