import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, ScrollView } from 'react-native';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, KeyboardScreen, ScreenHeader, Text, TextInput } from '../design/primitives';
import { space } from '../design/tokens';
import { dealError } from './DealsScreen';

type Plan = 'business_pro' | 'flash_boost';
type Payment = { txnid: string; status: string; amount_inr: string; plan_type: Plan; checkout_url?: string };
type Plans = Record<Plan, string | null> & { environment: string; business_pro_until?: string };

export default function PayUCheckoutScreen({ navigation, route }: any) {
  const { userToken } = useAuth();
  const toast = useToast();
  const plan: Plan | undefined = route.params?.plan;
  const dealId = route.params?.dealId;
  const returned: string | undefined = route.params?.txnid;
  const [plans, setPlans] = useState<Plans>();
  const [payment, setPayment] = useState<Payment>();
  const [history, setHistory] = useState<Payment[]>([]);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const starting = useRef(false);
  const base = `${API_URL}/payments/payu`;
  const paymentId = returned ?? payment?.txnid;

  const refresh = useCallback(async () => {
    if (!paymentId) return;
    const { data } = await axios.get<Payment>(`${base}/status/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    setPayment(data);
  }, [base, paymentId, userToken]);

  useEffect(() => {
    const headers = { Authorization: `Bearer ${userToken}` };
    void axios.get<Plans>(`${base}/plans`, { headers }).then(({ data }) => setPlans(data)).catch(() => toast('checkout unavailable'));
    void axios.get<Payment[]>(`${base}/recent`, { headers }).then(({ data }) => setHistory(data)).catch(() => {});
  }, [base, toast, userToken]);

  useEffect(() => {
    if (!paymentId) return;
    const check = () => { void refresh().catch(() => {}); };
    check();
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') check(); });
    const interval = !payment || payment.status === 'pending' ? setInterval(check, 5000) : undefined;
    if (Platform.OS === 'web') window.addEventListener('focus', check);
    return () => {
      foreground.remove();
      clearInterval(interval);
      if (Platform.OS === 'web') window.removeEventListener('focus', check);
    };
  }, [refresh, paymentId, payment?.status]);

  async function begin() {
    if (starting.current || !plan) return;
    starting.current = true;
    setBusy(true);
    try {
      const { data } = await axios.post<Payment>(`${base}/initiate`, {
        plan_type: plan, deal_id: dealId, phone,
      }, { headers: { Authorization: `Bearer ${userToken}` } });
      setPayment(data);
    } catch (error) {
      toast(dealError(error, 'checkout unavailable'));
    } finally {
      starting.current = false;
      setBusy(false);
    }
  }

  function open(url: string) {
    if (!url.startsWith('https://')) return toast('checkout unavailable');
    if (Platform.OS === 'web') {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      void Linking.openURL(url).catch(() => toast('browser unavailable'));
    }
  }

  const amount = plan && plans?.[plan];
  return <KeyboardScreen>
    <ScreenHeader title={plan === 'business_pro' ? 'business pro' : plan === 'flash_boost' ? 'boost deal' : 'payment'} onBack={() => navigation.canGoBack() ? navigation.goBack() : navigation.navigate('HomeTabs')} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.gutter, gap: space.md }}>
      {plans?.environment === 'test' && <Text>test mode</Text>}
      {plans?.business_pro_until && <Text>pro until {new Date(plans.business_pro_until).toLocaleDateString()}</Text>}
      {!paymentId && plan && (amount ? <>
        <Text>₹{amount}</Text>
        <TextInput accessibilityLabel="Mobile number" placeholder="mobile number" keyboardType="phone-pad"
          value={phone} onChangeText={value => setPhone(value.replace(/[^0-9]/g, ''))} maxLength={10} />
        <Button title="prepare checkout" disabled={phone.length !== 10} busy={busy} onPress={() => void begin()} />
      </> : plans && <Text>checkout unavailable</Text>)}
      {payment && <Text accessibilityLiveRegion="polite">₹{payment.amount_inr} · {payment.status}</Text>}
      {payment?.checkout_url && <Button title="open PayU" onPress={() => open(payment.checkout_url!)} />}
      {paymentId && <Button title="check status" secondary onPress={() => { void refresh().catch(error => toast(dealError(error, 'status unavailable'))); }} />}
      {!paymentId && history.length > 0 && <Text>recent payments</Text>}
      {!paymentId && history.map(item => <Button key={item.txnid} secondary title={`₹${item.amount_inr} · ${item.status}`} onPress={() => setPayment(item)} />)}
      {!returned && payment && <Button title="back to checkout" secondary onPress={() => setPayment(undefined)} />}
    </ScrollView>
  </KeyboardScreen>;
}
