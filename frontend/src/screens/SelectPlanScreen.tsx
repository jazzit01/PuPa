import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView, 
  ActivityIndicator, Alert, ScrollView, Platform 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { API_URL } from '../config';

export default function SelectPlanScreen({ route, navigation }: any) {
  const { signupData } = route.params;
  
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'yearly'>('yearly'); // Default to Yearly (Up-sell)
  const [loading, setLoading] = useState(false);

  const handleCompleteSignup = async () => {
    setLoading(true);
    try {
      const finalPayload = {
        ...signupData,
        selected_plan: selectedPlan
      };

      await axios.post(`${API_URL}/auth/signup`, finalPayload);
      
      setLoading(false);
      Alert.alert("Welcome Partner! 🎉", "Your account is live. Please login.");
      navigation.reset({
        index: 0,
        routes: [{ name: 'Login' }],
      });

    } catch (error: any) {
      setLoading(false);
      const msg = error.response?.data?.detail || "Signup Failed";
      Alert.alert("Error", Array.isArray(msg) ? msg[0].msg : msg);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Unlock Growth 🚀</Text>
        <View style={{width: 24}} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        
        {/* HERO TEXT */}
        <View style={styles.heroSection}>
          <Text style={styles.tagline}>LAUNCH OFFER ⚡</Text>
          <Text style={styles.title}>Partner with PuPa</Text>
          <Text style={styles.subtitle}>
            Get verified, reach thousands of students, and put your business on the map.
          </Text>
        </View>

        {/* --- MONTHLY PLAN --- */}
        <TouchableOpacity 
          activeOpacity={0.8}
          style={[styles.card, selectedPlan === 'monthly' && styles.cardSelected]} 
          onPress={() => setSelectedPlan('monthly')}
        >
          {/* DISCOUNT BADGE */}
          <View style={[styles.discountBadge, {backgroundColor: '#e0f2f1'}]}>
            <Text style={[styles.discountText, {color: '#008080'}]}>50% OFF</Text>
          </View>

          <View style={styles.row}>
            <View style={styles.radio}>
              {selectedPlan === 'monthly' && <View style={styles.radioInner} />}
            </View>
            <View style={{flex: 1}}>
              <Text style={styles.planName}>Monthly Starter</Text>
              <Text style={styles.planDesc}>Flexible. Cancel anytime.</Text>
            </View>
            <View style={{alignItems: 'flex-end'}}>
              <Text style={styles.oldPrice}>₹1,999</Text>
              <Text style={styles.price}>₹999<Text style={styles.period}>/mo</Text></Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* --- YEARLY PLAN (HIGHLIGHTED) --- */}
        <TouchableOpacity 
          activeOpacity={0.8}
          style={[styles.card, selectedPlan === 'yearly' && styles.cardSelected]} 
          onPress={() => setSelectedPlan('yearly')}
        >
          {/* BEST VALUE BADGE */}
          <View style={styles.bestValueBadge}>
            <Text style={styles.bestValueText}>🔥 BEST VALUE</Text>
          </View>

          <View style={styles.row}>
            <View style={styles.radio}>
              {selectedPlan === 'yearly' && <View style={styles.radioInner} />}
            </View>
            <View style={{flex: 1}}>
              <Text style={styles.planName}>Yearly Pro</Text>
              <Text style={styles.planDesc}>2 Months Free + Priority.</Text>
            </View>
            <View style={{alignItems: 'flex-end'}}>
              <Text style={styles.oldPrice}>₹19,999</Text>
              <Text style={styles.price}>₹9,999<Text style={styles.period}>/yr</Text></Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* BENEFITS LIST */}
        <View style={styles.benefits}>
          <View style={styles.benefitItem}>
            <Ionicons name="checkmark-circle" size={20} color="#008080" />
            <Text style={styles.benefitText}>Verified Blue Tick ☑️</Text>
          </View>
          <View style={styles.benefitItem}>
            <Ionicons name="checkmark-circle" size={20} color="#008080" />
            <Text style={styles.benefitText}>Unlimited Posts on Feed</Text>
          </View>
          <View style={styles.benefitItem}>
            <Ionicons name="checkmark-circle" size={20} color="#008080" />
            <Text style={styles.benefitText}>Priority on Hotspot Map 📍</Text>
          </View>
        </View>

        {/* CTA BUTTON */}
        <TouchableOpacity style={styles.button} onPress={handleCompleteSignup} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <View>
              <Text style={styles.buttonText}>Claim Offer</Text>
              <Text style={styles.buttonSubText}>
                Pay ₹{selectedPlan === 'monthly' ? '999' : '9,999'} today
              </Text>
            </View>
          )}
        </TouchableOpacity>

        <Text style={styles.secureText}>
          <Ionicons name="lock-closed" size={12} color="#999" /> Secure Payment via UPI/Card
        </Text>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 30 : 0 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 },
  headerTitle: { fontSize: 16, fontWeight: '600' },
  content: { padding: 20 },
  
  heroSection: { alignItems: 'center', marginBottom: 30 },
  tagline: { fontSize: 12, fontWeight: 'bold', color: '#ff6f00', backgroundColor: '#fff3e0', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden', marginBottom: 10 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#333', marginBottom: 5 },
  subtitle: { fontSize: 15, color: '#666', textAlign: 'center', lineHeight: 22, paddingHorizontal: 10 },

  card: {
    padding: 20, marginBottom: 20,
    borderRadius: 16, borderWidth: 1, borderColor: '#eee', backgroundColor: '#fff',
    // Shadow
    shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 3
  },
  cardSelected: { borderColor: '#008080', borderWidth: 2, backgroundColor: '#f0fdfc' },
  row: { flexDirection: 'row', alignItems: 'center' },
  
  // Badges
  discountBadge: { position: 'absolute', top: -12, right: 20, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  discountText: { fontSize: 12, fontWeight: 'bold' },
  bestValueBadge: { position: 'absolute', top: -12, right: 20, backgroundColor: '#2e2e2e', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  bestValueText: { fontSize: 12, fontWeight: 'bold', color: '#fff' },

  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#ccc', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  radioInner: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#008080' },
  
  planName: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  planDesc: { fontSize: 13, color: '#888', marginTop: 2 },
  
  oldPrice: { fontSize: 14, color: '#999', textDecorationLine: 'line-through', marginBottom: 2 },
  price: { fontSize: 22, fontWeight: 'bold', color: '#333' },
  period: { fontSize: 14, color: '#666', fontWeight: 'normal' },

  benefits: { marginTop: 10, marginBottom: 30, paddingHorizontal: 10 },
  benefitItem: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  benefitText: { marginLeft: 10, fontSize: 15, color: '#444' },

  button: { backgroundColor: '#008080', padding: 16, borderRadius: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  buttonSubText: { color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 2 },

  secureText: { textAlign: 'center', marginTop: 20, color: '#999', fontSize: 12 },
});