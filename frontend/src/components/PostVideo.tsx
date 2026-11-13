import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';

function Player({ uri }: { uri: string }) {
  const { userToken } = useAuth();
  const source = useMemo(() => ({ uri, headers: uri.startsWith(`${API_URL}/uploads/`) && userToken ? { Authorization: `Bearer ${userToken}` } : undefined }), [uri, userToken]);
  const player = useVideoPlayer(source, (instance) => { instance.loop = false; instance.play(); });
  return <VideoView player={player} style={styles.video} nativeControls contentFit="contain" />;
}
export default function PostVideo({ uri }: { uri: string }) {
  const [playing, setPlaying] = useState(false);
  return <View style={styles.frame}>{playing ? <>
    <Player uri={uri} /><TouchableOpacity accessibilityRole="button" onPress={() => setPlaying(false)}><Text style={styles.close}>Close video</Text></TouchableOpacity>
  </> : <TouchableOpacity accessibilityRole="button" accessibilityLabel="Play short video" onPress={() => setPlaying(true)} style={styles.placeholder}><Text style={styles.play}>▶</Text><Text style={styles.caption}>Play video · up to 8 seconds</Text></TouchableOpacity>}</View>;
}
const styles = StyleSheet.create({
  frame: { marginVertical: 10, backgroundColor: '#163e38', borderRadius: 14, overflow: 'hidden' }, video: { width: '100%', height: 300 },
  placeholder: { alignItems: 'center', justifyContent: 'center', minHeight: 170, padding: 24 }, play: { fontSize: 30, color: '#c7f7df' }, caption: { color: '#c7f7df', fontWeight: '600', marginTop: 12 }, close: { color: '#fff', padding: 12, textAlign: 'center' },
});
