import React, { useEffect, useState } from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';
import { ImageOff } from 'lucide-react-native';
import { useTheme } from '../design/Theme';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { sizes } from '../design/tokens';
import { useProtectedMedia } from '../hooks/useProtectedMedia';

export default function FeedPhoto({ uri }: { uri: string }) {
  const { colors } = useTheme();
  const { source, failed } = useProtectedMedia(uri);
  const [loaded, setLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [opacity] = useState(() => new Animated.Value(0));

  const [width, setWidth] = useState(0);
  const [shimmer] = useState(() => new Animated.Value(0));
  const reduced = useReducedMotion();
  useEffect(() => {
    if (loaded || failed || imageError || reduced || !width) return;
    const animation = Animated.loop(Animated.timing(shimmer, { toValue: 1, duration: 1200, useNativeDriver: true, isInteraction: false }), { resetBeforeIteration: true });
    animation.start();
    return () => animation.stop();
  }, [loaded, failed, imageError, reduced, shimmer, width]);

  return <View onLayout={event => setWidth(event.nativeEvent.layout.width)} testID="feed-photo-frame" style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.raised, justifyContent: 'center', alignItems: 'center' }}>
    {(failed || imageError) ? <ImageOff size={sizes.icon} color={colors.muted} accessibilityLabel="Photo unavailable" /> : <>
      {!loaded && !reduced && width > 0 && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { transform: [{
        translateX: shimmer.interpolate({ inputRange: [0, 1], outputRange: [-width, width] }),
      }] }]}>
        <Svg width="100%" height="100%">
          <Defs><LinearGradient id="shine" x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0" stopColor={colors.line} stopOpacity={0} />
            <Stop offset=".5" stopColor={colors.line} stopOpacity={.8} />
            <Stop offset="1" stopColor={colors.line} stopOpacity={0} />
          </LinearGradient></Defs>
          <Rect width="100%" height="100%" fill="url(#shine)" />
        </Svg>
      </Animated.View>}
      {source && <Animated.View style={[StyleSheet.absoluteFillObject, { opacity }]}>
        <Image accessibilityLabel="Post photo" source={source} style={StyleSheet.absoluteFillObject} resizeMode="cover" onError={() => setImageError(true)} onLoad={() => {
          setLoaded(true);
          if (reduced) { opacity.setValue(1); return; }
          Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }).start();
        }} />
      </Animated.View>}
    </>}
  </View>;
}
