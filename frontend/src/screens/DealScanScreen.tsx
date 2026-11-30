import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useIsFocused } from '@react-navigation/native';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, KeyboardScreen, ScreenHeader, Text, TextInput } from '../design/primitives';
import { space } from '../design/tokens';
import { dealError } from './DealsScreen';

export default function DealScanScreen({ navigation }: any) {
  const { userToken } = useAuth();
  const toast = useToast();
  const focused = useIsFocused();
  const [permission, requestPermission] = useCameraPermissions();
  const blocked = useRef(false);
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState('');
  const [token, setToken] = useState('');
  async function redeem(qr_token: string) {
    if (blocked.current) return;
    blocked.current = true;
    setPaused(true);
    setStatus('checking…');
    try {
      const { data } = await axios.post(`${API_URL}/deals/redeem`, { qr_token }, { headers: { Authorization: `Bearer ${userToken}` } });
      setStatus(`redeemed · ${data.title}`);
    } catch (error) {
      setStatus('scan failed');
      toast(dealError(error, 'redemption failed'));
    }
  }

  return <KeyboardScreen>
    <ScreenHeader title="scan QR" onBack={navigation.goBack} />
    <View style={{ padding: space.gutter, gap: space.md }}>
      {permission?.granted && focused && !paused && <CameraView facing="back" style={{ height: 280 }}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => void redeem(data)} />}
      {!permission?.granted && !paused && <Button title="allow camera" onPress={() => { void requestPermission().catch(() => toast('camera unavailable')); }} />}
      {!paused && <>
        <TextInput accessibilityLabel="Pass code" placeholder="pass code" value={token} onChangeText={setToken} autoCapitalize="none" autoCorrect={false} />
        <Button title="redeem pass" secondary disabled={token.trim().length < 20} onPress={() => void redeem(token.trim())} />
      </>}
      {!!status && <Text accessibilityLiveRegion="polite">{status}</Text>}
      {paused && status !== 'checking…' && <Button title="scan again" onPress={() => {
        blocked.current = false;
        setPaused(false);
        setToken('');
        setStatus('');
      }} />}
    </View>
  </KeyboardScreen>;
}
