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
        <View style={[styles.iconWrap, compact && styles.compactIconWrap]}>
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
        </View>

        <View style={styles.copyWrap}>
          <Text style={[styles.eyebrow, compact && styles.compactEyebrow]} numberOfLines={1}>
            {pillText.eyebrow}
          </Text>
          <Text style={[styles.title, compact && styles.compactTitle]} numberOfLines={1}>
            {pillText.title}
          </Text>
        </View>

        {!compact && (
          <View style={styles.trailingWrap}>
            <TrendingUp size={16} color={colors.accent} strokeWidth={2.4} />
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
    marginTop: 15,
    marginBottom: 5,
    zIndex: 10,
  },
  compactContainer: {
    marginTop: 0,
    marginBottom: 0,
    flex: 1,
    marginHorizontal: 10,
  },
  pill: {
    minWidth: 0, maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    shadowColor: colors.overlay,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0,
    shadowRadius: 10,
    elevation: 0,
  },
  compactPill: {
    minWidth: 0, maxWidth: '100%',
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.raised,
    borderColor: colors.line,
    shadowOpacity: 0,
    elevation: 0,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.raised,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  compactIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    marginRight: 8,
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
    fontSize: 12,
    fontWeight: '800',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  compactEyebrow: {
    fontSize: 12,
  },
  title: {
    marginTop: 2,
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  compactTitle: {
    marginTop: 1,
    fontSize: 12,
  },
  trailingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginLeft: 8,
  },
  trailingText: {
    marginLeft: 5,
    fontSize: 12,
    fontWeight: '800',
    color: colors.accent,
  },
});
