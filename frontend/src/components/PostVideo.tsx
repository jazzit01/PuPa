import { sizes } from '../design/tokens';
import { space, radius, typography } from '../design/tokens';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TouchableOpacity } from '../design/primitives';
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';

function Player({ uri }: { uri: string }) {
  const styles = useStyles(createStyles);
  const { userToken } = useAuth();
  const source = useMemo(() => ({ uri, headers: uri.startsWith(`${API_URL}/uploads/`) && userToken ? { Authorization: `Bearer ${userToken}` } : undefined }), [uri, userToken]);
  const player = useVideoPlayer(source, (instance) => { instance.loop = false; instance.play(); });
  return <VideoView player={player} style={styles.video} nativeControls contentFit="contain" />;
}
export default function PostVideo({ uri }: { uri: string }) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const [playing, setPlaying] = useState(false);
  return <View style={styles.frame}>{playing ? <>
    <Player uri={uri} /><TouchableOpacity accessibilityRole="button" onPress={() => setPlaying(false)}><Text style={styles.close}>Close video</Text></TouchableOpacity>
  </> : <TouchableOpacity accessibilityRole="button" accessibilityLabel="Play short video" onPress={() => setPlaying(true)} style={styles.placeholder}><Text style={styles.play}>▶</Text><Text style={styles.caption}>Play video · up to 8 seconds</Text></TouchableOpacity>}</View>;
}
const createStyles = (colors: Palette) => StyleSheet.create({
  frame: { marginVertical: space.md, backgroundColor: colors.raised, borderRadius: radius.media, overflow: 'hidden' }, video: { width: '100%', height: sizes.videoHeight },
  placeholder: { alignItems: 'center', justifyContent: 'center', minHeight: 170, padding: space.lg }, play: { fontSize: typography.brand.fontSize, color: colors.muted }, caption: { color: colors.muted, fontWeight: '600', marginTop: space.md }, close: { color: colors.link, padding: space.md, textAlign: 'center' },
});
