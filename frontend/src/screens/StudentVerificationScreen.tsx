import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../design/Theme';
import { Button, KeyboardScreen, ScreenHeader, Text, TextInput, TouchableOpacity } from '../design/primitives';
import { radius, space, typography } from '../design/tokens';

type Campus = { id: number; name: string };

export default function StudentVerificationScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { userToken } = useAuth();
  const toast = useToast();
  const [campus, setCampus] = useState<Campus>();
  const [options, setOptions] = useState<Campus[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('loading');
  const [method, setMethod] = useState<'email' | 'id'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const path = `${API_URL}/users/me/student-verification`;
  const headers = { Authorization: `Bearer ${userToken}` };
  const refresh = useCallback(async () => {
    try {
      const { data } = await axios.get(path, { headers: { Authorization: `Bearer ${userToken}` } });
      setStatus(data.status);
    } catch { setStatus('unavailable'); }
  }, [path, userToken]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (campus) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      axios.get(`${API_URL}/community/catalog`, { params: { kind: 'college', q: query }, signal: controller.signal })
        .then(({ data }) => setOptions(data)).catch(() => {});
    }, query ? 180 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [campus, query]);

  async function submit(action: () => Promise<string | undefined>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const next = await action();
      if (next) setStatus(next);
    } catch (error) {
      const detail = axios.isAxiosError(error) && error.response?.data?.detail;
      toast(typeof detail === 'string' ? detail : 'verification failed');
    } finally { inFlight.current = false; setBusy(false); }
  }

  async function chooseId() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled || !campus) return;
    const asset = result.assets[0];
    const form = new FormData();
    if (asset.file) form.append('file', asset.file);
    else form.append('file', { uri: asset.uri, name: asset.fileName || 'student.jpg', type: asset.mimeType || 'image/jpeg' } as any);
    const { data } = await axios.post(`${path}/id?campus_id=${campus.id}`, form, { headers: { ...headers, 'Content-Type': 'multipart/form-data' } });
    return data.status;
  }

  const terminal = status === 'verified' || status === 'pending_review';
  return <KeyboardScreen>
    <ScreenHeader title="Student verification" onBack={() => navigation.goBack()} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.gutter, gap: space.md }}>
      {terminal ? <>
        <Text style={{ ...typography.title, color: colors.link }}>{status === 'verified' ? 'campus verified' : 'ID under review'}</Text>
        <Button title={status === 'verified' ? 'done' : 'refresh status'} onPress={status === 'verified' ? () => navigation.goBack() : refresh} />
      </> : status === 'loading' ? <Text>checking…</Text> : status === 'unavailable' ? <Button title="retry" onPress={refresh} /> : <>
        {status === 'rejected' && <Text style={{ color: colors.danger }}>ID not approved</Text>}
        <Text style={typography.title}>{campus || status === 'code_sent' ? 'verify student' : 'choose campus'}</Text>
        {!campus && status !== 'code_sent' ? <>
          <TextInput placeholder="Search campus" value={query} onChangeText={setQuery} maxLength={100} />
          {options.map(item => <TouchableOpacity key={item.id} onPress={() => setCampus(item)}
            style={{ borderBottomWidth: 1, borderColor: colors.line }}><Text>{item.name}</Text></TouchableOpacity>)}
          {!!query && !options.length && <Text style={{ color: colors.muted }}>no campuses found</Text>}
        </> : <>
          {!!campus && <TouchableOpacity onPress={() => { setCampus(undefined); setStatus('unverified'); }}><Text style={{ color: colors.link }}>{campus.name} · change</Text></TouchableOpacity>}
          {status === 'code_sent' ? <>
            <TextInput placeholder="6-digit code" keyboardType="number-pad" autoComplete="one-time-code" value={code} onChangeText={setCode} maxLength={6} />
            <Button title="verify code" busy={busy} disabled={!/^\d{6}$/.test(code)} onPress={() => void submit(async () => (await axios.post(`${path}/confirm`, { code }, { headers })).data.status)} />
            <TouchableOpacity onPress={() => setStatus('unverified')}><Text style={{ color: colors.link }}>start again</Text></TouchableOpacity>
          </> : <>
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              {(['email', 'id'] as const).map(item => <TouchableOpacity key={item} accessibilityState={{ selected: item === method }}
                onPress={() => setMethod(item)} style={{ paddingHorizontal: space.md, borderRadius: radius.round, backgroundColor: colors.raised }}>
                <Text style={{ color: item === method ? colors.link : colors.muted }}>{item === 'email' ? 'campus email' : 'student ID'}</Text>
              </TouchableOpacity>)}
            </View>
            {method === 'email' ? <>
              <TextInput placeholder="name@campus.edu" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" maxLength={254} />
              <Button title="send code" busy={busy} disabled={!email.trim()} onPress={() => void submit(async () => (await axios.post(`${path}/email`, { email: email.trim(), campus_id: campus?.id }, { headers })).data.status)} />
            </> : <>
              <Text style={{ color: colors.muted }}>Only admins can review your ID.</Text>
              <Button title="upload ID" busy={busy} onPress={() => void submit(chooseId)} />
            </>}
          </>}
        </>}
      </>}
    </ScrollView>
  </KeyboardScreen>;
}
