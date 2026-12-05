import React, { useEffect, useRef, useState } from 'react';
import { Image, Modal, Platform, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder } from 'expo-audio';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, Text } from '../design/primitives';
import { useTheme } from '../design/Theme';
import { space } from '../design/tokens';
import { uploadMedia } from '../api/media';
import type { ChatMessage, PingAttachment } from '../hooks/useSendChatMessage';

export function PingMediaComposer({ send }: { send: (attachment: PingAttachment) => Promise<void> }) {
  const { userToken } = useAuth();
  const toast = useToast();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [once, setOnce] = useState(false);
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset>();
  useEffect(() => () => {
    clearTimeout(timer.current);
    if (recorder.isRecording) void recorder.stop().catch(() => {});
    void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
  }, [recorder]);

  const pickPhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: .75 });
      if (!result.canceled) setPhoto(result.assets[0]);
    } catch { toast('photo unavailable'); }
  };

  const sendPhoto = async () => {
    if (!photo || busyRef.current) return;
    busyRef.current = true; setBusy(true);
    try {
      const media_key = await uploadMedia(photo, userToken, false);
      await send({ media_key, view_once: once });
      setPhoto(undefined);
      setOnce(false);
    } catch { toast('photo upload failed'); }
    finally { busyRef.current = false; setBusy(false); }
  };

  const stop = async () => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true);
    clearTimeout(timer.current);
    try {
      await recorder.stop();
      setRecording(false);
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const uri = recorder.uri;
      if (!uri) throw new Error('Missing recording');
      const form = new FormData();
      if (Platform.OS === 'web') {
        const blob = await (await fetch(uri)).blob();
        form.append('file', blob, 'ping.webm');
      } else {
        form.append('file', { uri, type: 'audio/mp4', name: 'ping.m4a' } as unknown as Blob);
      }
      const { data } = await axios.post<{ voice_key: string }>(API_URL + '/chat/media/voice', form,
        { headers: { Authorization: `Bearer ${userToken}` }, timeout: 30000 });
      await send({ voice_key: data.voice_key });
    } catch { toast('voice ping failed'); }
    finally { setRecording(false); busyRef.current = false; setBusy(false); }
  };

  const record = async () => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true);
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) { toast('allow microphone'); return; }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: 15 });
      setRecording(true);
      // Leave room for encoder padding before the server's hard 15-second limit.
      timer.current = setTimeout(() => void stop(), 14500);
    } catch {
      void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      toast('recording unavailable');
    } finally { busyRef.current = false; setBusy(false); }
  };

  return <View style={styles.row}>
    {photo ? <>
      <Button title={once ? 'View once ✓' : 'View once'} secondary onPress={() => setOnce(value => !value)} />
      <Button title="Send photo" busy={busy} onPress={() => void sendPhoto()} />
      <Button title="Cancel" secondary disabled={busy} onPress={() => { setPhoto(undefined); setOnce(false); }} />
    </> : <>
      {!recording && <Button title="Photo" secondary disabled={busy} onPress={() => void pickPhoto()} />}
      <Button title={recording ? 'Send voice' : 'Voice'} secondary busy={busy} onPress={() => void (recording ? stop() : record())} />
    </>}
  </View>;
}

function VoicePlayer({ uri, token }: { uri: string; token?: string | null }) {
  const { source, failed } = useProtectedSource(uri, token);
  const player = useAudioPlayer(source);
  const status = useAudioPlayerStatus(player);
  return <Button title={failed ? 'Voice unavailable' : status.playing ? 'Pause voice' : 'Play voice'} secondary disabled={!source || failed}
    onPress={() => {
      if (status.playing) player.pause();
      else { if (status.didJustFinish || status.currentTime >= status.duration) void player.seekTo(0).then(() => player.play());
        else player.play(); }
    }} />;
}

function useProtectedSource(uri: string | undefined, token?: string | null) {
  const [objectUrl, setObjectUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!uri || !token || Platform.OS !== 'web') return;
    const controller = new AbortController();
    let url: string | undefined;
    void axios.get<Blob>(uri, { responseType: 'blob', signal: controller.signal, headers: { Authorization: `Bearer ${token}` } })
      .then(result => {
        if (!controller.signal.aborted) {
          url = URL.createObjectURL(result.data);
          setObjectUrl(url);
        }
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [uri, token]);
  const source = Platform.OS === 'web' ? (objectUrl ? { uri: objectUrl } : null)
    : uri && token ? { uri, headers: { Authorization: `Bearer ${token}` } } : null;
  return { source, failed };
}

function PingPhoto({ uri, token }: { uri: string; token?: string | null }) {
  const { source, failed } = useProtectedSource(uri, token);
  return source ? <Image accessibilityLabel="Photo ping" source={source} style={styles.photo} resizeMode="contain" />
    : <Text>{failed ? 'Photo unavailable' : 'Loading photo…'}</Text>;
}

export function PingMediaBubble({ message, mine, opened }: { message: ChatMessage; mine: boolean; opened: () => void }) {
  const { userToken } = useAuth();
  const { colors } = useTheme();
  const toast = useToast();
  const [photo, setPhoto] = useState<string>();
  const [busy, setBusy] = useState(false);
  const uri = `${API_URL}/chat/message/${message.id}/media`;
  const view = async () => {
    if (busy || mine || message.viewed) return;
    setBusy(true);
    try {
      const { data } = await axios.post<{ photo: string }>(`${API_URL}/chat/message/${message.id}/view-once`, undefined,
        { headers: { Authorization: `Bearer ${userToken}` } });
      setPhoto(`data:image/jpeg;base64,${data.photo}`);
      opened();
    } catch { toast('photo unavailable'); }
    finally { setBusy(false); }
  };
  if (message.media_kind === 'voice') return <VoicePlayer uri={uri} token={userToken} />;
  if (!message.view_once) return <PingPhoto uri={uri} token={userToken} />;
  return <>
    {mine || message.viewed ? <Text>{message.viewed ? 'Photo opened' : 'View-once photo'}</Text>
      : <Button title="Open once" secondary busy={busy} onPress={() => void view()} />}
    <Modal visible={!!photo} onRequestClose={() => setPhoto(undefined)}>
      <View style={{ flex: 1, padding: space.lg, justifyContent: 'center', backgroundColor: colors.background }}>
        {!!photo && <Image source={{ uri: photo }} style={{ width: '100%', height: '75%' }} resizeMode="contain" />}
        <Button title="Close" onPress={() => setPhoto(undefined)} />
      </View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingBottom: space.xs },
  photo: { width: 175, height: 175, borderRadius: 12 },
});
