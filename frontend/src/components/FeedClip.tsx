import React, { useContext, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useEventListener } from 'expo';
import { VideoView, useVideoPlayer, type VideoSource } from 'expo-video';
import { Volume2, VolumeX } from 'lucide-react-native';
import { useProtectedMedia } from '../hooks/useProtectedMedia';
import { useTheme } from '../design/Theme';
import { TouchableOpacity } from '../design/primitives';
import { radius, sizes, space } from '../design/tokens';
import { isMicroClip, visibleFraction } from '../utils/feedVisibility';
import { FeedViewport } from './FeedViewport';

function Playback({ source, active, muted }: { source: VideoSource; active: boolean; muted: boolean }) {
  const player = useVideoPlayer(source, instance => {
    instance.muted = true;
    instance.loop = true;
  });
  const [duration, setDuration] = useState(0);
  useEventListener(player, 'sourceLoad', event => setDuration(event.duration));
  // Expo Video's web player reports readiness without emitting sourceLoad.
  useEventListener(player, 'statusChange', event => {
    if (event.status === 'readyToPlay') setDuration(player.duration);
  });
  useEffect(() => {
    setDuration(player.duration);
  }, [player]);
  useEffect(() => { player.muted = muted; }, [muted, player]);
  useEffect(() => {
    if (active && isMicroClip(duration)) player.play();
    else player.pause();
  }, [active, duration, player]);
  return <VideoView player={player} style={styles.video} nativeControls={false} surfaceType="textureView" contentFit="cover" playsInline />;
}

export default function FeedClip({ uri }: { uri: string }) {
  const frame = useRef<View>(null);
  const subscribe = useContext(FeedViewport);
  const focused = useIsFocused();
  const [foreground, setForeground] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const [visible, setVisible] = useState(false);
  const [muted, setMuted] = useState(true);
  const active = visible && focused && foreground;
  const [loaded, setLoaded] = useState(false);
  const { source } = useProtectedMedia(uri, active || loaded);
  const { colors } = useTheme();

  const viewportBounds = useRef<{ top: number; height: number } | undefined>(undefined);
  const measure = () => {
    const bounds = viewportBounds.current;
    if (bounds) frame.current?.measureInWindow((_x, y, _width, frameHeight) => {
      setVisible(visibleFraction(y, frameHeight, bounds.top, bounds.height) >= .7);
    });
  };
  useEffect(() => subscribe?.((top, height) => {
    viewportBounds.current = { top, height };
    measure();
  }), [subscribe]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (active) setLoaded(true);
    else setMuted(true);
  }, [active]);

  return <View ref={frame} collapsable={false} onLayout={measure} testID="feed-clip-frame" style={[styles.frame, { backgroundColor: colors.raised }]}>
    {source && <Playback source={source} active={active} muted={muted} />}
    {!!source && <TouchableOpacity accessibilityLabel={muted ? 'Unmute clip' : 'Mute clip'} onPress={() => setMuted(value => !value)} style={[styles.control, { backgroundColor: colors.overlay }]}>
      {muted ? <VolumeX color="#fff" size={sizes.iconSmall} /> : <Volume2 color="#fff" size={sizes.iconSmall} />}
    </TouchableOpacity>}
  </View>;
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 16 / 9, borderRadius: 18, overflow: 'hidden' },
  video: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  control: { position: 'absolute', right: space.sm, bottom: space.sm, borderRadius: radius.round, width: 52, alignItems: 'center' },
});
