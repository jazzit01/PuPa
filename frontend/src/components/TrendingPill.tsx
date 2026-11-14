import { sizes, space, radius, typography } from '../design/tokens';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text } from '../design/primitives';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Animated, Easing } from 'react-native';
import { GraduationCap, TrendingUp } from 'lucide-react-native';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';

export default function TrendingPill({ compact = false }: { compact?: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const { userToken } = useAuth();
  const [collegeName, setCollegeName] = useState<string | null>(null);
  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const fetchTrend = async () => {
      try {
        const response = await axios.get(`${API_URL}/posts/trending`, {
          headers: { Authorization: `Bearer ${userToken}` },
        });
        setCollegeName(response.data?.college || null);
      } catch (error) {
        console.log('Trending college error');
      }
    };

    fetchTrend();
    const interval = setInterval(fetchTrend, 60000);
    return () => clearInterval(interval);
  }, [userToken]);

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1200,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 1200,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [pulseAnim]);

  const pillText = useMemo(() => {
    if (!collegeName) {
      return {
        eyebrow: 'College Pulse',
        title: 'Tracking the last 60 minutes',
      };
    }

    return {
      eyebrow: 'Trending College',
      title: collegeName,
    };
  }, [collegeName]);

  return (
    <View style={[styles.container, compact && styles.compactContainer]}>
      <View style={[styles.pill, compact && styles.compactPill]}>
        {!compact && <View style={[styles.iconWrap, compact && styles.compactIconWrap]}>
          <GraduationCap size={compact ? 16 : 18} color={colors.accent} strokeWidth={2.4} />
          <Animated.View
            style={[
              styles.liveDot,
              {
                opacity: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
                transform: [
                  {
                    scale: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.15] }),
                  },
                ],
              },
            ]}
          />
        </View>}

        <View style={styles.copyWrap}>
          {!compact && <Text style={styles.eyebrow} numberOfLines={1}>
            {pillText.eyebrow}
          </Text>}
          <Text style={[styles.title, compact && styles.compactTitle]} numberOfLines={1}>
            {compact ? collegeName || 'College pulse' : pillText.title}
          </Text>
        </View>

        {!compact && (
          <View style={styles.trailingWrap}>
            <TrendingUp size={sizes.metadata} color={colors.accent} strokeWidth={2.4} />
            <Text style={styles.trailingText}>Live</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  container: {
    alignItems: 'center',
    marginTop: space.gutter,
    marginBottom: space.xs,
    zIndex: 10,
  },
  compactContainer: { flex: 1, minWidth: 0, margin: 0 },
  pill: {
    minWidth: 0, maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingHorizontal: space.gutter,
    paddingVertical: space.md,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.line,
    shadowColor: colors.overlay,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0,
    shadowRadius: 10,
    elevation: 0,
  },
  compactPill: { minWidth: 0, paddingHorizontal: space.sm, paddingVertical: space.sm, backgroundColor: colors.raised, borderRadius: radius.small },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.control,
    backgroundColor: colors.raised,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: space.md,
  },
  compactIconWrap: {
    width: 30,
    height: 30,
    borderRadius: radius.media,
    marginRight: space.sm,
  },
  liveDot: {
    position: 'absolute',
    right: 4,
    top: 5,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.danger,
  },
  copyWrap: {
    flex: 1,
  },
  eyebrow: {
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  compactEyebrow: {
    fontSize: typography.caption.fontSize,
  },
  title: {
    marginTop: 2,
    fontSize: typography.label.fontSize,
    fontWeight: '700',
    color: colors.text,
  },
  compactTitle: {
    marginTop: 1,
    fontSize: typography.caption.fontSize,
  },
  trailingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.round,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    marginLeft: space.sm,
  },
  trailingText: {
    marginLeft: space.xs,
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
    color: colors.link,
  },
});
