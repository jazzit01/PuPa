import React, { useCallback, useRef, useState } from 'react';
import { Platform, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Location from 'expo-location';
import QRCode from 'react-native-qrcode-svg';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../design/Theme';
import { Button, KeyboardScreen, ScreenHeader, Text, TextInput } from '../design/primitives';
import { space } from '../design/tokens';

export type FlashDeal = {
  id: number; title: string; discount_label: string; expires_at: string;
  status: string; squad_size: number; claims_count: number; max_claims: number; redeemed_count?: number; is_boosted: boolean;
};
export type Pass = { deal_id: number; title: string; discount_label: string; qr_token?: string; redeemed_at?: string; expires_at: string; expired?: boolean; pending?: boolean };

async function locate() {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) throw new Error('allow location');
  const { coords: { latitude, longitude } } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { latitude, longitude };
}

export function dealError(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    return typeof detail === 'string' ? detail : fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

export default function DealsScreen({ navigation, route }: any) {
  const { colors } = useTheme();
  const { userToken } = useAuth();
  const toast = useToast();
  const merchant = Boolean(route.params?.merchant);
  const [deals, setDeals] = useState<FlashDeal[]>([]);
  const [wallet, setWallet] = useState<Pass[]>([]);
  const [tab, setTab] = useState<'nearby' | 'wallet'>(route.params?.wallet ? 'wallet' : 'nearby');
  const [located, setLocated] = useState(false);
  const [locating, setLocating] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [title, setTitle] = useState('');
  const [discount, setDiscount] = useState('');
  const [hours, setHours] = useState('2');
  const [radius, setRadius] = useState('1');
  const [squadSize, setSquadSize] = useState('1');
  const [group, setGroup] = useState<{ invite_code: string; joined: number; squad_size: number; pass?: Pass }>();
  const [activeDeal, setActiveDeal] = useState<number | undefined>(route.params?.dealId ? Number(route.params.dealId) : undefined);
  const [invite, setInvite] = useState<string>(route.params?.code ?? '');
  const [joining, setJoining] = useState(false);
  const joinLock = useRef(false);
  const [capacity, setCapacity] = useState('20');
  const claiming = useRef(new Set<number>());
  const launchingRef = useRef(false);
  const claimRevision = useRef(0);
  const loadRevision = useRef(0);
  const headers = { Authorization: `Bearer ${userToken}` };
  const load = useCallback(async () => {
    const request = ++loadRevision.current;
    const revision = claimRevision.current;
    const { data } = await axios.get(`${API_URL}/deals/${merchant ? 'mine' : 'wallet'}`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    if (request !== loadRevision.current || revision !== claimRevision.current || launchingRef.current) return;
    if (merchant) setDeals(data);
    else setWallet(current => [...current.filter(pass => pass.pending), ...data.filter((pass: Pass) => !claiming.current.has(pass.deal_id))]);
  }, [merchant, userToken]);
  useFocusEffect(useCallback(() => {
    const check = () => { void load().catch(() => {}); };
    check();
    const timer = setInterval(check, 10000);
    return () => clearInterval(timer);
  }, [load]));

  useFocusEffect(useCallback(() => {
    if (!activeDeal) return;
    const controller = new AbortController();
    const check = () => {
      void axios.get(`${API_URL}/deals/${activeDeal}/squad`, { headers: { Authorization: `Bearer ${userToken}` }, signal: controller.signal })
        .then(({ data }) => { if (!controller.signal.aborted) setGroup(data); }).catch(() => {});
    };
    check();
    const timer = setInterval(check, 5000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [activeDeal, userToken]));

  async function joinGroup() {
    if (!activeDeal || joinLock.current) return;
    joinLock.current = true;
    setJoining(true);
    try {
      const { data } = await axios.post(`${API_URL}/deals/${activeDeal}/squad`, {
        ...await locate(), invite_code: invite.trim() || undefined,
      }, { headers });
      setGroup(data);
      if (data.pass) void load();
    } catch (error) { toast(dealError(error, 'squad unavailable')); }
    finally { joinLock.current = false; setJoining(false); }
  }

  async function shareInvite() {
    if (!group || !activeDeal) return;
    const message = `Join my WSON deal squad: wson://deals/${activeDeal}?code=${group.invite_code}\nInvite code: ${group.invite_code}`;
    try {
      if (Platform.OS !== 'web') await Share.share({ message });
      else if (navigator.share) await navigator.share({ text: message });
      else { await navigator.clipboard.writeText(message); toast('invite copied'); }
    } catch { toast('share unavailable'); }
  }

  async function nearby() {
    setLocating(true);
    try {
      const { latitude, longitude } = await locate();
      const { data } = await axios.get(`${API_URL}/deals/nearby`, { headers, params: { lat: latitude, lng: longitude } });
      setDeals(data);
      setLocated(true);
    } catch (error) {
      toast(dealError(error, 'deals unavailable'));
    } finally {
      setLocating(false);
    }
  }

  async function claim(deal: FlashDeal) {
    if (claiming.current.has(deal.id) || wallet.some(pass => pass.deal_id === deal.id)) return;
    claiming.current.add(deal.id);
    claimRevision.current++;
    const pending = { deal_id: deal.id, title: deal.title, discount_label: deal.discount_label, expires_at: deal.expires_at, pending: true };
    setWallet(current => [pending, ...current]);
    setTab('wallet');
    try {
      const { data } = await axios.post(`${API_URL}/deals/${deal.id}/claim`, await locate(), { headers });
      setWallet(current => current.map(pass => pass.deal_id === deal.id ? data : pass));
    } catch (error) {
      setWallet(current => current.filter(pass => pass.deal_id !== deal.id));
      toast(dealError(error, 'claim failed'));
    } finally {
      claiming.current.delete(deal.id);
      claimRevision.current++;
    }
  }

  async function launch() {
    if (launchingRef.current) return;
    launchingRef.current = true;
    loadRevision.current++;
    setLaunching(true);
    try {
      const coords = await locate();
      const { data } = await axios.post(`${API_URL}/deals`, {
        ...coords, title, discount_label: discount, radius_km: Number(radius), max_claims: Number(capacity), squad_size: Number(squadSize),
        expires_at: new Date(Date.now() + Number(hours) * 3600000).toISOString(),
      }, { headers });
      setDeals(current => [data, ...current]);
      setTitle('');
      setDiscount('');
    } catch (error) {
      toast(dealError(error, 'launch failed'));
    } finally {
      launchingRef.current = false;
      setLaunching(false);
    }
  }

  const featured: FlashDeal | undefined = route.params?.deal;
  const shownDeals = featured && !merchant && !located ? [featured] : deals;
  return <KeyboardScreen>
    <ScreenHeader title={merchant ? 'business deals' : 'flash deals'} onBack={navigation.goBack} />
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      {merchant ? <>
        <View style={styles.actions}>
          <Button title="scan QR" onPress={() => navigation.navigate('DealScan')} />
          <Button title="business pro" secondary onPress={() => navigation.navigate('PayUCheckout', { plan: 'business_pro' })} />
        </View>
        <TextInput accessibilityLabel="Deal title" placeholder="deal title" value={title} onChangeText={setTitle} maxLength={100} />
        <TextInput accessibilityLabel="Discount" placeholder="discount" value={discount} onChangeText={setDiscount} maxLength={40} />
        {([
          ['radius (km)', radius, setRadius], ['ends in (hours)', hours, setHours], ['claim limit', capacity, setCapacity], ['squad size', squadSize, setSquadSize],
        ] as const).map(([label, value, update]) => <View key={label} style={styles.actions}>
          <Text>{label}</Text><TextInput accessibilityLabel={label} keyboardType="decimal-pad" value={value} onChangeText={update} />
        </View>)}
        <Button title="launch deal" busy={launching} disabled={title.trim().length < 3 || discount.trim().length < 2 ||
          !(Number(radius) > 0 && Number(radius) <= 10 && Number(hours) > 0 && Number(hours) <= 168 &&
          [1, 2, 3].includes(Number(squadSize)) && Number.isInteger(Number(capacity)) && Number(capacity) >= Number(squadSize) && Number(capacity) <= 10000)} onPress={() => void launch()} />
      </> : <View style={styles.actions}>
        <Button title="nearby" secondary={tab !== 'nearby'} onPress={() => setTab('nearby')} />
        <Button title="deal wallet" secondary={tab !== 'wallet'} onPress={() => setTab('wallet')} />
      </View>}
      {!merchant && tab === 'nearby' && <Button title="use location" secondary busy={locating} onPress={() => void nearby()} />}
      {tab === 'nearby' && shownDeals.map(deal => <View key={deal.id} style={[styles.row, { borderColor: colors.line }]}>
        <Text style={styles.title}>{deal.title}</Text>
        <Text style={{ color: colors.accent }}>{deal.discount_label}</Text>
        <Text>{merchant ? `${deal.redeemed_count ?? 0} redeemed · ${deal.claims_count}/${deal.max_claims} claimed` : new Date(deal.expires_at).toLocaleString()}</Text>
        {merchant ? deal.status === 'active' && !deal.is_boosted && <Button title="boost deal" secondary onPress={() => navigation.navigate('PayUCheckout', { plan: 'flash_boost', dealId: deal.id })} />
          : <Button title={wallet.some(pass => pass.deal_id === deal.id) ? 'view pass' : deal.squad_size > 1 ? 'squad deal' : 'claim deal'} onPress={() => {
            if (wallet.some(pass => pass.deal_id === deal.id)) setTab('wallet');
            else if (deal.squad_size > 1) { setGroup(undefined); setInvite(''); setActiveDeal(deal.id); }
            else void claim(deal);
          }} />}
      </View>)}
      {!merchant && tab === 'nearby' && located && !deals.length && <Text>no nearby deals</Text>}
      {tab === 'nearby' && !!activeDeal && <View style={styles.body}>
        <Text style={styles.title}>Unlock With Friends</Text>
        {group?.pass ? <DealPassCard pass={group.pass} /> : group ? <>
          <Text>{group.joined}/{group.squad_size} joined</Text>
          <Text selectable>{group.invite_code}</Text>
          <Button title="Share invite" onPress={() => void shareInvite()} />
        </> : <>
          <TextInput placeholder="Invite code" autoCapitalize="none" value={invite} onChangeText={setInvite} />
          <Button title={invite.trim() ? 'Join squad' : 'Start squad'} busy={joining} onPress={() => void joinGroup()} />
        </>}
      </View>}
      {tab === 'wallet' && !wallet.length && <Text>no passes yet</Text>}
      {tab === 'wallet' && wallet.map(pass => <DealPassCard key={pass.deal_id} pass={pass} />)}
    </ScrollView>
  </KeyboardScreen>;
}

export function DealPassCard({ pass }: { pass: Pass }) {
  const { colors } = useTheme();
  const active = pass.qr_token && Date.parse(pass.expires_at) > Date.now();
  return <View style={[styles.row, { borderColor: colors.line, paddingHorizontal: space.gutter }]}>
    <Text style={styles.title}>{pass.title}</Text>
    <Text>{pass.discount_label}</Text>
    {active ? <View accessible accessibilityLabel="Show this single-use QR pass at checkout" style={styles.qr}>
      <QRCode value={pass.qr_token ?? ''} size={176} quietZone={12} />
    </View> : <Text>{pass.pending ? 'claiming…' : pass.redeemed_at ? 'redeemed' : 'expired'}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  body: { padding: space.gutter, gap: space.md },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  row: { paddingVertical: space.md, gap: space.sm, borderTopWidth: StyleSheet.hairlineWidth, alignItems: 'flex-start' },
  title: { fontSize: 18, fontWeight: '700' },
  qr: { backgroundColor: 'white', alignSelf: 'center' },
});
