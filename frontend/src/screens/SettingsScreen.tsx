import { sizes, space, radius, typography } from '../design/tokens';
import AppearanceControl from '../design/AppearanceControl';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { SafeAreaView, Text, TextInput, TouchableOpacity } from '../design/primitives';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Icon as Ionicons } from '../design/Icon';
import { Lock, LogOut, ShieldCheck, Sparkles, UserRound } from 'lucide-react-native';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';

type SettingsState = {
  is_private: boolean;
  show_college_public: boolean;
  allow_message_requests: boolean;
  ping_privacy: 'everyone' | 'synced' | 'campus_only';
};

const DEFAULT_SETTINGS: SettingsState = {
  is_private: false,
  show_college_public: true,
  allow_message_requests: true,
  ping_privacy: 'everyone',
};

export default function SettingsScreen({ navigation, route }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const { logout, userToken } = useAuth();
  const [profile, setProfile] = useState<any>(route?.params?.existingProfile || null);
  const [settings, setSettings] = useState<SettingsState>(DEFAULT_SETTINGS);
  const [screenLoading, setScreenLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<keyof SettingsState | ''>('');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);

  const validatePassword = (password: string) => /^(?=.*[0-9])(?=.*[a-zA-Z]).{8,}$/.test(password);

  const fetchSettings = useCallback(async () => {
    setScreenLoading(true);
    try {
      const [profileRes, settingsRes] = await Promise.all([
        axios.get(`${API_URL}/users/me`, {
          headers: { Authorization: `Bearer ${userToken}` },
        }),
        axios.get(`${API_URL}/users/me/settings`, {
          headers: { Authorization: `Bearer ${userToken}` },
        }),
      ]);

      setProfile(profileRes.data);
      setSettings(settingsRes.data);
    } catch (error) {
      console.log('Settings load error');
      Alert.alert('Error', 'Could not load your settings.');
    } finally {
      setScreenLoading(false);
    }
  }, [userToken]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const updateSetting = async (key: keyof SettingsState, value: boolean | SettingsState['ping_privacy']) => {
    const previous = settings[key];
    setSettings((prev) => ({ ...prev, [key]: value }));
    setSavingKey(key);

    try {
      const response = await axios.put(
        `${API_URL}/users/me/settings`,
        { [key]: value },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
      setSettings(response.data);
    } catch (error) {
      console.log('Settings update error');
      setSettings((prev) => ({ ...prev, [key]: previous }));
      Alert.alert('Error', 'Could not update this setting.');
    } finally {
      setSavingKey('');
    }
  };

  const handleChangePassword = async () => {
    if (!oldPassword || !newPassword || !confirmPassword) {
      Alert.alert('Missing Fields', 'Please fill in all password fields.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Password Mismatch', 'New password and confirmation must match.');
      return;
    }
    if (oldPassword === newPassword) {
      Alert.alert('Invalid Password', 'Your new password should be different from the current one.');
      return;
    }
    if (!validatePassword(newPassword)) {
      Alert.alert('Weak Password', 'Use at least 8 characters with both letters and numbers.');
      return;
    }

    setPasswordLoading(true);
    try {
      await axios.put(
        `${API_URL}/users/password`,
        { old_password: oldPassword, new_password: newPassword },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
      Alert.alert('Password Updated', 'Please log in again with your new password.');
      logout();
    } catch (error: any) {
      const message = error.response?.data?.detail || 'Failed to update password.';
      Alert.alert('Error', message);
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Deactivate Account?',
      'Your account and posts will be hidden and sessions revoked. Data is retained for moderation and recovery; this does not permanently erase your history.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Deactivate',
          style: 'destructive',
          onPress: async () => {
            try {
              await axios.delete(`${API_URL}/users/me`, {
                headers: { Authorization: `Bearer ${userToken}` },
              });
              logout();
              Alert.alert('Account Deleted', 'Your account has been removed.');
            } catch (error) {
              Alert.alert('Error', 'Could not delete your account.');
            }
          },
        },
      ]
    );
  };

  if (screenLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={sizes.icon} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Settings</Text>
        <View style={styles.navSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <AppearanceControl />

        <Text style={styles.sectionHeader}>Profile</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.linkRow}
            // @ts-ignore
            onPress={() => navigation.navigate('EditProfile', { existingProfile: profile })}
          >
            <View style={styles.linkRowLeft}>
              <UserRound size={sizes.icon} color={colors.text} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowLabel}>Edit Profile</Text>
                <Text style={styles.rowHint}>Update your photo, bio, handle, and campus details.</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={sizes.icon} color={colors.muted} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={() => navigation.navigate('Safety')} accessibilityRole="button">
          <Text style={styles.sectionHeader}>Safety: follow requests and blocked accounts →</Text>
        </TouchableOpacity>
        <Text style={styles.sectionHeader}>Privacy</Text>
        <View style={styles.card}>
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.rowLabel}>Private Profile</Text>
              <Text style={styles.rowHint}>Only followers can see your full profile and posts.</Text>
            </View>
            <View style={styles.switchWrap}>
              {savingKey === 'is_private' ? <ActivityIndicator size="small" color={colors.accent} /> : null}
              <Switch
                accessibilityLabel="Private profile" style={{ minHeight: sizes.control, minWidth: 48 }} value={settings.is_private}
                onValueChange={(value) => updateSetting('is_private', value)}
                trackColor={{ false: colors.muted, true: colors.accent }}
                thumbColor={colors.surface}
              />
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.rowLabel}>Show College Publicly</Text>
              <Text style={styles.rowHint}>Display your college on your profile for everyone.</Text>
            </View>
            <View style={styles.switchWrap}>
              {savingKey === 'show_college_public' ? <ActivityIndicator size="small" color={colors.accent} /> : null}
              <Switch
                accessibilityLabel="Show college publicly" style={{ minHeight: sizes.control, minWidth: 48 }} value={settings.show_college_public}
                onValueChange={(value) => updateSetting('show_college_public', value)}
                trackColor={{ false: colors.muted, true: colors.accent }}
                thumbColor={colors.surface}
              />
            </View>
          </View>

          <View style={styles.divider} />

          <Text style={styles.rowLabel}>Ping privacy</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {([['everyone', 'Everyone'], ['synced', 'Synced'], ['campus_only', 'Campus only']] as const).map(([value, label]) =>
              <TouchableOpacity key={value} accessibilityState={{ selected: settings.ping_privacy === value }}
                disabled={!!savingKey} onPress={() => void updateSetting('ping_privacy', value)}
                style={{ paddingHorizontal: space.md, borderRadius: radius.round, backgroundColor: settings.ping_privacy === value ? colors.accent : colors.raised }}>
                <Text style={{ color: settings.ping_privacy === value ? colors.onAccent : colors.text }}>{label}</Text>
              </TouchableOpacity>)}
          </View>
        </View>

        <Text style={styles.sectionHeader}>Security</Text>
        <View style={styles.card}>
          <View style={styles.securityHeader}>
            <Lock size={sizes.metadata} color={colors.text} />
            <Text style={styles.securityTitle}>Change Password</Text>
          </View>

          <TextInput
            style={styles.input}
            placeholder="Current password"
            secureTextEntry
            value={oldPassword}
            onChangeText={setOldPassword}
          />
          <TextInput
            style={styles.input}
            placeholder="New password"
            secureTextEntry
            value={newPassword}
            onChangeText={setNewPassword}
          />
          <TextInput
            style={styles.input}
            placeholder="Confirm new password"
            secureTextEntry
            value={confirmPassword}
            onChangeText={setConfirmPassword}
          />

          <TouchableOpacity style={styles.primaryButton} onPress={handleChangePassword} disabled={passwordLoading}>
            {passwordLoading ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.primaryButtonText}>Update Password</Text>}
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionHeader}>Session</Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.linkRow} onPress={logout}>
            <View style={styles.linkRowLeft}>
              <LogOut size={sizes.icon} color={colors.text} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowLabel}>Log Out</Text>
                <Text style={styles.rowHint}>Sign out from this device and return to login.</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={sizes.icon} color={colors.muted} />
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionHeader}>Danger Zone</Text>
        <View style={[styles.card, styles.dangerCard]}>
          <View style={styles.dangerTop}>
            <Sparkles size={sizes.metadata} color={colors.danger} />
            <Text style={styles.dangerTitle}>Delete Account</Text>
          </View>
          <Text style={styles.dangerText}>This permanently removes your profile, posts, and all account data.</Text>
          <TouchableOpacity style={styles.dangerButton} onPress={handleDeleteAccount}>
            <Text style={styles.dangerButtonText}>Delete Forever</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
    paddingTop: 0,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.gutter,
    paddingVertical: space.xs,
    minHeight: sizes.header,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  backButton: {
    width: sizes.control,
    height: sizes.control,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.raised,
  },
  navTitle: {
    fontSize: typography.heading.fontSize,
    fontWeight: '700',
    color: colors.text,
  },
  navSpacer: {
    width: sizes.control,
  },
  content: {
    padding: space.gutter,
    paddingBottom: 40,
  },
  sectionHeader: {
    marginBottom: space.md,
    marginLeft: space.xs,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
    color: colors.muted,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: space.gutter,
    overflow: 'hidden',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.gutter,
    paddingVertical: space.gutter,
  },
  linkRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  rowLabel: {
    fontSize: typography.body.fontSize,
    fontWeight: '800',
    color: colors.text,
    marginLeft: space.md,
  },
  rowHint: {
    marginTop: space.xs,
    marginLeft: space.md,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
    color: colors.muted,
    maxWidth: 240,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.gutter,
    paddingVertical: space.gutter,
  },
  settingCopy: {
    flex: 1,
    paddingRight: space.md,
  },
  switchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: colors.raised,
    marginLeft: space.gutter,
  },
  securityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.gutter,
    paddingTop: space.gutter,
  },
  securityTitle: {
    marginLeft: space.md,
    fontSize: typography.body.fontSize,
    fontWeight: '800',
    color: colors.text,
  },
  input: {
    marginHorizontal: space.gutter,
    marginTop: space.gutter,
    paddingHorizontal: space.gutter,
    paddingVertical: space.md,
    borderRadius: radius.media,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.control,
    fontSize: typography.body.fontSize,
    color: colors.text,
  },
  primaryButton: {
    margin: space.gutter,
    marginTop: space.gutter,
    minHeight: sizes.submit,
    borderRadius: radius.media,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: colors.onAccent,
    fontSize: typography.label.fontSize,
    fontWeight: '700',
  },
  dangerCard: {
    borderColor: colors.line,
  },
  dangerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.gutter,
    paddingTop: space.gutter,
  },
  dangerTitle: {
    marginLeft: space.sm,
    fontSize: typography.body.fontSize,
    fontWeight: '700',
    color: colors.danger,
  },
  dangerText: {
    marginTop: space.sm,
    paddingHorizontal: space.gutter,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.label.lineHeight,
    color: colors.danger,
  },
  dangerButton: {
    margin: space.gutter,
    minHeight: sizes.control,
    borderRadius: radius.media,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerButtonText: {
    color: colors.danger,
    fontSize: typography.label.fontSize,
    fontWeight: '700',
  },
});
